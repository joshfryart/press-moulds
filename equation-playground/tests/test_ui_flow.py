"""The guided flow: step tabs, presets, progressive disclosure, plain-language checks and the summary tag."""
import pathlib

import ui

ROOT = pathlib.Path(__file__).resolve().parent.parent


def _app(timeout=120):
    from streamlit.testing.v1 import AppTest
    return AppTest.from_file(str(ROOT / "app.py"), default_timeout=timeout).run()


def _tag(at):
    return [m.value for m in at.markdown if 'class="ep-tag"' in m.value][0]


def _by_label(items, label):
    return [w for w in items if w.label == label]


def test_steps_in_order_and_summary_before_build():
    at = _app()
    assert not at.exception
    assert [t.label for t in at.tabs] == ["1 Design", "2 Shape", "3 Texture", "4 Mould", "5 Build", "6 Clay & export", "7 Hand press"]
    tag = _tag(at)
    assert "Not built yet" in tag and "5 Build" in tag and "40 mm" in tag
    # step 6 explains what it needs instead of showing empty controls
    assert any("Build the mould first" in m.value for m in at.markdown)
    assert not _by_label(at.button, "Download zip")


def test_preset_sets_shape_and_is_recognised():
    at = _app()
    _by_label(at.button, "Earring 25 mm")[0].click().run()
    assert not at.exception
    assert _by_label(at.number_input, "Size (mm)")[0].value == 25.0
    assert _by_label(at.number_input, "Strand height (mm)")[0].value == 1.8
    assert _by_label(at.checkbox, "Pair (L + mirrored R)")[0].value is True
    assert any("Using the Earring 25 mm preset" in c.value for c in at.caption)
    assert "<h3>Earring 25 mm</h3>" in _tag(at)
    _by_label(at.number_input, "Size (mm)")[0].set_value(26.0).run()
    assert any(c.value == "Custom settings." for c in at.caption)


def test_progressive_disclosure_keeps_values():
    at = _app()
    assert not _by_label(at.slider, "Texture height (mm)")      # pattern None: no texture sliders
    sel = [x for x in at.selectbox if x.key == "tex_kind"][0]
    sel.set_value("Ridges").run()
    _by_label(at.slider, "Spacing (mm)")[0].set_value(1.5).run()
    [x for x in at.selectbox if x.key == "tex_kind"][0].set_value("None").run()
    assert not _by_label(at.slider, "Spacing (mm)")
    [x for x in at.selectbox if x.key == "tex_kind"][0].set_value("Ridges").run()
    assert _by_label(at.slider, "Spacing (mm)")[0].value == 1.5    # hidden value survived
    # surfaces have no rotate control and no loop details
    at.text_area[0].set_value("z = a sin(x) cos(y)").run()
    assert not at.exception
    assert not _by_label(at.slider, "Rotate shape (deg)")
    assert not _by_label(at.number_input, "Loop hole dia (mm)")


def test_draft_build_fills_checks_summary_and_export():
    at = _app()
    _by_label(at.button, "Draft build")[0].click().run()
    assert not at.exception
    tag = _tag(at)
    assert "Finished size" in tag and "Clay per piece" in tag and "Resin, mould set" in tag
    assert "Draft build" in tag
    assert any('class="ep-checks"' in m.value for m in at.markdown)
    assert _by_label(at.radio, "3D preview")
    assert _by_label(at.number_input, "Extra clay (%)")
    assert any(m.value.startswith("Roll **") for m in at.markdown)
    # a change after building marks the build as out of date
    _by_label(at.number_input, "Size (mm)")[0].set_value(30.0).run()
    assert "Settings changed since the last build" in _tag(at)


def test_check_summary_plain_language():
    chk = dict(min_feature_mm=0.7, min_gap_mm=1.2, hang_tilt_deg=12.0,
               warnings=["feature 0.70 mm < 1.0 mm", "hangs tilted 12 deg", "margin grown to 6.3 mm for pins",
                         "something new happened"])
    rows = ui.check_summary(chk, loop=True)
    warn = [r for r in rows if r["status"] == "warn"]
    assert ui.count_warnings(rows) == 3
    feat = [r for r in warn if r["title"] == "Strong enough to unmould"][0]
    assert "0.70 mm" in feat["detail"] and "Strand width" in feat["fix"]
    assert any(r["status"] == "note" and "6.3 mm" in r["detail"] for r in rows)
    assert any(r["detail"] == "Something new happened." for r in warn)
    assert any(r["status"] == "pass" and r["title"] == "Mould is sturdy" for r in rows)
    html = ui.checks_html(rows)
    assert html.index("Check</span>") < html.index("Pass</span>")       # problems listed first
    assert ui.check_summary({"warnings": []}, loop=False) and \
        not any(r["title"] == "Hanging loop" for r in ui.check_summary({"warnings": []}, loop=False))


def test_theme_tokens_meet_contrast():
    for t in ui.TOKENS.values():
        for fg in ("ink", "muted", "accent", "warn", "ok"):
            for bg in ("bg", "panel", "raised"):
                assert ui.contrast(t[fg], t[bg]) >= 4.5, (fg, bg)
        assert ui.contrast(t["warn"], t["warn_soft"]) >= 4.5


def test_hand_press_tab_builds_face_plate():
    at = _app(timeout=300)
    assert not at.get("download_button")
    _by_label(at.button, "Build face plate")[0].click().run()
    assert not at.exception and not at.error
    assert len(at.get("download_button")) == 1          # face plate STL
    assert any("Roll the clay to" in str(t.value) for t in at.table)
