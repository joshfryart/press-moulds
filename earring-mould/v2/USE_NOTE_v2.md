# Flowing-strands earring mould, v2

Originals untouched in the parent folder. Rebuild: `pip install numpy scipy shapely trimesh fast-simplification`, then `python3 earring_v2.py [key=value ...]`.

Files: `earring_v2_mould_pair.stl` (print), `earring_v2_lid.stl` (optional plain plate), `preview_v2.png`, `earring_v2.py` + `strands.py`, `info.json`.

## Changes from v1
| | v1 | v2 |
|---|---|---|
| Strand width x thickness | 1.4 x 1.5 mm | 1.8 x 1.2 mm |
| Max thickness | 2.05 mm (crossings) | 1.5 mm (loop); 1.5 at crossings |
| Weave up / down | 0.55 / 0.45 | 0.30 / 0.30 |
| Side-wall draft | 10°, 24% of cavity steeper than 75° | 20°, 0% steeper than 75° |
| Free tips | 0.76 x 0.90 mm | 1.0 x 1.1 mm |
| Loop | 4.4 OD, wall 1.3, on one 0.76 x 0.90 tip | 5.0 OD, wall 1.6, 1.5 thick, hole 1.8. Two strand tips (S3, S2) embedded at full 1.8 x 1.2, no taper |
| Narrow gaps | film only | gaps under 1.0 mm fused into 0.8 mm thick web (`close_r`, `web_h`) |
| Enclosed gaps / with relief pocket | 13 / 4 | 11 / 10 |
| Lid | 3 mm, 3 pins | plain 5 mm plate, no pins, no sockets |
| Block | 60.3 x 59.2 x 5.05 | 60.3 x 58.3 x 4.5, 3 mm floor |
| Cavity per earring | 0.335 cm³ | 0.362 cm³ |

**Look change:** fused web is about 53 mm² per earring (14% of face), mostly along the left edge and at acute crossings. Strands stand 0.4 mm above web. `close_r=0` turns fusing off; `close_r=0.3` fuses only gaps under 0.6 mm.

## Clay per earring
0.362 cm³ x 1.3 = 0.47 cm³ ≈ 0.8 g. **3 balls of 6.7 mm**: loop/top, middle, bottom tips.

## Print (Mars 5)
Mould back flat on plate, cavity up, 0.03 mm layers, no supports. About 15 ml. Wash channels well, full post-cure. Lid optional (18 ml): a glass or acrylic tile is flatter and shows the fill.

## Press
1. Dust cavity with cornstarch, tap out.
2. Thumb the 3 balls into the strands.
3. Either **shave**: slice flush across the mould face with a tissue blade (no film). Or **lid**: press tile/lid hard; surplus goes to pockets, gutter, vents; peel flash.
4. Check loop hole is open. Freeze 10-15 min.
5. Lift out with a pad of scrap clay on the back. Bake flat on tile. Sand back.

If strands distort on release: leave a 0.3 mm film on the back (shim under lid), lift as one sheet, bake, then sand the back until windows open.

## Not tested
No physical press yet. Clay strength of ReArt in 1.0-1.8 mm sections unknown: bake a 1.4 mm snake and bend it first.
