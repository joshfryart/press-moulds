# Flowing-strands earring mould, v4 (no membranes)

v1 in parent folder, v2 in `../v2/`, v3 in `../v3/`, all untouched. Rebuild: `pip install numpy scipy shapely trimesh fast-simplification`, then `python3 earring_v4.py [key=value ...]`.

Files: `earring_v4_mould_pair.stl` (print), `earring_v4_lid.stl` (optional plain plate), `preview_v4.png`, `earring_v4.py` + `strands.py`, `info.json`.

## Change from v3
- **Web fill removed.** All gaps between strands are open. v3 had about 54 mm² of 0.8 mm web per earring; v4 has about 2 mm², only in slits under 0.3 mm wide where a resin fin cannot print (`close_r=0.15`; `close_r=0` removes even that).
- Open gaps: 13 plus loop hole (v3: 10 plus loop hole). Open gap area 86 mm² per earring.
- Where two strands run closer than their own width they touch and merge. That is strand on strand, not web. Narrower strands open more gap: `r_mid=0.75` (1.5 mm wide) gives 111 mm² open area, at the cost of thinner strands.

Kept from v3: solid loop post, hang tilt 0.0°, loop on 2 load paths, weave ±0.25 to ±0.30, strand 1.8 x 1.2 mm, max 1.5 mm, draft 20°, tips 1.0 x 1.1, pocket walls 0.6 mm, no pockets under 0.6 mm wide, 0.5 mm bottom chamfer, plain lid.

## Narrow gaps: print and flash
- Resin between strands is a wedge: narrow at the top face, 0.87 mm wider at the base (20° draft both sides). Narrowest tops are 0.3 to 0.5 mm (2.6 mm² per earring); 15.5 mm² is under 1.0 mm. Printable on Mars 5. Do not scrape these with metal tools.
- 4 gaps have relief pockets. 9 gaps are too narrow for one.
- **Use the shave method.** Blade flush across the face leaves no film in any gap. Lid pressing leaves a thin film in the 9 unpocketed gaps, which is hard to pick out of 0.3 to 1.0 mm slots while raw. If lid-pressed: bake, then sand the back until the film is gone.

## Numbers
- Earring 19.0 x 44.3 mm. Cavity 0.344 cm³. Block 60.3 x 58.7 x 4.5 mm, floor 3.0 mm, 14.8 ml.
- Clay per earring: 0.45 cm³ ≈ 0.76 g = **3 balls of 6.6 mm** (loop/top, middle, bottom tips).

## Checks run on v4 STL
Watertight, one body, no degenerate faces. STL within 0.02 mm of source over 99.9% of surface. No undercuts in cavity (max wall slope 72°). Earring one connected piece. Loop hole 1.8 mm, post solid. Tilt 0.0°.

## Print (Mars 5)
Mould chamfered side flat on plate, cavity up, 0.03 mm layers, no supports. Wash channels well, full post-cure. Lid optional: moulding face is the side away from the plate. Glass or acrylic tile is flatter and shows fill.

## Press
1. Dust cavity with cornstarch, tap out.
2. Thumb the 3 balls into the strands.
3. Shave flush across mould face with a tissue blade.
4. Poke loop hole clear. Freeze 10-15 min.
5. Lift out with a pad of scrap clay on the back. Bake flat on tile. Sand back.

## Not tested
No physical press yet. Strength of ReArt clay in 1.0-1.8 mm sections unknown: bake a 1.4 mm snake and bend it first.
