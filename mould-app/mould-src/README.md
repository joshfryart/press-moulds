# Mould maker page (source)

Offline mould maker for the **v6** pendant press (v5b handle and post, new bottom half), shown by `MainActivity` in the Mould Maker app (moved from the Mærie app, last there at maerie-app 0.1.154, commit 5efaec5). The page calls `window.MouldApp` to save and share files. Equation -> pendant pattern -> **insert** (face plate),
plus the **v6 bottom half** (die, twists onto the v5b handle with 2 lugs, 2 guide holes in the sides) and the post.

v6 (Dec 19 2026) replaced the v5b outlines, the bail and pin, the hole sizes and the other product types (earrings, charms, magnets, ornaments, buttons, texture plates); that code is in git history before v6. Saved designs of old types open as v6 pendants; their stock and sales keep their type label.

- `v5b.js` (global `V5B`): geometry engine on manifold-3d (wasm, `vendor/`, Apache-2.0), first ported from press-moulds `equation-playground/hand_press.py`. v6 lives in it: `V6` (outline, cord tunnel at y 13.6, z 3.05, 2.8 mm), `v6Opts(top)` ('band' = plain band at the top, art below; 'full' = art over the whole face, no band), `holeRod()`, `backBed(field, {guide:false})` (rod slots, no stamp guide), `logoStamp`, `wand`.
- `core.js`: equation parser + sampling (old rectangle mould code still there, unused by the page). `gl.js`: 3D view. `ui.js` + `index.src.html`: screen.

Rebuild the single-file asset (inlines fonts, wasm, disc outline):

    python3 mould-src/build.py mould-src/fonts app/src/main/assets/mould/index.html   # run from mould-app/

Checks: `node mould-src/v6test.mjs 0.1` (CI): the v6 die is one body, its handle end matches the v5b Disc die exactly (fits the old handle), no overlap with the post or the hole rod; inserts for band and full art, carved and raised, are one body each with no overlap over the full 7.8 mm stroke and at least 1.6 mm of clay round the cord hole; back bed, hole rod, logo stamps and wand are one body each. `OUT=dir` writes the STLs.
