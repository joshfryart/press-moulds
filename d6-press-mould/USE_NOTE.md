# d6 press mould: use note

Files: `d6_press_mould.scad` (source), `d6_{10,12,16}mm_{top,bottom}.stl`.
Other size: open the .scad, set `die = <mm>`, set `PART = "top"` then `"bottom"`, F6, export STL.

## Design
- **Corner-up cavity.** The die's long diagonal points along the pull direction, so every face has ~35° draft. Top half = faces 1-2-3, bottom = 4-5-6.
- **Zigzag parting line** runs along the die's 6 middle edges. The halves interlock along it.
- **3 pins, one bigger.** The halves fit together only one way, so the pip layout stays correct.
- **Cone pips**, 30° wall: no undercut, so clay pulls out clean.
- **Flash gutter** around the cavity after a 0.8 mm cut-off land, plus 3 vent slots to the rim for extra clay.
- **1.5 mm relief hole** at the deepest corner of each half lets trapped air and clay escape. It leaves a small nub to trim.
- **2 pry notches** on the seam.
- Edges rounded 0.6 mm.

## Print (Mars, ABS-like + ~20-30% tough)
- Print each half **flat back on the plate**, no supports, no hollowing. The STLs are already oriented.
- Run an exposure test for the blend first. Pins use 0.15 mm clearance; if the fit is tight, raise `clear` to 0.2.
- Wash, dry fully, and post-cure fully. Under-cured resin sticks to clay.
- Check that the relief holes are clear, and blow them out after washing.

## Pressing (polymer clay)
1. Dust both cavities with cornstarch (or mist with water) and tap out the excess.
2. Condition the clay. Roll a ball about 1.3x the die volume (10 mm: ~1.3 cm³, about a 13.5 mm ball).
3. Press a little clay into each half's corner first, then put the ball in the bottom half.
4. Close, matching the big pin to its big socket. Press hard and evenly, with a twist-free squeeze or a vise. Extra clay goes into the gutter and vents.
5. Open with a flat tool in the pry notch. Chilling the closed mould for 10 minutes in the freezer helps release.
6. Trim the seam flash and corner nubs with a blade. Bake per the clay maker. Paint the pips, then wipe off the excess.

## Guesses (tell me to change)
| Setting | Default | Why |
|---|---|---|
| `wall` | 3 mm | stiffness vs resin use |
| `edge_r` | 0.6 mm | dice look, easier release |
| `pip_r` | 8.5% of die | 0.85 mm at 10 mm |
| pip style | cone, 30° | no undercut. Spherical pips look nicer but catch |
| `shrink` | 0% | polymer clay barely shrinks. Set this for metal or air-dry clay |
| `clear` | 0.15 mm | typical resin fit |

## 4-up mould (2x2): `d6_press_mould_4up.scad`, `d6_{10,12,16}mm_4up_{top,bottom}.stl`
- Same cavity, pips, draft and corner relief holes as the single mould.
- The zigzag parting is local to each cavity. A 60° ramp (`ramp_ang`) brings it down to a **flat plane** between cavities.
- A flat flash gutter rings each cavity, with 2 vents per cavity out to the block edge.
- **3 corner pins, 4th corner empty**, so the halves fit one way only. 2 pry notches sit on opposite edges.

| Die | Block | Resin per half |
|---|---|---|
| 10 mm | 55 x 55 mm | ~34 ml |
| 12 mm | 63 x 63 mm | ~50 ml |
| 16 mm | 76.5 x 76.5 mm | ~91 ml |

Plate fit, Elegoo Mars 5 (143 x 89.6 mm plate): all sizes fit. The 16 mm STL was rendered with `edge_m=1.5`, `cav_gap=1.0` to get it to 76.5 mm, so it also fits a Mars 5 Ultra (77.8 mm deep, tight). Print one half per plate for 16 mm. 10 and 12 mm: both halves fit side by side on one plate.

Pressing: use one ball per cavity (same size as for the single mould). Put the clay in all 4 cavities, close, then press evenly over the whole block. A vise or a flat board works better than hand pressure.
