# Mould Maker (Android)

Standalone Android app for the v5b hand press. Type a formula, play with its sliders, see the pendant, the insert and the
bottom half in 3D, then save print-ready STL files for the Elegoo Mars 5.

What it makes:

- **Insert** (face plate): the pattern from your formula. Always saved.
- **Bottom half**: the die that twists onto the handle with the 2 lugs. Its bore follows the outline you pick
  (Disc, Oval, Drop, Heart, Hex, Flower, or Custom from any closed curve), so one handle takes many insert shapes.
  The lugs, neck, legs, pin and bail tab stay the v5b ones, so every bottom half still attaches to the same handle.
- **Post**: the same for every insert.
- A notes file with the formula, sliders, resin volume, clay amount and the print and fit steps.

Files go to Downloads › Mould Maker, or to the share sheet.

All parts fit the Mars 5 plate (bottom half is about 35 × 42 × 24 mm). Print and fit steps are in each saved notes file.

## Layout

- `mould-src/`: the page (formula parser, v5b geometry on manifold-3d wasm, 3D view, screen). See its README.
- `app/`: Android shell. One WebView showing `assets/mould/index.html` and a small bridge for saving and sharing.
- `tools/smoke.mjs`: loads the page in headless Chrome, builds parts, saves files, takes screenshots.

## Build

After changing anything in `mould-src/`, rebuild the page (from this folder):

    python3 mould-src/build.py mould-src/fonts app/src/main/assets/mould/index.html

GitHub Actions (`.github/workflows/mould-app.yml`) checks the page is up to date, runs the geometry test and the page
smoke test, builds the APK and attaches it to the run as `mould-maker-apk`.

The APK is signed with the build machine's debug key for testing, so each new build may need the old one uninstalled
first. A fixed release key can replace this.
