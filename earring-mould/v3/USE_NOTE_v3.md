# Flowing-strands earring mould, v3

v1 in parent folder, v2 in `../v2/`, both untouched. Rebuild: `pip install numpy scipy shapely trimesh fast-simplification`, then `python3 earring_v3.py [key=value ...]`.

Files: `earring_v3_mould_pair.stl` (print), `earring_v3_lid.stl` (optional plain plate), `preview_v3.png`, `earring_v3.py` + `strands.py`, `info.json`.

## Changes from v2
| | v2 | v3 |
|---|---|---|
| Loop post | hollow, 0.4 mm wall (error) | solid, 1.8 mm |
| Hang tilt | 8.7° | 0.0° (loop sits over centre of mass, found by script) |
| Loop attachment | 2 strand tips in loop wall | strand S3 runs along loop wall + short stem down to S6 tip. 2 load paths, each 1.8 x 1.2 mm |
| Weave relief at crossings | ±0.05 to ±0.30 mm | ±0.25 to ±0.30 at 15 crossings, ±0.17 at 2 (`weave_sig` 1.3 to 0.6) |
| Wall between cavity and pocket | 0.4 mm | 0.6 mm |
| Pockets | 10, some 0.33 mm wide | 5, none under 0.6 mm wide |
| Block bottom edge | square | 0.5 mm chamfer for scraper |

Unchanged from v2: strand 1.8 x 1.2 mm, max 1.5 mm, draft 20°, tips 1.0 x 1.1, gaps under 1.0 mm fused to 0.8 mm web, plain 5 mm lid.

**Look change:** loop moved 3.4 mm right. New short stem from loop down to top of strand S6 (small kink under loop).

**Trade-off:** 5 small gaps (1.0 to 3.0 mm² each, 8.6 mm² total) now have no pocket. Film there if lid-pressed. None if shaved.

## Numbers
- Earring 19.0 x 44.3 mm. Cavity 0.365 cm³. Block 60.3 x 58.7 x 4.5 mm, floor 3.0 mm, 14.7 ml.
- Clay per earring: 0.47 cm³ ≈ 0.8 g = **3 balls of 6.7 mm** (loop/top, middle, bottom tips).

## Checks run on v3 STL
Watertight, one body, no degenerate faces. STL within 0.02 mm of source over 99.9% of surface. No undercuts in cavity (max wall slope 76°). Earring one connected piece. Weave alternates on all 6 strands. Top-level resin thinner than 0.42 mm: 0.9 mm² (pocket corners only).

## Print (Mars 5)
Mould back (chamfered side) flat on plate, cavity up, 0.03 mm layers, no supports. Wash channels well, full post-cure. Lid optional: moulding face is the side away from the plate. Glass or acrylic tile is flatter and shows fill.

## Press
1. Dust cavity with cornstarch, tap out.
2. Thumb the 3 balls into the strands.
3. **Shave** flush across mould face with a tissue blade (no film). Or press with tile/lid; surplus goes to pockets, gutter, vents; peel flash.
4. Poke loop hole clear. Freeze 10-15 min.
5. Lift out with a pad of scrap clay on the back. Bake flat on tile. Sand back.

If strands distort on release: leave 0.3 mm film on the back (shim under lid), lift as one sheet, bake, sand back until windows open.

## Not tested
No physical press yet. Strength of ReArt clay in 1.0-1.8 mm sections unknown: bake a 1.4 mm snake and bend it first.
