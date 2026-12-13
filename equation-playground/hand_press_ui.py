"""Streamlit tab "7 Hand press": equation -> v5 / v5b hand press face plate STL (+ die, post).
Called from app.py:  with T[6]: hand_press_ui.render(res, ss["text"], md, plot, mesh_figure, heightmap_figure, ui)
Self-contained so it can be folded in or dropped without touching the mould flow."""
from __future__ import annotations

import io
import json
import re
import zipfile

import streamlit as st

import hand_press as hp

_BUILD_KEY = "hp_build"


def _slug(text):
    s = re.sub(r"[^a-z0-9]+", "_", text.lower()).strip("_")
    return (s[:28] or "custom").rstrip("_")


@st.cache_data(show_spinner=False, max_entries=2)
def _die_post():
    d = hp.build_die_post()
    return d["die_stl"], d["post_stl"]


def render(res, eq_text, md, plot, mesh_figure, heightmap_figure, ui):
    md('<p class="ep-lede">Make a design <b>face plate</b> for the one-push hand press (v5 / v5b). '
       'The face screws onto the post inside a disc die and presses your equation into the top of a '
       '28 x 32.8 mm pendant, 7 mm thick, while the knife cuts it out. Handle, plunger and die stay the same: '
       'only the face changes.</p>')

    c1, c2 = st.columns(2)
    style = c1.radio("Pattern", ["Raised", "Carved"], horizontal=True, key="hp_style",
                     help="Raised: the equation stands up from the pendant. Carved: it is cut into it.")
    amp = c2.slider("Relief height (mm)", 0.2, hp.A_MAX, 0.6, 0.05, key="hp_amp",
                    help="Height of the pattern on the pendant. 0.8 is the most the face allows.")
    c3, c4 = st.columns(2)
    fill = c3.slider("Pattern size (%)", 50, 100, 92, 1, key="hp_fill",
                     help="100 % fills the area inside the rim (25 mm across).")
    rot = c4.slider("Rotate (deg)", -180, 180, 0, 5, key="hp_rot")
    c5, c6 = st.columns(2)
    line = c5.slider("Line width (mm)", 0.5, 2.0, 0.8, 0.05, key="hp_line", disabled=res.kind == "surface",
                     help="Curves only. Under 0.6 mm may not press cleanly.")
    mirror = c6.checkbox("Mirror", key="hp_mirror")
    with st.expander("Build quality"):
        px = st.select_slider("Pixel (mm)", [0.04, 0.05, 0.06, 0.08], value=hp.PX_DEFAULT, key="hp_px",
                              help="0.04 matches the printed math faces. 0.05 is crisp and faster.")
    name = st.text_input("Design name", _slug(eq_text), key="hp_name", max_chars=28)
    name = _slug(name)

    opt = hp.PatternOptions(style=style.lower(), amp_mm=amp, line_mm=line, fill_pct=fill, rotate_deg=rot,
                            mirror=mirror, px=px)
    key = json.dumps([eq_text, res.kind, [len(p) for p in (res.polylines or [])], vars(opt), name], default=str)
    b = st.session_state.get(_BUILD_KEY)
    stale = b is not None and b["key"] != key

    if st.button("Build face plate", type="primary", key="hp_go"):
        try:
            with st.spinner("Building the face plate (about 5-10 s)..."):
                out = hp.build_face(res, opt, name)
            out["key"] = key
            out.pop("face", None)
            st.session_state[_BUILD_KEY] = b = out
            stale = False
        except ValueError as e:
            st.error(str(e))
        except Exception:
            st.error("Could not build a face plate for this equation. Try other parameters or a larger line width.")

    if not b:
        md(ui.next_hint("Press <b>Build face plate</b>. The die and post below are the same for every design."))
    else:
        if stale:
            st.caption("Settings changed since the last build. Press Build face plate to update.")
        info = b["info"]
        for w in b["warnings"]:
            st.warning(w)
        if not b["warnings"]:
            st.success(f"Fits the {info['fits']}. Ready to print.")
        view = st.radio("Look at", ["Pendant top", "Face plate (print side up)"], horizontal=True, key="hp_view")
        if view == "Pendant top":
            f = b["field"]
            plot(heightmap_figure(f["H"] + hp.DZ * (f["H"] > 0), f["px"], None))
        else:
            plot(mesh_figure(hp.to_trimesh(b["face_print"]), None, height=420))
        st.table({
            "Pendant": "28.0 x 32.8 mm, 7.0 thick at the rim",
            "Roll the clay to": f"{info['sheet_mm']} mm (6.9 rails are fine up to about 7.0)",
            "Clay per pendant": f"{info['clay_cm3']:.2f} cm³",
            "Face plate resin": f"{info['ml']:.2f} ml",
            "Steepest wall": f"{info['max_slope_deg']:.0f} deg",
            "Resin over thread hole": f"{info['skin_over_thread_hole']:.2f} mm",
            "Watertight / bodies": f"{'yes' if info['watertight'] else 'no'} / {info['bodies']}",
        })
        fn = f"face_{info['name']}.stl"
        st.download_button(f"Face plate STL ({fn})", b["stl"], fn, "model/stl", type="primary")

    md(ui.heading("Shared parts (print once per die)"))
    st.caption("Same as die.stl and post.stl in stamp-cutter v5b. Skip if you have them. "
               "Handle and plunger are not made here: use handle.stl and plunger_v5.stl from v5.")
    if st.checkbox("Make die + post STLs", key="hp_shared"):
        with st.spinner("Building die and post..."):
            die_stl, post_stl = _die_post()
        d = st.columns(2)
        d[0].download_button("Die STL", die_stl, "die.stl", "model/stl")
        d[1].download_button("Post STL", post_stl, "post.stl", "model/stl")
        if b:
            buf = io.BytesIO()
            with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
                z.writestr(f"face_{b['info']['name']}.stl", b["stl"])
                z.writestr("die.stl", die_stl)
                z.writestr("post.stl", post_stl)
                z.writestr("design.json", json.dumps(dict(equation=eq_text, options=vars(opt), check=b["info"]),
                                                     indent=1, default=str))
                z.writestr("USE.md", hp.USE_TEXT)
            st.download_button("Download set zip (face + die + post)", buf.getvalue(), f"hand_press_{b['info']['name']}.zip",
                               "application/zip")

    with st.expander("How to print and fit"):
        st.markdown(hp.USE_TEXT)
