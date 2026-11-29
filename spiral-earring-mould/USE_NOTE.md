# Bouncy spiral earring mould

From sketch `sketch.jpg`: irregular oval frame, spiral inside, hangs from ear hook, spiral "falls, bouncy".
Rebuild: `pip install numpy scipy shapely trimesh fast-simplification`, then `python3 spiral_earring.py [key=value ...]`.

Files: `spiral_mould_pair.stl` (print), `spiral_lid.stl` (optional plain plate), `preview.png`, `spiral_earring.py`, `info.json`.

## Design
- Frame: oval traced from sketch, 1.8 x 1.2 mm strand.
- Spiral: 2.5 turns, 1.8 x 1.2 mm, centre tip tapers to 1.1 x 1.1 mm over 6 mm. Spiral centre sits up-right of frame centre, as drawn.
- **One joint only.** Spiral sweeps up and joins frame top-right, just beside the loop (meets frame at 20°, min bend radius 9.9 mm, no S-bend). Rest of spiral is free, so it hangs from the top and bobs. This is the "bouncy" part.
- Loop: 5.0 OD / 1.8 ID hole, solid post, on frame top over centre of mass. Hang tilt 0.2°.
- Kept from v6: mirrored L/R pair, draft 20°, overflow gutter + 4 vents per cavity, relief pocket in the open area, 0.5 mm bottom chamfer, no webbing/fill.

## Numbers
- Earring 31.7 x 45.4 mm (incl. loop). Frame 113 mm long, spiral 127 mm long.
- Size is a GUESS: `oval_h=40` (frame height, mm). Smaller: e.g. `oval_h=32`, but check `min_gap_turns_mm` stays ≥ 0.8.
- Block 84.9 x 59.7 x 4.5 mm, floor 3.0 mm, 20.9 ml resin (lid 25.3 ml).
- Cavity 0.386 cm³. Clay per earring: 0.50 cm³ ≈ **4 balls of 6.4 mm**. Easier for a spiral: roll **one 1.8 mm snake, ~260 mm long**, lay it in the channel, then press.

## Checks run on STL
Watertight, one body, 700k faces. Earring one connected piece. No undercuts (max wall slope 71°). Narrowest resin wall between spiral turns 0.90 mm; spiral to frame 2.55 mm. Resin under 0.5 mm wide: 0.32 mm² per earring (only the joint wedge). Loop hole post solid.

## Print (Mars 5)
Chamfered side flat on plate, cavity up, 0.03 mm layers, no supports. Wash channels well, full post-cure.

## Press
1. Dust cavity with cornstarch, tap out.
2. Lay snake (or thumb 4 balls) into spiral and frame.
3. Shave flush across face with tissue blade (no film in the open area).
4. Poke loop hole clear. Freeze 10-15 min.
5. Lift out with a scrap-clay pad on the back, **start at the spiral centre tip**, work outward. Never lift by the spiral alone: it hangs from one joint.
6. Bake flat on tile.

## Optional: "falls" 3D drop
For a spiral that hangs as a cone/spring, not flat: after demould, lay the frame flat on a foil ring and let the spiral centre sag ~5-10 mm through it (or prop on a small foil cone), then bake. Baked shape stays.

## Edge cases
- **Joint is the weak point.** All spiral weight + bounce goes through one 1.8 mm joint. If it cracks: `join_deg=10` (longer, stronger blend) or `r_mid=1.0` (2.0 mm strands).
- Free centre tip 1.1 mm: likeliest to snap. Handle by frame.
- Strength of baked ReArt in 1.1-1.8 mm sections untested: bake a 1.4 mm snake and bend it first.

## Not tested
No physical press yet.
