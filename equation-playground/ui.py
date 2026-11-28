"""UI-only helpers for app.py: theme tokens, CSS, presets, plain-language check summary, summary tag.

Nothing here changes geometry; it only formats what core / geometry / clay return.
"""
import html
import re

# ---------------------------------------------------------------- theme tokens
# Warm "unbaked porcelain" ground, ink text, one verdigris accent (the patina on copper findings).
# Accent is spent on primary actions, selection and state only. Contrast checked with contrast().
TOKENS = {
    "light": dict(
        bg="#F7F4EF", panel="#EFE9E0", raised="#FFFDF9", ink="#221E1A", muted="#5E564D",
        line="#D9D0C3", accent="#1E6B63", accent_ink="#FFFFFF", accent_soft="#DCEBE7",
        ok="#1E6B63", warn="#8A5300", warn_soft="#F6E7CF", clay="#C9A27E", clay_dark="#8C6A4A",
        plot_grid="rgba(34,30,26,0.10)",
    ),
    "dark": dict(
        bg="#171513", panel="#211E1B", raised="#272320", ink="#EDE7DF", muted="#B3AA9F",
        line="#3B3631", accent="#5BB5A7", accent_ink="#0E1A18", accent_soft="#1E3532",
        ok="#6CC3B5", warn="#E7B062", warn_soft="#3A2C17", clay="#D2AE8A", clay_dark="#E3C4A3",
        plot_grid="rgba(237,231,223,0.12)",
    ),
}


def _lum(hex_):
    h = hex_.lstrip("#")
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    c = [v / 12.92 if v <= 0.03928 else ((v + 0.055) / 1.055) ** 2.4 for v in c]
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]


def contrast(a, b):
    """WCAG contrast ratio of two #rrggbb colours."""
    la, lb = sorted((_lum(a), _lum(b)), reverse=True)
    return (la + 0.05) / (lb + 0.05)


def theme_type(st):
    """'dark' or 'light' from st.context.theme (Streamlit >= 1.46); 'light' when unknown."""
    try:
        t = getattr(getattr(st, "context", None), "theme", None)
        typ = t.get("type") if isinstance(t, dict) else getattr(t, "type", None)
        return "dark" if typ == "dark" else "light"
    except Exception:
        return "light"


def css(mode="light"):
    t = TOKENS["dark" if mode == "dark" else "light"]
    return f"""<style>
:root {{
  --ep-bg:{t['bg']}; --ep-panel:{t['panel']}; --ep-raised:{t['raised']}; --ep-ink:{t['ink']};
  --ep-muted:{t['muted']}; --ep-line:{t['line']}; --ep-accent:{t['accent']}; --ep-accent-soft:{t['accent_soft']};
  --ep-ok:{t['ok']}; --ep-warn:{t['warn']}; --ep-warn-soft:{t['warn_soft']};
  --ep-s1:4px; --ep-s2:8px; --ep-s3:12px; --ep-s4:16px; --ep-s5:24px; --ep-s6:32px;
}}
/* browser surfaces carry the palette too */
::selection {{ background: var(--ep-accent-soft); color: var(--ep-ink); }}
textarea, input {{ caret-color: var(--ep-accent); }}
:focus-visible {{ outline: 2px solid var(--ep-accent) !important; outline-offset: 2px; }}
[data-testid="stTable"] td, [data-testid="stTable"] th, .ep-tag dd, input[type="number"] {{
  font-variant-numeric: tabular-nums; }}

/* page frame: less dead space above the work */
.block-container, [data-testid="stMainBlockContainer"] {{ padding-top: 2.75rem; padding-bottom: 4rem; max-width: 1440px; }}

/* masthead */
.ep-mast {{ display:flex; flex-wrap:wrap; align-items:baseline; gap: var(--ep-s2) var(--ep-s4);
  padding-bottom: var(--ep-s3); margin-bottom: var(--ep-s2); border-bottom: 1px solid var(--ep-line); }}
.ep-mast h1 {{ font-size: 1.6rem; line-height: 1.15; font-weight: 700; letter-spacing: -0.01em; margin: 0; padding: 0; }}
.ep-mast p {{ margin: 0; color: var(--ep-muted); font-size: 1rem; text-wrap: pretty; }}

/* step tabs: larger targets, clear current step */
[role="tablist"] {{ gap: var(--ep-s1); }}
[role="tab"] {{ min-height: 44px; padding-left: var(--ep-s3) !important; padding-right: var(--ep-s3) !important; }}
[role="tab"] p {{ font-size: 0.95rem; font-weight: 600; }}
[role="tab"][aria-selected="true"] p {{ color: var(--ep-accent); }}

/* section headings inside a step */
.ep-h {{ font-size: 1.05rem; font-weight: 700; margin: var(--ep-s5) 0 var(--ep-s1); }}
.ep-h:first-child {{ margin-top: var(--ep-s2); }}
.ep-lede {{ color: var(--ep-muted); margin: 0 0 var(--ep-s3); max-width: 62ch; text-wrap: pretty; }}
.ep-next {{ margin-top: var(--ep-s5); padding-top: var(--ep-s3); border-top: 1px dashed var(--ep-line);
  color: var(--ep-muted); font-size: 0.95rem; }}
.ep-next b {{ color: var(--ep-ink); }}
.ep-kind {{ display:inline-block; padding: 2px 10px; border-radius: 999px; border: 1px solid var(--ep-line);
  font-size: 0.85rem; color: var(--ep-muted); background: var(--ep-raised); }}

/* check list */
.ep-checks {{ list-style:none; padding:0; margin: var(--ep-s2) 0 var(--ep-s3); border: 1px solid var(--ep-line);
  border-radius: 10px; background: var(--ep-raised); }}
.ep-checks li {{ display:grid; grid-template-columns: 4.25rem 1fr; gap: var(--ep-s3); padding: var(--ep-s3) var(--ep-s4);
  border-top: 1px solid var(--ep-line); margin:0; }}
.ep-checks li:first-child {{ border-top: 0; }}
.ep-badge {{ align-self:start; text-align:center; font-size: 0.78rem; font-weight: 700; letter-spacing: 0.02em;
  border-radius: 6px; padding: 2px 0; border: 1px solid currentColor; }}
.ep-pass .ep-badge {{ color: var(--ep-ok); }}
.ep-warn .ep-badge {{ color: var(--ep-warn); background: var(--ep-warn-soft); }}
.ep-note .ep-badge {{ color: var(--ep-muted); }}
.ep-checks strong {{ display:block; font-weight: 600; }}
.ep-checks span.ep-d {{ display:block; color: var(--ep-muted); font-size: 0.92rem; }}
.ep-checks span.ep-fix {{ display:block; font-size: 0.92rem; margin-top: 2px; }}
.ep-checks li.ep-pass {{ padding-top: var(--ep-s2); padding-bottom: var(--ep-s2); }}
.ep-checks li.ep-pass strong {{ display:inline; }}
.ep-checks li.ep-pass span.ep-d {{ display:inline; margin-left: var(--ep-s2); }}
.ep-allok {{ color: var(--ep-ok); font-weight: 600; }}

/* the summary tag: a jeweller's swing tag, punched where the loop would go */
.ep-tag {{ position: relative; margin-top: var(--ep-s3); padding: var(--ep-s5) var(--ep-s4) var(--ep-s4);
  border: 1px solid var(--ep-line); border-radius: 12px 12px 12px 12px; background: var(--ep-raised);
  box-shadow: 0 6px 18px -12px rgba(0,0,0,0.35); }}
.ep-tag::before {{ content:""; position:absolute; top: 12px; left: 50%; width: 10px; height: 10px; margin-left:-5px;
  border-radius: 50%; border: 1.5px solid var(--ep-line); background: var(--ep-bg); }}
.ep-tag h3 {{ font-size: 1rem; font-weight: 700; margin: var(--ep-s1) 0 var(--ep-s2); padding:0; }}
.ep-tag dl {{ display:grid; grid-template-columns: repeat(auto-fit, minmax(8rem, 1fr)); gap: var(--ep-s3) var(--ep-s4); margin:0; }}
.ep-tag dl div {{ min-width:0; }}
.ep-tag dt {{ font-size: 0.85rem; color: var(--ep-muted); margin:0; }}
.ep-tag dd {{ font-size: 1.05rem; font-weight: 600; margin:0; white-space: nowrap; }}
.ep-status {{ margin: var(--ep-s4) 0 0; padding: var(--ep-s2) var(--ep-s3); border-radius: 8px; font-size: 0.95rem;
  background: var(--ep-panel); }}
.ep-status.ep-ready {{ background: var(--ep-accent-soft); }}
.ep-status.ep-attn {{ background: var(--ep-warn-soft); }}

/* primary action: easy to hit */
[data-testid="stBaseButton-primary"], button[kind="primary"] {{ min-height: 44px; padding-left: 1.5rem; padding-right: 1.5rem; font-weight: 600; }}
[data-testid="stBaseButton-secondary"], button[kind="secondary"] {{ min-height: 44px; }}

/* live preview stays in view while you edit (wide screens); on phones it comes first */
@media (min-width: 641px) {{
  div[data-testid="stColumn"]:has(.ep-preview-anchor), div[data-testid="column"]:has(.ep-preview-anchor) {{
    position: sticky; top: 3.75rem; align-self: flex-start; }}
}}
@media (max-width: 640px) {{
  div[data-testid="stHorizontalBlock"]:has(.ep-preview-anchor) {{ flex-direction: column-reverse; }}
  .block-container, [data-testid="stMainBlockContainer"] {{ padding-left: 1rem; padding-right: 1rem; padding-top: 3.5rem; }}
  .ep-mast h1 {{ font-size: 1.35rem; }}
  .ep-tag dl div:first-child {{ grid-column: 1 / -1; }}
  [role="tab"] {{ padding-left: var(--ep-s2) !important; padding-right: var(--ep-s2) !important; }}
}}
.ep-preview-anchor {{ display:none; }}
@media (prefers-reduced-motion: reduce) {{ * {{ scroll-behavior: auto !important; }} }}
</style>"""


# ---------------------------------------------------------------- presets
# Size is the finished piece's largest side along the strand centre (mm). Strand height 1.8-2.0 mm suits
# polymer clay (see the press guide); loop hole 1.4 mm+ takes a standard jump ring.
PRESETS = {
    "Earring 25 mm": dict(size=25.0, sw=1.8, sh=1.8, loop_on=True, loop_od=4.0, loop_id=1.6, loop_h=1.4, pair=True),
    "Pendant 40 mm": dict(size=40.0, sw=2.4, sh=2.0, loop_on=True, loop_od=5.5, loop_id=2.2, loop_h=2.0, pair=False),
    "Charm 18 mm": dict(size=18.0, sw=1.6, sh=1.6, loop_on=True, loop_od=3.6, loop_id=1.4, loop_h=1.2, pair=False),
}


def matching_preset(state):
    """Name of the preset whose values all match `state` (a mapping), else None."""
    for name, vals in PRESETS.items():
        try:
            if all(abs(float(state.get(k)) - float(v)) < 1e-6 if not isinstance(v, bool) else bool(state.get(k)) == v
                   for k, v in vals.items()):
                return name
        except (TypeError, ValueError):
            continue
    return None


# ---------------------------------------------------------------- check summary
# (pattern, category, kind, plain text, fix). Groups in the pattern feed str.format of text.
_RULES = [
    (r"form is empty", "pieces", "warn", "The piece came out empty.", "Check the equation and the size in Design and Shape."),
    (r"form is (\d+) separate pieces", "pieces", "warn", "The piece would come out as {0} separate parts.",
     "Widen the strand (Shape) or change the equation so the lines join."),
    (r"feature ([\d.]+) mm", "feature", "warn", "The thinnest part is {0} mm. Clay thinner than 1 mm tends to tear when you unmould it.",
     "Raise Strand width in Shape."),
    (r"resin wall ([\d.]+) mm", "mould", "warn", "The resin between two parts of the cavity is only {0} mm and may crack.",
     "Raise Margin in Mould, or make the piece larger in Shape."),
    (r"two-sided without pins", "mould", "warn", "The two halves have no pins, so they may not line up when pressed.",
     "Turn on Alignment pins in Mould."),
    (r"wall ([\d.]+) mm < 2 mm without pins", "mould", "warn", "The mould floor is {0} mm and may flex while you press.",
     "Raise Floor wall to 2 mm or more in Mould."),
    (r"margin grown to ([\d.]+) mm", "mould", "note", "Margin was raised to {0} mm to make room for the pins.", ""),
    (r"socket floor ([\d.]+) mm", "mould", "warn", "The pin sockets leave only {0} mm of resin underneath.",
     "Raise Floor wall in Mould."),
    (r"loop ring wall ([\d.]+) mm", "loop", "warn", "The ring around the loop hole is only {0} mm thick and may snap.",
     "Raise Loop outer diameter or lower Loop hole diameter in Shape."),
    (r"loop hole ([\d.]+) mm", "loop", "warn", "The loop hole is {0} mm. A jump ring needs about 1.2 mm or more.",
     "Raise Loop hole diameter in Shape."),
    (r"loop shift ([\d.-]+) mm clamped", "loop", "note",
     "Loop shift {0} mm was set to 0: sinking the loop into the piece would leave a wall the clay grips.", ""),
    (r"^draft ([\d.]+) deg", "release", "warn", "The cavity walls are almost upright ({0} deg), so the clay may stick.",
     "Raise Draft to 10-20 deg in Shape, under Fine-tune."),
    (r"texture walls only ([\d.]+) deg", "release", "warn", "The texture walls are nearly upright ({0} deg), so the clay may stick in them.",
     "Lower Texture height or raise Spacing in Texture."),
    (r"strand height reaches only ([\d.]+) mm of the requested ([\d.]+) mm", "shape", "warn",
     "The strand only reaches {0} mm of the {1} mm height you asked for.",
     "Widen the strand or lower Draft in Shape."),
    (r"fitted shape is only ([\d.]+) x ([\d.]+) mm", "shape", "warn",
     "The shape is only {0} x {1} mm across one way: a hairline or a flat strip.",
     "Change the parameters or ranges in Design."),
    (r"hangs tilted (-?\d+)", "hang", "warn", "It will hang tilted by about {0} deg.",
     "Turn on Loop at the top in Shape, or move the loop."),
    (r"not watertight|more than one body", "files", "warn", "One of the STL files has a small defect.",
     "Build again; most slicers also repair this automatically."),
    (r"STL will be very large", "files", "note", "The STL files will be very large.", "Raise Pixel in Build quality."),
]

CATEGORY_TITLES = {
    "pieces": "Comes out in one piece",
    "feature": "Strong enough to unmould",
    "release": "Releases from the mould",
    "shape": "Strand keeps its shape",
    "loop": "Hanging loop",
    "hang": "Hangs straight",
    "mould": "Mould is sturdy",
    "files": "Files are ready to print",
    "other": "Other notes",
}


def explain_warning(w):
    """(category, kind, text, fix) in plain language for one geometry warning string."""
    for pat, cat, kind, text, fix in _RULES:
        m = re.search(pat, w)
        if m:
            return cat, kind, text.format(*m.groups()), fix
    return "other", "warn", w[:1].upper() + w[1:] + ("" if w.endswith(".") else "."), ""


def check_summary(chk, loop=True):
    """Rows for the plain-language check list: dicts of status ('pass'|'warn'|'note'), title, detail, fix."""
    chk = chk or {}
    found = {}
    for w in chk.get("warnings", []) or []:
        cat, kind, text, fix = explain_warning(str(w))
        found.setdefault(cat, []).append((kind, text, fix))
    mf, mg, tilt = chk.get("min_feature_mm"), chk.get("min_gap_mm"), chk.get("hang_tilt_deg")
    passes = {
        "pieces": "One solid piece.",
        "feature": None if mf is None else f"Thinnest part {mf:.2f} mm (1 mm or more is safe).",
        "release": "Walls are tapered enough for the clay to come out.",
        "shape": "Strand reaches its full height.",
        "loop": "Loop hole and ring are big enough." if loop else None,
        "hang": None if tilt is None else f"Tilt {abs(tilt):.1f} deg.",
        "mould": "Resin walls are thick enough." if mg is None else f"Thinnest resin wall {mg:.2f} mm.",
        "files": "Form and mould are watertight.",
    }
    rows = []
    for cat in CATEGORY_TITLES:
        items = found.get(cat) or []
        for kind, text, fix in items:
            rows.append(dict(status=kind, title=CATEGORY_TITLES[cat], detail=text, fix=fix))
        if not any(k == "warn" for k, _, _ in items) and passes.get(cat) is not None:
            rows.append(dict(status="pass", title=CATEGORY_TITLES[cat], detail=passes[cat], fix=""))
    return rows


def count_warnings(rows):
    return sum(r["status"] == "warn" for r in rows)


def checks_html(rows):
    badge = {"pass": "Pass", "warn": "Check", "note": "Note"}
    out = ['<ul class="ep-checks" aria-label="Check results">']
    # problems first, then notes, then passes
    order = {"warn": 0, "note": 1, "pass": 2}
    for r in sorted(rows, key=lambda r: order[r["status"]]):
        fix = f'<span class="ep-fix">Fix: {html.escape(r["fix"])}</span>' if r["fix"] else ""
        out.append(f'<li class="ep-{r["status"]}"><span class="ep-badge">{badge[r["status"]]}</span>'
                   f'<div><strong>{html.escape(r["title"])}</strong>'
                   f'<span class="ep-d">{html.escape(r["detail"])}</span>{fix}</div></li>')
    out.append("</ul>")
    return "".join(out)


# ---------------------------------------------------------------- summary tag
def tag_html(title, items, status_text, status_kind="todo"):
    """items: list of (label, value). status_kind: 'todo' | 'ready' | 'attn'."""
    cells = "".join(f"<div><dt>{html.escape(k)}</dt><dd>{html.escape(v)}</dd></div>" for k, v in items)
    cls = {"ready": " ep-ready", "attn": " ep-attn"}.get(status_kind, "")
    return (f'<section class="ep-tag" aria-label="Summary"><h3>{html.escape(title)}</h3><dl>{cells}</dl>'
            f'<p class="ep-status{cls}" role="status">{status_text}</p></section>')


def heading(text):
    return f'<p class="ep-h" role="heading" aria-level="3">{html.escape(text)}</p>'


def next_hint(html_text):
    return f'<p class="ep-next">{html_text}</p>'


# ---------------------------------------------------------------- plotly styling
def style_figure(fig, mode="light", height=None):
    t = TOKENS["dark" if mode == "dark" else "light"]
    axis = dict(gridcolor=t["plot_grid"], zerolinecolor=t["line"], linecolor=t["line"],
                tickfont=dict(color=t["muted"], size=11), title=dict(font=dict(color=t["muted"], size=12)))
    fig.update_layout(paper_bgcolor="rgba(0,0,0,0)", plot_bgcolor="rgba(0,0,0,0)",
                      font=dict(color=t["ink"], size=13), title=dict(font=dict(size=14, color=t["muted"])))
    fig.update_xaxes(**axis)
    fig.update_yaxes(**axis)
    scene_ax = dict(showbackground=False, gridcolor=t["plot_grid"], zerolinecolor=t["line"],
                    tickfont=dict(color=t["muted"], size=10), title=dict(text=""))
    fig.update_scenes(xaxis=scene_ax, yaxis=scene_ax, zaxis=dict(scene_ax, visible=False))
    if height:
        fig.update_layout(height=height)
    return fig
