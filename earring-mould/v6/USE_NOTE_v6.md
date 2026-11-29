# Flowing-strands earring mould, v6

Older versions untouched: v1 in parent folder, `../v2/`, `../v3/`, `../v4/`, `../v5/`. Rebuild: `pip install numpy scipy shapely trimesh fast-simplification`, then `python3 earring_v6.py [key=value ...]`.

Files: `earring_v6_mould_pair.stl` (print), `earring_v6_lid.stl` (optional plain plate), `preview_v6.png`, `earring_v6.py` + `strands.py`, `info.json`.

## Change from v5
- **Loop joint redrawn as flowing curves.** The straight kinked stem is gone.
  - Strand S6 now sweeps up in one curve and merges tangentially into the left side of the loop (min bend radius 4.1 mm, 5.7 mm long).
  - Strand S3 now starts at its tangent point on the loop, so it flows out of the loop bottom. Its old tip nub left of the loop is trimmed.
  - Both strands thin from 1.8 to 1.4 mm where they sit in the loop wall, so the loop outline stays round (outer radius 2.50 mm).
- Just below the loop the two strands run side by side as one fork, 4.3 mm wide, then split. Strongest neck so far (v5: two separate 1.8 mm strands).
- Hang tilt re-balanced: 0.0°.

Kept from v5: bottom-left line removed, zero fill, solid loop post, weave ±0.25 to ±0.30, strand 1.8 x 1.2 mm, max 1.5 mm, draft 20°, tips 1.0 x 1.1, pocket walls 0.6 mm, 0.5 mm bottom chamfer, plain lid.

## Edge cases
- **Two long free tips at bottom-left.** S3 runs 10.6 mm past its last crossing, S6 runs 6.4 mm. Tips are 1.0 x 1.1 mm. Most likely place to snap in baked clay, and to bend on release. Lift that corner first with the scrap-clay pad.
- **Knife-edge resin at acute crossings.** Where two strands meet at a shallow angle the resin between them tapers to zero. About 1.1 mm² per earring is under 0.2 mm wide at the top face and will print rounded or not at all. Result: strands join 0.2 to 0.5 mm earlier than drawn at those crossings. Not visible as web.
- Resin between strands is a wedge, 0.87 mm wider at the base than at the top. 5.3 mm² per earring is under 0.5 mm at the top. No metal tools on these.
- 12 open gaps plus loop hole. 3 have relief pockets, 9 are too narrow. **Use the shave method**: blade flush across the face leaves no film. Lid pressing leaves film in the 9.

## Numbers
- Earring 18.7 x 43.5 mm. Cavity 0.324 cm³. Block 60.3 x 58.3 x 4.5 mm, floor 3.0 mm, 14.7 ml.
- Clay per earring: 0.42 cm³ ≈ 0.71 g = **3 balls of 6.4 mm** (loop/top, middle, bottom tips).

## Checks run on v6 STL
Watertight, one body, no degenerate faces. STL within 0.013 mm of source over 99.9% of surface. No undercuts in cavity (max wall slope 73°). Earring one connected piece. Loop hole 1.8 mm, post solid. Tilt 0.0°.

## Print (Mars 5)
Mould chamfered side flat on plate, cavity up, 0.03 mm layers, no supports. Wash channels well, full post-cure. Lid optional: moulding face is the side away from the plate.

## Press
1. Dust cavity with cornstarch, tap out.
2. Thumb the 3 balls into the strands.
3. Shave flush across mould face with a tissue blade.
4. Poke loop hole clear. Freeze 10-15 min.
5. Lift out with a pad of scrap clay on the back, bottom-left corner first. Bake flat on tile. Sand back.

## Not tested
No physical press yet. Strength of ReArt clay in 1.0-1.8 mm sections unknown: bake a 1.4 mm snake and bend it first.
