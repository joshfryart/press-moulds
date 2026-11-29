# Flowing-strands earring: open-face press mould

Files: `earring_mould_pair.stl` + `earring_lid.stl` (print both), `render_*.png`, `preview.png`, `earring.py` + `strands.py` (source), `info.json` (stats).
Rebuild: `pip install numpy scipy shapely trimesh fast-simplification` then `python3 earring.py [key=value ...]`, e.g. `python3 earring.py height_mm=35 r_mid=0.8`.

## Design
- 7 strokes traced from the sketch as centrelines, spline smoothed. The bottom-left return stroke is joined to its strand, so that tip is one sharp point.
- Each strand is a **domed ridge with a flat back**. 1.4 mm wide mid-length, tapering to 0.76 mm at free ends. Thickness 1.5 mm, 0.9 mm at ends.
- **Over/under weave** at all 17 crossings: the over strand rises 0.55 mm, the under strand dips 0.45 mm. Max thickness 2.05 mm.
- Strands overlap where they cross, so the whole earring is one connected piece (checked).
- **Hanging loop** on the top of the longest strand: 4.4 mm OD, 1.8 mm hole. The hole is a post in the mould, so no drilling.
- Side walls have at least 10° draft. Profile is round on top, so no undercuts.
- **Pair**: left + mirrored right, side by side in one block.
- Mould: one-sided cavity + flat **press lid**. The lid face forms the flat back of the earring.

## Excess-clay shunt
- **Cut-off land**, 0.8 mm flat, hugs the outer strand edges. The lid bottoms out on it, so flash there is a thin film that tears off.
- **Flash gutter** 1.6 x 0.8 mm runs around each earring outline, outside the land.
- **4 vents** per earring (1.2 x 0.8 mm) run from the gutter to the block edges, so surplus beyond the gutter squeezes out the sides.
- **Relief pockets**, 0.8 mm deep, sit inside the larger enclosed openwork gaps, with a 0.6 mm land around each. Narrow gaps have no pocket and get a thin film only.
- Relief capacity is about 0.21 cm³ per earring. The planned surplus is about 0.1 cm³.
- **Lid**: 3 mm plate with 3 pins (one 4 mm key, two 3 mm) and 0.15 mm clearance. It fits only one way. The mould has matching sockets; the 4th corner is empty.

## Clay per earring
Cavity 0.335 cm³. Use about 1.3x = 0.43 cm³ ≈ **0.75 g** (polymer clay ~1.7 g/cm³).
- **Best: 3 balls of 6.5 mm** (~0.25 g each). Put one at the loop/top, one mid, one at the bottom tips.
- Or: 1 ball of 9.4 mm rolled into a 3 mm snake about 60 mm long, laid along the strands.
- One single ball is not advised: clay would have to flow 40 mm through 1.4 mm channels.

| | |
|---|---|
| Earring | 20.7 x 46.2 mm (40 mm strands + loop) |
| Block | 60.3 x 59.2 x 5.05 mm, 3 mm floor under deepest point |
| Lid | 60.3 x 59.2 x 3 mm + 3 mm pins |
| Resin | mould ~17 ml, lid ~11 ml |
| Clay per earring | ~0.33 cm³ |

## Print (Mars 5, ABS-like + ~20-30% tough)
- Mould: back flat on plate, cavity up. Lid: flat on plate, pins up. No supports, no hollowing. Both fit on one plate side by side (143 x 89.6 mm).
- 0.03 mm layers keep the domes smooth. Wash, dry, full post-cure (under-cured resin grabs clay).

## Pressing (polymer clay)
1. Dust cavity and lid face with cornstarch, tap out excess.
2. Place 3 balls per earring (see above). Thumb them into the strands first.
3. Fit the lid (big pin to big socket). Press hard and evenly, in a vise or under a board. Surplus goes into the pockets, the gutter and out the vents.
4. Lift the lid by an edge. Peel the gutter flash away from the outline; it takes the land film with it. Check the loop hole is open.
5. Freeze 10-15 min. Lift the earring out with a pad of scrap clay pressed on the back.
5. Lay flat on paper or tile and bake per maker. Sand the back flat; add jump ring + hook.

## Guesses (tell me to change)
| Setting | Default | Note |
|---|---|---|
| `height_mm` | 40 | sketch top to bottom tip |
| `r_mid` | 0.70 | half-width. 0.8-0.9 = sturdier |
| `h_base` | 1.5 | strand thickness |
| weave | 0.55 up / 0.45 down | 0 = flat, no weave |
| loop | on top of strand S3 | can move, or remove and drill |
| type | open-face, flat back | two-part = round both sides, harder to fill |
| free ends | as drawn | thin baked clay ends can snap; strong clay (Premo/Fimo Professional/Cernit) helps |
