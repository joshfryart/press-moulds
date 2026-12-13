# Equation playground

Type an equation. Tune sliders. Export SVG and STL.

## Install

    pip install -r requirements.txt

## Run

    streamlit run app.py

## What to type

| Kind | Example | Sliders |
|---|---|---|
| explicit | `y = a sin(b x)` | a, b |
| implicit | `x^2 + y^2 = r^2` | r |
| parametric | `x = a cos(t), y = b sin(k t)` | a, b, k |
| polar | `r = a + b cos(k theta)` | a, b, k |
| surface | `z = a sin(x) cos(y)` | a |

## How sliders are chosen

`x y z t theta r` are axes when the kind uses them.
Every other symbol is a slider. `pi`, `e`, `E` are constants.
In `x^2 + y^2 = r^2`, `r` is a slider.
Sliders start at 1.0, range -5 to 5, step 0.01.

## The steps

The page is a guided flow in six tabs, with the live preview and a summary tag pinned beside them
(on a phone the preview comes first, then the steps):

1 **Design** (example, equation, sliders) - 2 **Shape** (presets *Earring 25 mm*, *Pendant 40 mm*, *Charm 18 mm*;
size, strand, hanging loop, rotate / mirror) - 3 **Texture** - 4 **Mould** - 5 **Build** (Build / Draft build, plain-language
check with a fix for each warning, all measurements, part viewer) - 6 **Clay & export** (clay balls, cost, downloads,
press guide). The summary tag shows size, clay grams, resin ml and check status, and says what to do next.
Theme: `.streamlit/config.toml` (light and dark); UI helpers: `ui.py`.

## Animation

- **Animate changes** (1 Design > Plot range and detail, on by default): any slider or equation change morphs smoothly from the old plot to the new one. Needs the same number of curve pieces before and after, otherwise it just redraws.
- **Animate a parameter** (expander under the 2D plot): tick *Show sweep*, pick a parameter, then press Play or drag the slider to watch the shape change live across the parameter's min to max range. Needs internet (loads Plotly from a CDN).

## 3D / 2D view

The preview opens on the **3D model**: a live preview of the pressed form. Drag to rotate, scroll to zoom, double-click to reset. Switch to **2D plot** with the toggle above it (the animated equation plot and the parameter sweep live there). It uses a coarse pixel so it stays fast; Build gives print quality. After a Build, 5 Build also shows the mould, top half or lid.

## 7 Hand press (v5 / v5b)

Makes a design **face plate** for the one-push handheld cut-and-eject press (stamp-cutter v5 / v5b, disc die).
Any equation kind works: surfaces become a relief field, curves become lines of the chosen width.

- Options: Raised / Carved, relief height 0.2-0.8 mm, pattern size, rotate, mirror, line width (curves), pixel.
- Output: `face_<name>.stl`, already in print orientation (back down, design up). About 4.5 ml.
- Pendant: 28 x 32.8 mm, 7.0 thick at the rim, rim bead and flat bail like the math pendants. Sheet size is shown.
- Fit: geometry copied from `stamp-cutter/v5b/build_v5.py` (face gap 0.20, post thread M6.6 x 1.5, pin hole, back cone).
  v5b faces also fit v5 dies (same bore). `tests/test_hand_press.py` checks 0 overlap with the die over the full 7.8 stroke and with the post.
- Optional: die + post STLs (same for every design) and a set zip. Handle and plunger: use the v5 files.
- Code: `hand_press.py` (geometry), `hand_press_ui.py` (tab), `hand_press_disc.json` (die bore outline + pin). Needs `manifold3d`, `shapely`.

## Raised texture

Pick a **Pattern** in 3 Texture (dots, ridges, crosshatch, waves, rings, scales, stipple) to add a slightly raised design on the strand, which catches paint and light. Sliders: height (0.02-1 mm, 0.1-0.3 is subtle), spacing (0.3-5 mm), feature size, pattern angle, and a seed for stipple. It shows live in the 3D view and is carved into the mould. Use a wide strand (4-6 mm) so the pattern is visible; spacing under 0.3 mm will not print or press. The Check table warns if the texture walls are too steep to release.

![texture samples](../docs/texture-samples.png)

## Shape, mould and build options

- **Form type**: Full 3D (default) = bottom half + top half pressed together, piece domed both sides. Flat back = one mould + flat lid.
- **Alignment pins**: 3 pins on the top half / lid, sockets in the mould. One pin is 1 mm bigger so parts cannot go together backwards. Mould face stays flat for blade shaving.
- **Overflow**: gutter ring around the form, vent lines to the block edge, relief pockets in enclosed gaps. Bottom half only (pockets on both).
- **Loop**: auto (top, over centre of mass) or by angle. Shift in/out. Outer dia, hole dia, height.
- **Rotate / mirror** the shape before the loop is placed.
- **Draft build**: 0.1 mm pixel, fast look. **Build**: print quality.

## Export

SVG (2D kinds), form STL, mould STL, top half or lid STL. Or one zip with all plus `design.json` (equation, settings, check, clay balls).

## Check report

- **Separate pieces**: more than 1 warns.
- **Thinnest feature**: warns below 1.0 mm.
- **Thinnest resin wall**: warns below 0.6 mm.
- **Hang tilt**: warns above 5 deg.
- **Watertight**: both should be True.

## Clay

Exact cavity volume from the heightmap, plus extra % (default 15). Given as N equal balls with diameter in mm for calipers. Placement map shows where each ball goes. Editor only, never in any STL. Grams use the Clay type density (polymer clay about 1.35, earthenware about 1.7 g/cm3, approximate). A base plate (one-sided only) is added to the clay volume.

## Cost

Enter clay price paid + grams bought, resin price paid + ml bought, presses per mould. Gives clay cost per piece, mould resin cost, cost per piece and per pair. Saved in `prices.json`.

## Defaults

- Strand 1.8 x 1.2 mm (width x height). Draft 20 deg.
- Size 40 mm. Pixel 0.05 mm.
- Pair on: L + mirrored R.
- Loop od 5.0 mm, hole 1.8 mm.
- Pins 3.0 mm dia, 2.0 mm high, 0.15 mm clearance.

## Loading screen

At start and during every build: 3D surfaces morph into one another, formula shown under each. `loader.py`. Start screen stays at least 3 s (`MIN_SHOW_S`, set 0 to drop).

## Rupert drop presets

In the Example list. Sliders: `a` bulb width, `k` how fast it necks down, `c` tail thickness, `b` tail curl.

- **Solid**: `z = sqrt((5a*sqrt((y+5)/10)*sqrt((5-y)/10)*(exp(-(4k*(y+5)/10)^2)+0.07c))^2 - (x - 1.5b*((y+5)/10)^2)^2)`. Round in section with "True-scale height" on (step 2 Shape). No loop (surface kind).
- **Outline**: `x = 2.5a*sin(t)*(exp(-(2k*(1-cos(t)))^2)+0.07c) + 1.5b*((1-cos(t))/2)^2, y = -5*cos(t)`. Strand outline, with loop.

## Limits

- No inequalities. No ODEs or derivatives.
- `f(x)` means `f*x`. `f` becomes a slider.
- Complex values are not drawn.

## Pressing and releasing (polymer clay, FIMO Soft)

Also in the app under 6 Clay & export > "How to press, bake and release".

- Dust the mould with cornstarch or wet it with water. Chill clay and mould 10-15 min. Press firmly, trim flash flat.
- Pop the piece out of the resin mould **before baking** (printed resin may soften at baking temperature).
- Bake at 110 C / 230 F, never above 130 C / 265 F, 30 min per 6 mm. Use an oven thermometer, bake on a tile, tent with foil, ventilate, no food trays.
- Wash printed resin in isopropyl alcohol and post-cure fully. Print the plate tilted 30-45 deg to reduce layer lines on the cavity face.
- Use strand height 2.0 mm for polymer clay. Shrinkage compensation is not needed (earthenware shrinks about 6.4 percent, scale about 1.07).
