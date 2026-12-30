# press-moulds

Make press moulds for clay jewellery from maths, drawings, photos and maps. Design on your phone or in a browser, print the mould in resin, then press pendants and earrings by hand.

**[Open the website](https://joshfryart.github.io/press-moulds/)** · **[Get the Android app](https://github.com/joshfryart/press-moulds/releases/latest)** · **[Print files](prints/)**

| Create | Formula | Maps | Pattern roller |
|---|---|---|---|
| ![Create screen with ways to start a design](docs/mould-maker/create.png) | ![A pendant made from a formula, with sliders](docs/mould-maker/formula.png) | ![A town's streets and river pressed in clay](docs/mould-maker/maps.png) | ![A pattern roller on its rails](docs/mould-maker/roller.png) |

| Inside the press | Bench | Moulds | Print plate |
|---|---|---|---|
| ![Cut view of the bottom half, insert and post](docs/mould-maker/press.png) | ![Bench screen with the next jobs](docs/mould-maker/bench.png) | ![Library of saved moulds](docs/mould-maker/moulds.png) | ![Several inserts on one print plate](docs/mould-maker/print-plate.png) |

*Pictures are from the app's own tests. The moulds, stock and town in them are made up.*

## Mould Maker

The main tool here. It has four tabs.

- **Bench**: what to print, press, bake and card next.
- **Create**: start a pendant, an earring or a pattern roller.
- **Moulds**: your saved designs, in groups.
- **Sell**: sales, money and stock.

Ways to start a design:

- **Formula**: type an equation and move its sliders.
- **Evolve**: pick from small or wild changes to a shape.
- **Draw**: use a pen or finger.
- **Photo**: trace a photo, or turn a person or pet into a raised portrait.
- **Maps**: find a place and press its streets, buildings and water.
- **Random**: roll a surprise.

You see it in 3D, then save STL files. Parts are sized for the Elegoo Mars 5 resin printer.

### Get it

- **Android 8 or newer:** download `mould-maker.apk` from the [latest release](https://github.com/joshfryart/press-moulds/releases/latest) and open it. Android may ask you to allow the install. The app offers updates when it opens.
- **iPhone, computer or anything else:** use the [website](https://joshfryart.github.io/press-moulds/). Your moulds and sales stay in that browser, so save a backup often.

Most of it works offline. Maps, the first portrait (a one-time download of about 38 MB), updates, and sending to GitHub or Etsy need internet. Etsy drafts are made in the Android app only.

### The press

The v6 hand press cuts the clay, presses the design and pushes the piece out.

| Part | Print it |
|---|---|
| Insert | once per design |
| Bottom half | once for pendants, once per earring shape |
| Post | once |
| Hole rod | once, makes the cord hole in pendants |
| Handle and plunger | once |

The app saves the insert, bottom half, post and hole rod. The handle and plunger are the older v5b ones, and still fit. All the parts you print once are in [`press/`](press/), with how to put them together.

Pendants are about 28 × 32 mm and 7 mm thick, with a side to side hole for a 2 mm cord. Earrings are 16 × 23 mm and 4 mm thick. Print and pressing steps are in the notes file saved with each design.

More detail: [app](mould-app/README.md), [page code and press shapes](mould-app/mould-src/README.md), [website](website/README.md).

## Print files

[`prints/`](prints/) holds designs sent from the app. Each folder has the STL files and notes with the formula, settings and steps. Files too big for the folder are in the [prints release](https://github.com/joshfryart/press-moulds/releases/tag/prints), with a link in the design's folder.

## Brother Print

[`print-app/`](print-app/) is a small Android app that prints PDFs, such as pendant cards, at an exact page size. It is made for the Brother DCP-L2550DW. [Download it here](https://github.com/joshfryart/press-moulds/releases/tag/brother-print).

## Equation playground

[`equation-playground/`](equation-playground/) is the older computer version. Type an equation, move sliders, then export SVG and STL.

| Polar rose `r = a*cos(5 theta)` | Surface `z = a sin(x) cos(y)` |
|---|---|
| ![Polar rose in the playground](docs/rose.png) | ![Wavy surface in the playground](docs/bumps.png) |

You need Python 3.10 or newer.

```
git clone https://github.com/joshfryart/press-moulds.git
cd press-moulds/equation-playground
python -m pip install -r requirements.txt
python -m streamlit run app.py
```

Your browser opens at http://localhost:8501. On Windows, if `python` is not found, use `py`.

Equations to type and full steps are in [its README](equation-playground/README.md). There are also [20 fractal earring designs](docs/fractals/README.md) to paste in.

## Older mould sets

Ready to print STL files with the scripts that made them.

- [`d6-press-mould/`](d6-press-mould/): dice, 10, 12 and 16 mm
- [`earring-mould/`](earring-mould/): earrings, v1 to v6 (not the v6 hand press)
- [`spiral-earring-mould/`](spiral-earring-mould/): spiral earrings, v1 and v2
- [`water-math-earrings/`](water-math-earrings/): earrings from water waves

## For developers

| Folder | What it is | Built by |
|---|---|---|
| [`mould-app/`](mould-app/) | Mould Maker for Android | [`mould-app.yml`](.github/workflows/mould-app.yml) |
| [`website/`](website/) | the same page for browsers | [`website.yml`](.github/workflows/website.yml) |
| [`print-app/`](print-app/) | Brother Print | [`print-app.yml`](.github/workflows/print-app.yml) |
| [`docs/`](docs/), [`reports/`](reports/), [`research_notes/`](research_notes/) | pictures, design notes and research | |

A push to `main` that changes `mould-app/` releases a new app version. Changes to `website/` or `mould-app/mould-src/` update the website.

Map data © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, with tiles from [OpenFreeMap](https://openfreemap.org).
