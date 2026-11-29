# Spiral earring v2: whirlpool

v1 untouched in parent folder. Rebuild: `python3 spiral_v2.py [key=value ...]` (same pip deps as v1).
Files: `spiral_v2_mould_pair.stl` (print), `spiral_v2_lid.stl` (optional plate), `preview_v2.png`, `spiral_v2.py`, `info.json`.

## Change from v1
- Spiral now round (Archimedean), centred in frame. Inner turns are true circles; outer turns ease into the oval (`blend=2`).
- **4.25 turns** (v1: 2.5). This is the max at 40 mm frame height: radial step 2.45 mm/turn = 1.8 mm strand + 0.6 mm resin wall. 4.5 turns crowds the frame (gap 1.1 mm at joint side), 5 turns hits it.
- Innermost curl radius 1.3 mm. Spiral 204 mm long (v1: 127).
- Same single joint at top right (meets frame at 20°, min bend radius 14.3 mm). Rest of spiral hangs free.

Kept from v1: frame, 1.8 x 1.2 mm strands, 1.1 mm centre tip, loop, draft 20°, gutter, vents, pocket, chamfer, block size.

## Numbers
- Earring 31.7 x 45.3 mm. Block 84.9 x 59.7 x 4.5 mm, 21.0 ml resin.
- Cavity 0.506 cm³. Clay per earring: 0.66 cm³ ≈ **5 balls of 6.4 mm**, or **one 1.8 mm snake ~330 mm** (frame 113 + spiral 204 mm).
- More turns (not built, estimates): 1.4 mm strands (`r_mid=0.7 pitch=2.0`) ≈ 5.2 turns; frame 50 mm (`oval_h=50`) ≈ 5.3 turns.

## Checks run on STL
Watertight, one body. Earring one piece. No undercuts (max wall slope 71°). Narrowest resin wall between turns 0.62 mm (all turns). Spiral to frame 1.51 mm. Resin under 0.5 mm wide: 0.41 mm² per earring (joint wedge). Hang tilt 0.4°.

## Edge cases
- Resin walls between turns are 0.6 mm wide x up to 1.2 mm tall. Prints fine on Mars 5 but **no metal tools in the spiral**; use a wooden toothpick. Shave with blade flat on the face only.
- Spiral is longer and heavier than v1 on the same one joint: more bounce, more strain. Lift out from the centre tip outward on a scrap-clay pad.
- Free centre tip 1.1 mm, tight 1.3 mm curl: likeliest snap point.

## Print / Press
Same as v1 USE_NOTE. Snake method is easiest: start at the centre tip, coil outward along the channel, finish round the frame, then shave flush.
