# Mould Maker page (source)

The page inside the Mould Maker app. `MainActivity` shows it, and it calls `window.MouldApp` to save and share files. The website is built from it too (`website/build.py`). It started in another app (maerie-app 0.1.154, commit 5efaec5).

A design becomes a height pattern, then an **insert** (face plate). The **bottom half** twists onto the v5b handle with 2 lugs and has 2 guide holes in its sides. The post is the v5b one.

v6 (Dec 19 2026) replaced the v5b outlines, the bail and pin, and the hole sizes. Earrings came back with their own v6 bottom halves (type `ear6`), and pattern rollers were added. Charms, magnets, ornaments, buttons and texture plates are only in git history. Saved designs of those old types open as v6 pendants; their stock and sales keep their type label.

## Files

| Part | Files |
|---|---|
| Screens and styles | `index.src.html`, `ui.js` (design screen), `flow.js` (shared) |
| Press geometry | `v5b.js`, `earshapes.js` (earring outlines) |
| Equations and 3D view | `core.js`, `random.js`, `gl.js` |
| Mix and shape | `mix.js`, `moves.js` |
| Evolve | `evolve.js`, `evoart.js`, `evoview.js`, `evomap.js`, `explore.js` |
| Draw | `pen-core.js`, `pen.js` |
| Photo | `trace.js`, `portrait-core.js`, `portrait.js` |
| Maps | `map-core.js`, `maps.js` |
| Rollers | `roller-core.js`, `roller.js` |
| Bench | `bench.js`, `make.js`, `plate.js`, `bake.js`, `cards.js` |
| Moulds, stock and sales | `lib.js` (saved data, backups), `pieces.js`, `photos.js`, `stock.js`, `market.js`, `money.js`, `year.js` |
| Sending | `etsy.js` (drafts only), `gh.js` (GitHub folder) |

`v5b.js` (global `V5B`) runs on manifold-3d (wasm, `vendor/`, Apache-2.0) and was first ported from `equation-playground/hand_press.py`. v6 lives in it:

- `V6`: outline and cord tunnel (y 13.6, z 3.05, 2.8 mm).
- `v6Opts(top)`: `'band'` is a plain band at the top with art below, `'full'` is art over the whole face.
- `holeRod()`, `logoStamp`, `wand`, and `backBed(field, {guide:false})` (rod slots, no stamp guide).

The old rectangle mould code is still in `core.js`, unused by the page.

## Build

Makes the single-file page (fonts, wasm and outline inlined). Run from `mould-app/`:

    python3 mould-src/build.py mould-src/fonts app/src/main/assets/mould/index.html

## Checks

The build runs all of these. The full list with settings is in [the workflow](../../.github/workflows/mould-app.yml).

- `v6test.mjs`: pendant parts are one body each, the bottom half fits the old handle, nothing overlaps over the full 7.8 mm stroke, and at least 1.6 mm of clay stays round the cord hole.
- `eartest.mjs`: the same for earrings.
- `rollertest.mjs`, `slicetest.mjs`: rollers close with no seam, fit a Mars 5 and have no layer starting in mid air.
- `mixtest`, `movestest`, `depthtest`, `formtest`, `tracetest`, `portraittest`, `maptest`: one for each design tool.
- `evotest`, `evoarttest`, `evoviewtest`, `evomaptest`: Evolve.
- `test.js`: equations.

Example, from `mould-app/`: `node mould-src/v6test.mjs 0.1`. With `OUT=dir` in front it writes the STLs.
