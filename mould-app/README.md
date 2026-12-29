# Mould Maker (Android)

Standalone Android app for the v5b hand press. Type a formula, play with its sliders, see the pendant, the insert and the
bottom half in 3D, then save print-ready STL files for the Elegoo Mars 5.

What it makes:

- **Insert** (face plate): the pattern from your formula. Always saved.
- **Bottom half**: the die that twists onto the handle with the 2 lugs. Its bore follows the outline you pick
  (Disc, Oval, Drop, Heart, Hex, Flower, or Custom from any closed curve), so one handle takes many insert shapes.
  The lugs, neck, legs, pin and bail tab stay the v5b ones, so every bottom half still attaches to the same handle.
- **Post**: the same for every insert.
- **Back bed + stamp guide** (optional): a bed shaped from the design's own face, so the soft pendant lies face down
  while you smooth the back; a guide plate on two pegs centres the logo stamp (stamp width and shape are settings).
- **Edge wand** (optional, same for every shape): paddle for smoothing, blade with rounded inside corners
  (R 0.8 / 1.2 / 1.6, marked by 1-3 dots) for rounding cut edges.
- A notes file with the formula, sliders, resin volume, clay amount and the print and fit steps.

Files go to Downloads › Mould Maker, or to the share sheet.

Also in the app:

- **Formula**: Evolve opens a full screen for finding new shapes. Grow offers 8 relatives of the design, from tiny to wild
  changes; Map is a field of shapes to wander; Glide changes the shape under a finger; Tune has sliders; Blend mixes two
  designs. Every step stays on a trail, hearts keep the good ones, and + saves a shape
  to Moulds (Evolve group, named by itself) without leaving the screen. ↶ ↷ undo and redo any change to the design.
- **Moulds**: library (name, group, equation, photo, stock, price, card formula) as a list or a gallery, listing text to copy,
  print plate (several inserts in one STL), pendant card PDFs (also one card per piece in stock), backup and restore.
  A backup of everything is written by itself to Downloads › Mould Maker › Backups a few seconds after each change
  (one file per day, newest 14 kept). Those files stay if the app is removed, so Restore can bring the data back.
- **Make**: pressed pieces (good ones go into stock, rejects counted per mould), print log (part, resin used, result),
  press parts.
- **Shop**: market screen (tap pieces, Sold, Undo), totals, record a sale, money (profit by month, best sellers, running low),
  stock, sales log, sales file import (Ko-fi CSV and similar), costs and fees.

All parts fit the Mars 5 plate (bottom half is about 35 × 42 × 24 mm). Print and fit steps are in each saved notes file.

## Layout

- `mould-src/`: the page (formula parser, v5b geometry on manifold-3d wasm, 3D view, screen). See its README.
- `mould-src/roller-core.js`, `roller.js`: the Rollers section. A pattern tile that repeats a whole number of times round a
  hollow roller, two twist-on grips, two rails and a small fit test, laid out for the Mars 5. `rollertest.mjs` checks the join,
  the size, the mirror, the fits and the closed meshes; `slicetest.mjs` slices every part and looks for islands, wide ledges
  and suction cups. Both take a part as last argument, such as `1/4`.
- `mould-src/map-core.js`, `maps.js`: the Maps section. Reads vector tiles from OpenFreeMap (or OpenStreetMap when it is down),
  turns the view into streets, buildings, water and parks in the clay, and keeps the credit to OpenStreetMap with the mould.
  In the app `MapGet.kt` fetches the tiles, from the four map services only, and keeps a copy. `maptest.mjs` and `tools/maps.mjs`
  check it against a made-up town, never the real services.
- `app/`: Android shell. One WebView showing `assets/mould/index.html` and a small bridge for saving and sharing.
- `tools/smoke.mjs`: loads the page in headless Chrome, builds parts, saves files, takes screenshots.

## Build

After changing anything in `mould-src/`, rebuild the page (from this folder):

    python3 mould-src/build.py mould-src/fonts app/src/main/assets/mould/index.html

GitHub Actions (`.github/workflows/mould-app.yml`) checks the page is up to date, runs the geometry test and the page
smoke test, builds the APK and attaches it to the run as `mould-maker-apk`.

Builds are signed with the fixed Mould Maker key (repo secrets). Each push to main publishes release mould-maker-v0.1.N,
and the app offers it as an update when it opens.
