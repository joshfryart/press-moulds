# Kelvin wake earring (concept B)

Crest curves: x = a·cosθ(1+sin²θ), y = a·cos²θ·sinθ. Cusps sit on the Kelvin wedge, 19.47° (checked from geometry: 19.47°).
Rebuild: `pip install numpy scipy matplotlib trimesh fast-simplification scikit-image`, then `python3 kelvin_earring.py [key=value ...]` (~25 s).

## Files
- `kelvin_mould_pair.stl`: **print this.** Open-face mould, left + right cavities (design is symmetric, so both are the same). 63.2 x 46.5 x 4.5 mm, 12.2 ml resin.
- `kelvin_earring.stl`: the earring itself as a solid (positive). Use it to check the shape, print a test piece, or make other moulds (e.g. silicone). Not needed for pressing.
- `kelvin_lid.stl`: optional flat plate. A glass tile or acrylic sheet works too.
- `preview.png`, `info.json`, `kelvin_earring.py`.

## Shape
- Earring 20.9 x 32.2 mm incl. loop. Plate 0.8 mm, crest ribs 1.0 mm wide and 0.6 mm proud (top 1.4), rim 1.8 x 1.3 mm, loop 5.0/1.8 mm x 1.5. Max 1.5 mm. Flat back.
- 4 crests inside + outer crest as the rim. Curled ends (divergent waves) kept to t = ±1.15. Crests cut within 5 mm of the tip.
- Slots under 0.9 mm between ribs and rim are filled up to rib level, and plate patches under 3 mm² are filled. This avoids thin resin slivers in the mould.
- Clay 0.32 cm³ each ≈ 3 balls of 6 mm.

## Checks run
- Mould and earring STLs are watertight, one body each. Earring is one piece with no holes except the loop.
- Hang tilt 0.0° (symmetric, loop over the centre line).
- No undercuts (all walls under 90°). Draft 20° on ribs and rim. Steep spots (72° to 84°): 0.75 mm² near the tip where filled pits meet ribs.
- Ribs: only 0.03 mm² narrower than 0.8 mm. Plate between ribs: 0.62 mm² narrower than 0.3 mm (fine resin ridge in the mould, at rib ends).

## Edge cases
- Tip area near the loop is busy (crests converge). Expect the least crisp detail there.
- Plate is 0.8 mm: it can flex during release. Let the clay rest, or chill the mould 5 min, then lift from the bottom edge.

## Print / press
Same as the earlier earring moulds: print cavity face up, no supports on the face. Press clay in, scrape flush with a blade held flat, pop out, bake on a tile.
