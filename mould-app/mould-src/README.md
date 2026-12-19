# Mould maker page (source)

Offline mould maker for the v5b hand press, shown by `MainActivity` in the Mould Maker app (moved from the Mærie app, last there at maerie-app 0.1.154, commit 5efaec5). The page calls `window.MouldApp` to save and share files. Equation -> pendant pattern -> **insert** (face plate),
plus the **bottom half** (die, twists onto the handle with 2 lugs) and the post.

- `v5b.js`: port of press-moulds `equation-playground/hand_press.py` (geometry from stamp-cutter/v5b/build_v5.py) on manifold-3d (wasm, `vendor/`, Apache-2.0).
  Outlines: Disc (stock v5b bore, `hand_press_disc.json`), Oval, Drop, Heart, Hex, Flower, or Custom (any closed curve, or the pattern curve: `fitOutline` centres, scales to r 14.05, joins a neck to the bail). Every outline keeps the v5b bail, pin, legs, neck and lugs.
  Cord hole: `setHole(mm)` (2.5 to 6, build opt `hole_mm`). Over 2.5 mm the pin, the insert's pin hole and the bail ring grow by the same amount and move up, so the hole bottom and the 2 mm clay wall stay as v5b; a 45 deg cone round the bail (`env`) gives the bigger bail the same headroom, under ZN where the handle starts. Bottom halves are cached per shape and hole. The page keeps one hole per product type (pendant 5.5 mm by default, for 2 mm cord with a lark's head). Test: `HOLE=5.5 node mould-src/v5btest.mjs Disc,Heart 0.1`.
- `core.js`: equation parser + sampling (old rectangle mould code still there, unused by the page). `gl.js`: 3D view. `ui.js` + `index.src.html`: screen.

Rebuild the single-file asset (inlines fonts, wasm, disc outline):

    python3 mould-src/build.py mould-src/fonts app/src/main/assets/mould/index.html   # run from mould-app/

Checks: `node mould-src/v5btest.mjs Disc,Oval,Drop,Heart,Hex,Flower 0.06` builds die, post and two faces per outline:
Disc matches hand_press.py (die 8.17 ml, post 2.55 ml, faces 4.48 / 4.59 ml), every face is one closed body with no overlap
with the die over the full 7.8 mm stroke or with the post.
Custom check: `CUSTOM='r = 1 + 0.35 cos(5 theta);x^4 + y^4 = 1' node mould-src/v5btest.mjs Disc 0.3`.
