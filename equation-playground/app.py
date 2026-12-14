"""Equation playground: type an equation, shape it into a clay piece, build a press mould (SVG / STL).

Flow: 1 Design -> 2 Shape -> 3 Texture -> 4 Mould -> 5 Build -> 6 Clay & export, with the live preview
and a summary tag pinned beside the steps. UI-only helpers live in ui.py.
"""
import dataclasses
import inspect
import io
import json
import pathlib
import time
import types
import zipfile

import streamlit as st

import loader

EXAMPLES = {
    "explicit": "y = a sin(b x)",
    "implicit": "x^2 + y^2 = r^2",
    "parametric": "x = a cos(t) + cos(b t), y = a sin(t) - sin(b t)",
    "polar": "r = a + b cos(k theta)",
    "surface": "z = a sin(x) cos(y)",
    "Rupert drop, solid": "z = sqrt((5a*sqrt((y+5)/10)*sqrt((5-y)/10)*(exp(-(4k*(y+5)/10)^2)+0.07c))^2 - (x - 1.5b*((y+5)/10)^2)^2)",
    "Rupert drop, outline": "x = 2.5a*sin(t)*(exp(-(2k*(1-cos(t)))^2)+0.07c) + 1.5b*((1-cos(t))/2)^2, y = -5*cos(t)",
}
EXAMPLE_ORDER = list(EXAMPLES)
STEPS = ["1 Design", "2 Shape", "3 Texture", "4 Mould", "5 Build", "6 Clay & export", "7 Hand press"]

st.set_page_config(page_title="Equation playground", layout="wide")
ss = st.session_state

# loading screen first, then the slow imports (sympy, scipy, trimesh, plotly) behind it
_splash = st.empty()
_t0 = time.time()
if not ss.get("loaded"):
    with _splash.container():
        loader.show("Loading equation playground")
import numpy as np  # noqa: E402
import plotly.graph_objects as go  # noqa: E402

import clay  # noqa: E402
import core  # noqa: E402
import geometry as geo  # noqa: E402
import anim  # noqa: E402
import texture  # noqa: E402
import ui  # noqa: E402
import hand_press_ui  # noqa: E402

if not ss.get("loaded"):
    time.sleep(max(0.0, loader.MIN_SHOW_S - (time.time() - _t0)))  # no half-second flash on fast machines
ss["loaded"] = True
_splash.empty()
ss.setdefault("text", EXAMPLES["polar"])
ss.setdefault("pstore", {})  # name -> dict(v, lo, hi, step)

# Keyed settings and their defaults. Widgets read these through their key (no value= argument), so
# presets can set them and a control that is hidden for the current kind keeps its value.
DEFAULTS = dict(
    size=40.0, sw=1.8, sh=1.2, draft=20.0, px=0.05, relief=3.0, true_scale=True, base=0.0,
    loop_on=True, loop_auto=True, loop_angle=90.0, loop_shift=0.0, loop_od=5.0, loop_id=1.8, loop_h=1.5,
    rot=0.0, flip=False,
    tex_h=0.15, tex_p=0.8, tex_f=0.5, tex_a=0.0, tex_seed=1,
    pair=True, wall=3.0, margin=6.5, lid_t=5.0, overflow=True, vents=4, pockets=True,
)
for _k, _v in DEFAULTS.items():
    if _k in ss:
        ss[_k] = ss[_k]          # keep the value even on runs where its widget is not shown
    else:
        ss[_k] = _v

MODE = ui.theme_type(st)
st.markdown(ui.css(MODE), unsafe_allow_html=True)


# ---------- parameter state helpers ----------
def _store(name):
    return ss["pstore"].setdefault(name, dict(v=1.0, lo=-5.0, hi=5.0, step=0.01))


def _on_slider(name):
    _store(name)["v"] = ss[f"sl_{name}"]
    ss[f"nu_{name}"] = ss[f"sl_{name}"]


def _on_number(name):
    s = _store(name)
    v = min(max(ss[f"nu_{name}"], s["lo"]), s["hi"])
    s["v"] = v
    ss[f"sl_{name}"] = v
    ss[f"nu_{name}"] = v


def _on_range(name, field):
    s = _store(name)
    s[field] = ss[f"{field}_{name}"]
    if s["lo"] >= s["hi"]:
        s["hi"] = s["lo"] + 1.0
    s["v"] = min(max(s["v"], s["lo"]), s["hi"])


def _on_example():
    ss["text"] = EXAMPLES[ss["example"]]


def _apply_preset(name):
    for k, v in ui.PRESETS[name].items():
        ss[k] = v


def param_widgets(names):
    vals = {}
    for n in names:
        s = _store(n)
        s["v"] = min(max(s["v"], s["lo"]), s["hi"])
        # set widget state before instantiation (allowed), never after
        ss[f"sl_{n}"] = s["v"]
        ss[f"nu_{n}"] = s["v"]
        c1, c2 = st.columns([3, 1])
        c1.slider(n, s["lo"], s["hi"], step=s["step"], key=f"sl_{n}",
                  on_change=_on_slider, args=(n,))
        c2.number_input(n, step=s["step"], format="%.4g", key=f"nu_{n}",
                        label_visibility="collapsed", on_change=_on_number, args=(n,))
        vals[n] = s["v"]
    if names:
        with st.expander("Slider ranges (min / max / step)"):
            for n in names:
                s = _store(n)
                a, b, c = st.columns(3)
                ss[f"lo_{n}"], ss[f"hi_{n}"], ss[f"step_{n}"] = s["lo"], s["hi"], s["step"]
                a.number_input(f"{n} min", key=f"lo_{n}", on_change=_on_range, args=(n, "lo"))
                b.number_input(f"{n} max", key=f"hi_{n}", on_change=_on_range, args=(n, "hi"))
                c.number_input(f"{n} step", min_value=1e-6, format="%.4g", key=f"step_{n}",
                               on_change=_on_range, args=(n, "step"))
    return vals


def show_html(html, height):
    # st.iframe replaces components.html in newer Streamlit
    if hasattr(st, "iframe"):
        st.iframe(html, height=height)
    else:
        import streamlit.components.v1 as components
        components.html(html, height=height)


def plot(fig, key=None):
    """st.plotly_chart across Streamlit versions (width='stretch' is newer than use_container_width)."""
    try:
        st.plotly_chart(fig, width="stretch", key=key)
    except TypeError:
        st.plotly_chart(fig, use_container_width=True, key=key)


def md(html_text):
    st.markdown(html_text, unsafe_allow_html=True)


# ---------- plotting ----------
TOK = ui.TOKENS[MODE]
SURFACE_SCALE = [[0, TOK["panel"]], [0.5, TOK["clay"]], [1, TOK["accent"]]]


def make_figure(res, equal):
    fig = go.Figure()
    if res.kind == "surface":
        fig.add_trace(go.Surface(x=res.X, y=res.Y, z=res.Z, colorscale=SURFACE_SCALE, showscale=False))
        fig.update_layout(scene=dict(aspectmode="data"))
    else:
        for pl in res.polylines:
            fig.add_trace(go.Scatter(x=pl[:, 0], y=pl[:, 1], mode="lines",
                                     line=dict(color=TOK["accent"], width=2.5), showlegend=False))
        if equal:
            fig.update_yaxes(scaleanchor="x", scaleratio=1)
    fig.update_layout(height=460, margin=dict(l=10, r=10, t=10, b=10))
    return ui.style_figure(fig, MODE)


def heightmap_figure(H, px, title):
    step = max(1, int(max(H.shape) // 160))
    Hs = H[::step, ::step]
    fig = go.Figure(go.Surface(z=Hs, x=np.arange(Hs.shape[1]) * px * step,
                               y=np.arange(Hs.shape[0]) * px * step, colorscale=SURFACE_SCALE, showscale=False))
    fig.update_layout(height=440, margin=dict(l=0, r=0, t=30, b=0), title=title,
                      scene=dict(aspectmode="data", camera=dict(eye=dict(x=0.0, y=-1.5, z=3.0))))
    return ui.style_figure(fig, MODE)


PRICES = pathlib.Path(__file__).with_name("prices.json")


def load_prices():
    try:
        return json.loads(PRICES.read_text())
    except Exception:
        return {}


def save_prices(d):
    try:
        if d != load_prices():
            PRICES.write_text(json.dumps(d, indent=1))
    except Exception:
        pass


def balls_figure(H, px, cb):
    step = max(1, int(max(H.shape) // 400))
    Hs = H[::step, ::step]
    fig = go.Figure(go.Heatmap(z=Hs, dx=px * step, dy=px * step, x0=0, y0=0,
                               colorscale=[[0, "rgba(0,0,0,0)"], [1e-6, TOK["clay"]], [1, TOK["clay_dark"]]],
                               showscale=False, hoverinfo="skip"))
    r = cb["d_mm"] / 2
    for i, (x, y) in enumerate(cb["balls"], 1):
        fig.add_shape(type="circle", x0=x - r, x1=x + r, y0=y - r, y1=y + r,
                      line=dict(color=TOK["accent"], width=2), fillcolor="rgba(30,107,99,0.16)")
        fig.add_annotation(x=x, y=y, text=str(i), showarrow=False,
                           font=dict(color=TOK["ink"], size=14, weight=700) if _PLOTLY_WEIGHT else dict(color=TOK["ink"], size=14))
    fig.update_yaxes(scaleanchor="x", scaleratio=1, title="mm")
    fig.update_xaxes(title="mm")
    fig.update_layout(height=420, margin=dict(l=10, r=10, t=10, b=10))
    return ui.style_figure(fig, MODE)


def _plotly_font_weight():
    try:
        go.layout.annotation.Font(weight=700)
        return True
    except Exception:
        return False


_PLOTLY_WEIGHT = _plotly_font_weight()


def mesh_figure(mesh, title, target_faces=150000, height=420, axes=False):
    v, f = np.asarray(mesh.vertices, float), np.asarray(mesh.faces, np.int64)
    if len(f) > target_faces:
        try:
            import fast_simplification as fs
            v, f = fs.simplify(v, f.astype(np.int32), target_reduction=1 - target_faces / len(f))
        except Exception:
            pass
    fig = go.Figure(go.Mesh3d(x=v[:, 0], y=v[:, 1], z=v[:, 2], i=f[:, 0], j=f[:, 1], k=f[:, 2],
                              color=TOK["clay"], flatshading=False, hoverinfo="skip",
                              lighting=dict(ambient=0.5, diffuse=0.85, specular=0.2, roughness=0.65),
                              lightposition=dict(x=-200, y=300, z=400)))
    fig.update_layout(height=height, margin=dict(l=0, r=0, t=30 if title else 0, b=0), title=title,
                      scene=dict(aspectmode="data", camera=dict(eye=dict(x=0.0, y=-1.1, z=3.3))))
    ui.style_figure(fig, MODE)
    if not axes:
        fig.update_scenes(xaxis_visible=False, yaxis_visible=False, zaxis_visible=False)
    return fig


PRESS_GUIDE = """
**Polymer clay (STAEDTLER FIMO Soft)**
- Dust the mould lightly with cornstarch, or wet it with water. Chill the clay and the mould for 10-15 minutes first.
- Press firmly, trim the flash flat with a blade across the land, then pop the piece out of the resin mould **before baking**.
  Printed resin may soften at baking temperature (untested).
- Bake at **110 C / 230 F**, never above 130 C / 265 F, for 30 minutes per 6 mm of thickness. Check with an oven thermometer.
  Bake on a tile and tent with foil. Ventilate. Do not use food trays.
- Use strand height 2.0 mm for polymer clay.
- Shrinkage compensation is not needed for polymer clay. (Earthenware shrinks about 6.4 percent in total: scale up by about 1.07.)

**Printing the mould**
- Wash printed resin in isopropyl alcohol and post-cure it fully before it touches clay.
- Tilt the plate 30-45 deg when printing to reduce layer lines on the cavity face.
"""

# ---------- page frame ----------
md('<header class="ep-mast"><h1>Equation playground</h1>'
   '<p>Turn an equation into a press mould for clay earrings, pendants and charms.</p></header>')

ctrl_col, prev_col = st.columns([11, 10], gap="large")
with prev_col:
    md('<span class="ep-preview-anchor"></span>')
    preview_box = st.container()
    summary_box = st.container()
with ctrl_col:
    T = st.tabs(STEPS)

# ---------- 1 Design ----------
with T[0]:
    md('<p class="ep-lede">Pick an example or type your own equation. The preview follows every change.</p>')
    st.selectbox("Start from an example", EXAMPLE_ORDER, key="example", on_change=_on_example,
                 format_func=lambda k: f"{k.capitalize()}: {EXAMPLES[k]}"[:48], index=3)
    st.text_area("Equation", key="text", height=90,
                 help="Separate parts with a comma, semicolon or new line. Use ^ for powers, e.g. x^2. "
                      "Kinds: y = f(x), f(x, y) = g(x, y), x = f(t), y = g(t), r = f(theta), z = f(x, y).")

    spec, err = None, None
    try:
        spec = core.parse(ss["text"])
        ss["last_spec"] = spec
    except core.EquationError as e:
        err = str(e)
    except Exception:  # defensive: never crash the UI on bad input
        err = "Could not read this equation. Check the syntax."
    if spec is None:
        spec = ss.get("last_spec")
    if err:
        st.error(err + (" The preview shows the last equation that worked." if spec else ""))
    if spec is None:
        st.info("Type an equation above, for example r = 1 + cos(3 theta).")
        st.stop()

    k1, k2 = st.columns([1, 3])
    k1.markdown(f'<span class="ep-kind">{spec.kind}</span>', unsafe_allow_html=True)
    with k2:
        st.latex(spec.latex)

    md(ui.heading("Parameters"))
    if not spec.params:
        st.caption("This equation has no parameters. Add a letter such as a or b to get a slider.")
    pvals = param_widgets(spec.params)

    with st.expander("Plot range and detail"):
        domain = {}
        for ax, (d0, d1) in spec.domain.items():
            a, b = st.columns(2)
            k = f"dom_{spec.kind}_{ax}"
            lo = a.number_input(f"{ax} min", value=float(d0), key=k + "_lo", format="%.4g")
            hi = b.number_input(f"{ax} max", value=float(d1), key=k + "_hi", format="%.4g")
            if hi > lo:
                domain[ax] = (lo, hi)
            else:
                domain[ax] = (d0, d1)
                st.warning(f"{ax}: min must be below max. Using default range {d0:g} to {d1:g}.")
        n_samples = st.number_input("Samples n", 50, 5000, 800, step=50,
                                    help="Points along the curve. More is smoother but slower.")
        equal = st.checkbox("Equal aspect", value=True, help="2D plot: same scale on both axes.")
        animate = st.checkbox("Animate changes", value=True,
                              help="2D plot: morph smoothly from the previous plot to the new one.")

    # ---------- sample ----------
    try:
        res = core.sample(spec, pvals, domain, int(n_samples))
        ss["last_res"] = res
    except core.EquationError as e:
        st.error(str(e))
        res = ss.get("last_res")
    except Exception:
        st.error("Could not plot this equation with these values. Try other parameters or ranges."
                 + (" The preview shows the last plot that worked." if ss.get("last_res") else ""))
        res = ss.get("last_res")
    if res is None:
        st.stop()
    for w in res.warnings:
        st.warning(w)
    md(ui.next_hint("Next: <b>2 Shape</b> sets the size, strand and hanging loop."))

is_surface = res.kind == "surface"

# ---------- 4 Mould (rendered before Shape: Shape and Build depend on the form type) ----------
with T[3]:
    md('<p class="ep-lede">How the mould is made. The defaults suit small polymer clay pieces.</p>')
    two_sided = st.radio("Form type", ["Full 3D (two halves)", "Flat back (mould + lid)"],
                         help="Full 3D: bottom + top half pressed together, piece domed both sides. "
                              "Flat back: one mould, flat lid.").startswith("Full")
    pair = st.checkbox("Pair (L + mirrored R)", key="pair",
                       help="Two cavities in one mould: the piece and its mirror image, for a pair of earrings.")
    pins = st.checkbox("Alignment pins", value=two_sided, key=f"pins_{two_sided}",
                       help="3 pins on the lid / top half, sockets in the mould. One pin oversize so it only fits one way.")
    with st.expander("Fine-tune the mould"):
        wall = st.number_input("Floor wall (mm)", 1.0, 15.0, step=0.5, key="wall",
                               help="Resin under the cavity. 2 mm or more keeps the block stiff.")
        margin = st.number_input("Margin (mm)", 1.0, 20.0, step=0.5, key="margin",
                                 help="Resin around the cavity. With pins on, grown automatically to 6.3 mm if smaller.")
        overflow = st.checkbox("Overflow gutter + vent lines", key="overflow",
                               help="A channel round the cavity and thin lines to it, so extra clay has somewhere to go.")
        vents = st.number_input("Vent lines per cavity", 0, 12, step=1, key="vents")
        pockets = st.checkbox("Relief pockets in enclosed gaps", key="pockets",
                              help="Hollows inside closed loops of the shape so trapped clay can escape.")
    with st.expander("Flat-back options"):
        if two_sided:
            st.caption("These apply to Flat back only. Full 3D uses a mirrored top half instead.")
        lid_t = st.number_input("Lid thickness (mm)", 1.0, 15.0, step=0.5, key="lid_t", disabled=two_sided,
                                help="Flat-back lid only. Ignored in Full 3D (the top half is a mirrored mould).")
        base = st.number_input("Base plate (mm)", 0.0, 5.0, step=0.2, key="base", disabled=two_sided,
                               help="A flat plate under the whole piece, e.g. to back an open shape. Ignored in Full 3D.")
    md(ui.next_hint("Next: <b>5 Build</b> makes the mould and checks it."))

# ---------- 2 Shape ----------
with T[1]:
    md('<p class="ep-lede">Size and strand of the clay piece. Start from a preset, then adjust.</p>')
    md(ui.heading("Start from a preset"))
    pc = st.columns(len(ui.PRESETS))
    for col, name in zip(pc, ui.PRESETS):
        col.button(name, key=f"preset_{name}", on_click=_apply_preset, args=(name,))
    current = ui.matching_preset(ss)
    st.caption(f"Using the {current} preset." if current else "Custom settings.")

    md(ui.heading("Size and strand"))
    size = st.number_input("Size (mm)", 5.0, 200.0, step=1.0, key="size",
                           help="Largest side of the finished piece along the strand centre.")
    s1, s2 = st.columns(2)
    sw = s1.number_input("Strand width (mm)", 0.4, 10.0, step=0.1, key="sw",
                         help="How wide the clay line is. 1 mm or more is strong enough to unmould.")
    sh = s2.number_input("Strand height (mm)", 0.3, 10.0, step=0.1, key="sh",
                         help="How thick the clay line is. About 2 mm suits polymer clay.")
    if is_surface:
        true_scale = st.checkbox("True-scale height", key="true_scale",
                                 help="Height keeps the equation's proportions, so a revolved shape stays round. "
                                      "Off: height is normalised to Relief.")
        relief = st.number_input("Relief (mm, surface)", 0.5, 20.0, step=0.5, key="relief", disabled=true_scale,
                                 help="Height of the surface piece when true-scale height is off.")
        if true_scale:
            ok = np.isfinite(res.Z)
            if ok.any():
                ext = max(np.ptp(res.X[ok]), np.ptp(res.Y[ok]))
                relief = float(np.clip(np.ptp(res.Z[ok]) * size / max(ext, 1e-9), 0.8, 30.0))
                st.caption(f"Height {relief:.1f} mm per half.")
        else:
            st.info("Height is normalised to Relief; amplitude only changes the shape, not the height.")
    else:
        relief = ss["relief"]

    md(ui.heading("Hanging loop"))
    loop = st.checkbox("Hanging loop", key="loop_on", disabled=is_surface)
    if is_surface:
        st.caption("Surface pieces get no hanging loop.")
    loop = bool(loop) and not is_surface
    loop_auto, loop_angle = ss["loop_auto"], ss["loop_angle"]
    loop_shift, loop_od, loop_id, loop_h = ss["loop_shift"], ss["loop_od"], ss["loop_id"], ss["loop_h"]
    if loop:
        loop_auto = st.checkbox("Loop auto (top, over centre of mass)", key="loop_auto",
                                help="Puts the loop at the top, above the balance point, so the piece hangs straight.")
        if not loop_auto:
            loop_angle = st.slider("Loop position (deg, 0 right, 90 top)", 0.0, 360.0, step=1.0, key="loop_angle")
        with st.expander("Loop size and offset"):
            l1, l2 = st.columns(2)
            loop_od = l1.number_input("Loop outer dia (mm)", 2.0, 20.0, step=0.1, key="loop_od")
            loop_id = l2.number_input("Loop hole dia (mm)", 0.8, 15.0, step=0.1, key="loop_id",
                                      help="1.2 mm or more takes a jump ring.")
            loop_h = l1.number_input("Loop height (mm)", 0.5, 10.0, step=0.1, key="loop_h")
            loop_shift = l2.number_input("Loop shift out (+) / in (-) (mm)", -5.0, 10.0, step=0.1, key="loop_shift")

    if not is_surface:
        md(ui.heading("Turn and mirror"))
        rot = st.slider("Rotate shape (deg)", -180.0, 180.0, step=1.0, key="rot",
                        help="Turns the shape before the loop is placed.")
        flip = st.checkbox("Mirror shape left-right", key="flip")
    else:
        rot, flip = ss["rot"], ss["flip"]

    with st.expander("Fine-tune the strand"):
        draft = st.number_input("Draft (deg)", 0.0, 45.0, step=1.0, key="draft",
                                help="Taper of the strand walls. 10-20 deg lets the clay drop out of the mould.")
    md(ui.next_hint("Next: <b>3 Texture</b> adds an optional raised pattern."))

# ---------- 3 Texture ----------
with T[2]:
    md('<p class="ep-lede">An optional raised pattern on top of the strand, to catch paint and light.</p>')
    tex_name = st.selectbox("Pattern", ["None"] + [k.capitalize() for k in texture.KINDS], key="tex_kind",
                            help="Shows best on wide strands (try 4-6 mm) and on surface kinds.")
    tex_on = tex_name != "None"
    tex_height, tex_pitch, tex_feature = ss["tex_h"], ss["tex_p"], ss["tex_f"]
    tex_angle, tex_seed = ss["tex_a"], ss["tex_seed"]
    if tex_on:
        tex_height = st.slider("Texture height (mm)", 0.02, 1.0, step=0.01, key="tex_h",
                               help="How far the pattern rises above the surface. 0.1-0.3 is subtle.")
        tex_pitch = st.slider("Spacing (mm)", 0.3, 5.0, step=0.05, key="tex_p",
                              help="Centre-to-centre distance. Below 0.3 mm will not print or press cleanly.")
        tex_feature = st.slider("Feature size", 0.1, 1.0, step=0.05, key="tex_f",
                                help="How much of each cell the raised feature fills (bigger = fatter, denser).")
        tex_angle = st.slider("Pattern angle (deg)", -90.0, 90.0, step=1.0, key="tex_a")
        if tex_name == "Stipple":
            tex_seed = st.number_input("Random seed (stipple)", 0, 9999, step=1, key="tex_seed",
                                       help="Change it for a different random scatter.")
        if sw < 3.0 and not is_surface:
            st.caption("Tip: the strand is %.1f mm wide, so the texture is tiny. Try Strand width 4-6 mm in Shape." % sw)
    else:
        st.caption("No texture. Choose a pattern to see its settings.")
    md(ui.next_hint("Next: <b>4 Mould</b> chooses a two-part or flat-back mould."))

# ---------- 5 Build: layout slots ----------
with T[4]:
    build_intro = st.container()
    build_actions = st.container()
    build_quality = st.container()
    build_results = st.container()
with build_quality:
    with st.expander("Build quality"):
        px = st.number_input("Pixel (mm)", 0.02, 0.2, step=0.01, format="%.3f", key="px",
                             help="Grid size of the build. 0.05 mm prints crisply; smaller is finer but slower "
                                  "and needs more memory.")

form_opt = geo.FormOptions(size_mm=size, strand_w=sw, strand_h=sh, draft_deg=draft, px=px,
                           loop=loop, relief_mm=relief, base_mm=base,
                           loop_auto=loop_auto, loop_angle_deg=loop_angle, loop_shift_mm=loop_shift,
                           loop_od=loop_od, loop_id=loop_id, loop_h=loop_h,
                           tex_kind=(tex_name.lower() if tex_on else ""), tex_height=tex_height,
                           tex_pitch=tex_pitch, tex_feature=tex_feature, tex_angle=tex_angle,
                           tex_seed=int(tex_seed))
mould_opt = geo.MouldOptions(wall=wall, margin=margin, pair=pair, lid_t=lid_t, overflow=overflow,
                             vents=int(vents), pockets=pockets, two_sided=two_sided, pins=pins)
key = json.dumps([ss["text"], pvals, domain, int(n_samples), vars(form_opt), vars(mould_opt), rot, flip],
                 sort_keys=True, default=str)


def placed(res, fit=False):
    """Result with rotate / mirror applied (2D kinds only). With fit=True the curve is first
    fitted to size_mm, then rotated / mirrored, so rotation never rescales the piece."""
    if res.kind == "surface" or (rot == 0 and not flip and not fit):
        return res
    cl = list(res.closed or [])
    cl += [False] * (len(res.polylines) - len(cl))
    pairs = [(p, c) for p, c in zip(res.polylines, cl) if p is not None and len(p) >= 2]
    pl = [p for p, _ in pairs]
    if fit:
        pl = geo.fit_polylines(pl, size)
    c, s_ = np.cos(np.radians(rot)), np.sin(np.radians(rot))
    R = np.array([[c, -s_], [s_, c]])
    pl = [(p * ([-1, 1] if flip else [1, 1])) @ R.T for p in pl]
    return types.SimpleNamespace(kind=res.kind, polylines=pl, closed=[c_ for _, c_ in pairs],
                                 X=None, Y=None, Z=None)


_HAS_FIT = "fit" in inspect.signature(geo.build_all).parameters
MEM_BUDGET_GB = 8.0


def mem_guard(bpx):
    """Error text if the build would likely run out of memory, else None."""
    est = getattr(geo, "estimate_build_gb", None)
    if est is None:
        return None
    try:
        gb = float(est(size, bpx, bool(two_sided), bool(pins)))
    except Exception:
        return None
    if gb > MEM_BUDGET_GB:
        return (f"This build needs about {gb:.1f} GB of memory (limit {MEM_BUDGET_GB:g} GB). "
                "Increase Pixel or reduce Size.")
    return None


# ---------- 5 Build: actions ----------
with build_intro:
    md('<p class="ep-lede">Build makes the print-quality mould and checks that the clay will press and release '
       'well. Draft build is a quicker look for checking only.</p>')
with build_actions:
    bc = st.columns([1, 1.4, 2.6], gap="small")
    do_final = bc[0].button("Build", type="primary", help="Print quality at the Pixel size (10-25 s).")
    do_draft = bc[1].button("Draft build", help="Fast look at 0.1 mm pixel (about 5 s). Not for printing.")
if do_draft or do_final:
    with build_actions:
        _wait = st.empty()
        with _wait.container():
            loader.show("Building draft, about 10 s" if do_draft else "Building mould, about 25 s", height=420)
        if True:
            try:
                bpx = max(px, 0.1) if do_draft else px
                fo = dataclasses.replace(form_opt, px=bpx)
                guard = mem_guard(bpx)
                if guard:
                    raise MemoryError(guard)
                if _HAS_FIT:
                    out = geo.build_all(placed(res, fit=True), fo, mould_opt, fit=False)
                else:
                    out = geo.build_all(placed(res), fo, mould_opt)
                ss["build"] = dict(
                    key=key, base_mm=float(fo.base_mm), svg=out.get("svg"), check=out["check"], H=out["H"], px=bpx,
                    draft=do_draft, loop=bool(loop),
                    form_stl=geo.stl_bytes(out["form"]), mould_stl=geo.stl_bytes(out["mould"]),
                    lid_stl=geo.stl_bytes(out["lid"]), form=out["form"], mould=out["mould"], lid=out["lid"],
                    two_sided=bool(out.get("two_sided")), pair=bool(pair),
                    design=dict(equation=ss["text"], params=pvals, domain=domain, rotate_deg=rot, mirror=flip,
                                form=vars(fo), mould=vars(mould_opt)),
                )
            except (ValueError, MemoryError) as e:
                st.error(str(e))
            except Exception:
                st.error("Build failed. Try a different size, pixel or wall setting.")
            finally:
                _wait.empty()

b = ss.get("build")
stale = bool(b) and b["key"] != key
rows = ui.check_summary(b["check"], loop=b.get("loop", True)) if b else []
n_warn = ui.count_warnings(rows)

# ---------- 5 Build: results ----------
with build_results:
    if not b:
        st.caption("Nothing built yet. Press Build when the preview looks right.")
    else:
        chk = b["check"]
        if stale:
            st.info("Inputs changed since this build. Press Build to refresh.")
        if b.get("draft"):
            st.warning("Draft build (0.1 mm pixel). Press Build before printing.")
        md(ui.heading("Check"))
        if n_warn:
            md(f'<p class="ep-lede">{n_warn} thing{"s" if n_warn > 1 else ""} to look at before you print. '
               'Each one says what to change.</p>')
        else:
            md('<p class="ep-lede ep-allok">All checks passed. The piece should press and release cleanly.</p>')
        md(ui.checks_html(rows))
        mf, mg = chk.get("min_feature_mm"), chk.get("min_gap_mm")
        dims = lambda k: " x ".join(f"{v:.1f}" for v in (chk.get(k) or [])) + " mm"
        yn = lambda v: "yes" if v else ("no" if v is not None else "n/a")
        with st.expander("All measurements"):
            st.table({
                "Form (w, h, t)": dims("form_mm"),
                "Mould block": dims("block_mm"),
                "Resin for mould": f"{chk.get('resin_ml') or 0:.1f} ml",
                "Clay per piece": f"{chk.get('clay_cm3', 0):.2f} cm³",
                "Separate pieces": str(chk.get("bodies", "?")),
                "Enclosed gaps / relief pockets": f"{chk.get('enclosed_gaps', 'n/a')} / {chk.get('pockets', 'n/a')}",
                "Hang tilt": "n/a" if chk.get("hang_tilt_deg") is None else f"{chk['hang_tilt_deg']:.1f} deg",
                "Vent lines / pins": f"{chk.get('vents', 'n/a')} / {chk.get('pins', 'n/a')}",
                "Max thickness": f"{chk.get('max_thick_mm', 0):.2f} mm",
                "Thinnest feature": "n/a" if mf is None else f"{mf:.2f} mm",
                "Thinnest resin wall": "n/a" if mg is None else f"{mg:.2f} mm",
                "Watertight form / mould": f"{yn(chk.get('form_watertight'))} / {yn(chk.get('mould_watertight'))}",
            })
            for w in chk.get("warnings", []):
                st.caption(f"Raw check note: {w}")

        part2 = "Top half" if b.get("two_sided") else "Lid"
        md(ui.heading("Look at the parts"))
        view = st.radio("3D preview", ["Mould", part2, "Form", "Heightmap"], horizontal=True)
        if view == "Mould":
            plot(mesh_figure(b["mould"], None, height=420))
        elif view == part2:
            plot(mesh_figure(b["lid"], None, height=420))
        elif view == "Form":
            plot(mesh_figure(b["form"], None, height=420))
        else:
            plot(heightmap_figure(b["H"], b["px"], None))
        md(ui.next_hint("Next: <b>6 Clay &amp; export</b> shows how much clay to use and has the files."))

# ---------- 6 Clay & export ----------
cb, cost = None, None
with T[5]:
    if not b:
        md('<p class="ep-lede">Build the mould first in <b>5 Build</b>. This step then shows how many clay balls to '
           'roll, what each piece costs and the files to download.</p>')
    else:
        md('<p class="ep-lede">How much clay to roll, what a piece costs, and the files for your printer.</p>')
        md(ui.heading("Clay"))
        clay_type = st.selectbox("Clay type (for grams)", list(clay.CLAY_TYPES), key="clay_type",
                                 help="Approximate densities. Weigh one ball to correct.")
        k1, k2 = st.columns(2)
        extra = k1.number_input("Extra clay (%)", 0.0, 100.0, 15.0, step=1.0,
                                help="Over the exact cavity volume. The surplus goes to the overflow lines.")
        nballs = k2.number_input("Balls per piece (0 = auto)", 0, 12, 0, step=1)
        show_balls = st.checkbox("Show ball placement", value=True)
        dens = clay.CLAY_TYPES[clay_type]
        try:
            cb = clay.clay_balls(b["H"], b["px"], two_sided=b.get("two_sided", False),
                                 extra_pct=extra, n=int(nballs), density=dens,
                                 base_mm=0.0 if b.get("two_sided") else float(b.get("base_mm", 0.0)))
            st.markdown(f"Roll **{cb['n']} balls of {cb['d_mm']:.1f} mm** per piece, about **{cb['grams']:.2f} g**. "
                        f"Cavity {cb['cavity_mm3'] / 1000:.3f} cm³, clay {cb['clay_mm3'] / 1000:.3f} cm³. "
                        "Place them where the circles show; the marks are only in this editor, not in any STL.")
            if cb.get("base_mm3"):
                st.caption(f"Includes base plate: {cb['base_mm3'] / 1000:.3f} cm³ of clay "
                           f"({b['base_mm']:g} mm over the whole form rectangle).")
            if cb.get("warning"):
                st.warning(cb["warning"])
            if cb["share_err_pct"] > 15:
                st.caption(f"Ball zones uneven by up to {cb['share_err_pct']:.0f}%. Push clay toward thin areas.")
            if show_balls:
                plot(balls_figure(b["H"], b["px"], cb))
        except ValueError as e:
            cb = None
            st.warning(str(e))
        except Exception:
            cb = None
            st.warning("Could not work out the clay balls for this form.")

        md(ui.heading("Cost"))
        saved = load_prices()
        with st.expander("What you paid (saved for next time)", expanded=not saved.get("clay_paid")):
            q = st.columns(2)
            clay_paid = q[0].number_input("Clay: price paid", 0.0, 10000.0, float(saved.get("clay_paid", 0.0)), step=0.5)
            clay_g = q[1].number_input("Clay: amount bought (g)", 1.0, 100000.0, float(saved.get("clay_g", 1000.0)), step=10.0)
            resin_paid = q[0].number_input("Resin: price paid", 0.0, 10000.0, float(saved.get("resin_paid", 0.0)), step=0.5)
            resin_ml_b = q[1].number_input("Resin: amount bought (ml)", 1.0, 100000.0, float(saved.get("resin_ml", 1000.0)), step=50.0)
            waste = q[0].number_input("Clay waste (%)", 0.0, 100.0, float(saved.get("waste", 0.0)), step=1.0,
                                      help="Clay lost per press on top of the ball amount.")
            uses = q[1].number_input("Presses per mould", 1, 100000, int(saved.get("uses", 50)), step=10,
                                     help="How many presses the printed mould is expected to last.")
        save_prices(dict(clay_paid=clay_paid, clay_g=clay_g, resin_paid=resin_paid, resin_ml=resin_ml_b,
                         waste=waste, uses=uses))
        if cb:
            per_press = 2 if b.get("pair") else 1
            clay_cost = cb["grams"] * (1 + waste / 100) * clay_paid / clay_g
            resin_ml = (b["mould"].volume + b["lid"].volume) / 1000.0
            mould_cost = resin_ml * resin_paid / resin_ml_b
            mould_share = mould_cost / uses / per_press
            cost = dict(piece=clay_cost + mould_share, priced=bool(clay_paid or resin_paid))
            if not cost["priced"]:
                st.caption("Enter what you paid for clay and resin above to see the cost per piece.")
            st.table({
                "Clay price": f"{clay_paid / clay_g:.4f} per g",
                "Clay per piece": f"{cb['grams'] * (1 + waste / 100):.2f} g = {clay_cost:.3f}",
                "Mould set resin": f"{resin_ml:.1f} ml = {mould_cost:.2f}",
                "Mould share per piece": f"{mould_share:.4f} (over {uses} presses, {per_press} per press)",
                "Material cost per piece": f"{clay_cost + mould_share:.3f}",
                "Material cost per pair": f"{2 * (clay_cost + mould_share):.3f}",
            })
            st.caption(f"Clay grams use density {dens:g} g/cm³ (approximate, {clay_type.split(' (')[0].lower()}). "
                       "Weigh one ball to correct. Excludes findings, glaze, power and time.")

        md(ui.heading("Download"))
        if b.get("draft") or stale:
            st.caption("These files are from a draft or an older build. Press Build in 5 Build before printing.")
        part2 = "Top half" if b.get("two_sided") else "Lid"
        d = st.columns(2)
        d[0].download_button("Mould STL", b["mould_stl"], "mould.stl", "model/stl")
        d[1].download_button(f"{part2} STL", b["lid_stl"], "top_half.stl" if b.get("two_sided") else "lid.stl", "model/stl")
        d[0].download_button("Form STL", b["form_stl"], "form.stl", "model/stl")
        if b["svg"]:
            d[1].download_button("SVG", b["svg"].encode("utf-8"), "curve.svg", "image/svg+xml")

        def make_zip():
            buf = io.BytesIO()
            info = dict(design=b["design"], check=b["check"])
            if cb:
                info["clay"] = dict(balls_per_piece=cb["n"], ball_d_mm=round(cb["d_mm"], 2),
                                    cavity_cm3=round(cb["cavity_mm3"] / 1000, 4), clay_cm3=round(cb["clay_mm3"] / 1000, 4),
                                    grams=round(cb["grams"], 3), ball_xy_mm=[[round(v, 2) for v in p] for p in cb["balls"]])
            with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
                if b["svg"]:
                    z.writestr("curve.svg", b["svg"])
                z.writestr("form.stl", b["form_stl"])
                z.writestr("mould.stl", b["mould_stl"])
                z.writestr("top_half.stl" if b.get("two_sided") else "lid.stl", b["lid_stl"])
                z.writestr("design.json", json.dumps(info, indent=1, default=str))
            return buf.getvalue()

        if st.checkbox("Prepare zip of everything (STLs, SVG, design.json with equation, settings, clay balls)"):
            st.download_button("Download zip", make_zip(), "equation_mould.zip", "application/zip", type="primary")

    with st.expander("How to press, bake and release"):
        st.markdown(PRESS_GUIDE)

# ---------- 7 Hand press (v5 / v5b face plate) ----------
with T[6]:
    hand_press_ui.render(res, ss["text"], md, plot, mesh_figure, heightmap_figure, ui)

# ---------- live preview (pinned beside the steps) ----------
with preview_box:
    view_mode = st.radio("View", ["3D model", "2D plot"], horizontal=True, key="view_mode",
                         label_visibility="collapsed",
                         help="3D: the pressed form, drag to rotate, scroll to zoom. 2D: the equation plot.")
    if view_mode == "3D model":
        # coarse pixel keeps it fast, but keep the strand >= ~5 px wide when feasible; grid capped near 250 x 250
        lpx = max(px, size / 250.0, min(max(px, 0.2, size / 220.0), sw / 5.0))
        if tex_on:    # resolve the pattern: at least ~6 pixels per spacing, never finer than the grid cap
            lpx = max(px, size / 250.0, min(lpx, tex_pitch / 6.0))
        lkey = json.dumps([ss["text"], pvals, domain, int(n_samples), vars(dataclasses.replace(form_opt, px=lpx)),
                           rot, flip, two_sided], sort_keys=True, default=str)
        if ss.get("live3d_key") != lkey:
            try:
                r3 = placed(res, fit=_HAS_FIT)
                fo3 = dataclasses.replace(form_opt, px=lpx)
                if r3.kind == "surface":
                    H3, _ = geo.surface_heightmap(r3.X, r3.Y, r3.Z, fo3)
                else:
                    pairs = [(p, c) for p, c in zip(r3.polylines, list(r3.closed) + [False] * len(r3.polylines))
                             if p is not None and len(p) >= 2]
                    pl3 = [p for p, _ in pairs]
                    pm = pl3 if _HAS_FIT else geo.fit_polylines(pl3, fo3.size_mm)
                    H3, _ = geo.curve_heightmap(pm, [c for _, c in pairs], fo3)
                ss["live3d"] = geo.form_mesh(H3, lpx, fo3.base_mm, two_sided=bool(two_sided))
                ss["live3d_key"] = lkey
                ss["live3d_err"] = None
            except Exception as e:
                ss["live3d_err"] = str(e) if isinstance(e, ValueError) else "Could not make the 3D model for these settings."
        if ss.get("live3d_err"):
            st.warning(ss["live3d_err"])
        elif ss.get("live3d") is not None:
            plot(mesh_figure(ss["live3d"], None), key="live3d_chart")
            st.caption("Coarse preview of the clay piece. Drag to turn it. Build makes the print-quality version.")
        ss["shown_res"] = res
    else:
        prev = ss.get("shown_res")
        fig, animated = anim.morph_figure(lambda r: make_figure(r, equal), res, prev if animate else None)
        if animated:
            show_html(anim.to_html(fig), 480)
        else:
            plot(fig)
        ss["shown_res"] = res

        if spec.params:
            with st.expander("Animate a parameter (drag the slider to watch it change live)"):
                a1, a2, a3 = st.columns(3)
                sweep_name = a1.selectbox("Parameter", spec.params, key="sweep_name")
                sweep_steps = a2.slider("Frames", 10, 60, 30, key="sweep_steps")
                show_sweep = a3.checkbox("Show sweep", key="sweep_on")
                if show_sweep:
                    st0 = _store(sweep_name)
                    try:
                        sfig, nfr = anim.sweep_figure(lambda r: make_figure(r, equal), spec, pvals, domain,
                                                      int(min(n_samples, 400)), sweep_name,
                                                      st0["lo"], st0["hi"], sweep_steps)
                        show_html(anim.to_html(sfig, animated=False), 620)
                        st.caption(f"{nfr} frames, {sweep_name} from {st0['lo']:g} to {st0['hi']:g} "
                                   "(change the range under Slider ranges in 1 Design).")
                    except ValueError as e:
                        st.warning(str(e))

# ---------- summary tag ----------
with summary_box:
    preset = ui.matching_preset(ss)
    title = preset or "Your piece"
    mould_txt = ("Two halves" if two_sided else "Mould + lid") + (", pair" if pair else "")
    items = []
    if b and not stale:
        chk = b["check"]
        fm = chk.get("form_mm") or []
        items.append(("Finished size", "\u202f\u00d7\u202f".join(f"{v:.1f}" for v in fm) + " mm" if fm else f"{size:g} mm"))
        if cb:
            items.append(("Clay per piece", f"{cb['grams']:.2f} g, {cb['n']} balls"))
        else:
            items.append(("Clay per piece", f"{chk.get('clay_cm3', 0):.2f} cm³"))
        resin_set = (b["mould"].volume + b["lid"].volume) / 1000.0
        items.append(("Resin, mould set", f"{resin_set:.1f} ml"))
        items.append(("Checks", "All passed" if not n_warn else f"{n_warn} to look at"))
        if cost and cost["priced"]:
            items.append(("Material per piece", f"{cost['piece']:.2f}"))
    else:
        items += [("Size", f"{size:g} mm"), ("Strand", f"{sw:g}\u202f\u00d7\u202f{sh:g} mm"),
                  ("Mould", mould_txt), ("Texture", tex_name)]
    if not b:
        status, kind = "Not built yet. Next: open <b>5 Build</b> and press Build.", "todo"
    elif stale:
        status, kind = "Settings changed since the last build. Press Build in <b>5 Build</b> to update.", "attn"
    elif b.get("draft"):
        status, kind = "Draft build. Press Build for print quality before printing.", "attn"
    elif n_warn:
        status, kind = (f"Built, with {n_warn} thing{'s' if n_warn > 1 else ''} to look at in <b>5 Build</b>. "
                        "Files are in <b>6 Clay &amp; export</b>."), "attn"
    else:
        status, kind = "Ready to print. Files are in <b>6 Clay &amp; export</b>.", "ready"
    md(ui.tag_html(title, items, status, kind))
