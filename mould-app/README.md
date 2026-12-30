# Mould Maker

Android app that designs press moulds for clay pendants, earrings and pattern rollers, and saves the 3D print files. It also keeps track of moulds, prints, pressed pieces, stock and sales. It works without internet. Only updates, Maps, the portrait download, Etsy and GitHub need it.

**Get it:** `mould-maker.apk` from the [latest release](https://github.com/joshfryart/press-moulds/releases/latest). Needs Android 8 or newer. The app offers new versions itself.

**No Android?** The [website](https://joshfryart.github.io/press-moulds/) runs the same pages in a browser.

Pictures and the rest of the project are in the [main README](../README.md).

## The four tabs

- **Bench:** what to do next. Print plate and print log, pressing, bake timer, display cards.
- **Create:** make a new design.
- **Moulds:** every saved design, with groups and collections.
- **Sell:** tap to sell, sales, money, stock.

The gear holds the look, backups, costs, groups, collections and sending.

## Ways to design

| Way | What it does |
|---|---|
| Evolve | Grow, glide, tune or blend a design you like into new ones |
| Draw | Draw raised or cut lines on a blank with a pen or finger |
| Photo | Trace a photo into lines, or turn a face into a raised portrait |
| Maps | Find a real place and turn the map into raised clay |
| Formula | Type an equation |
| Random | Tap for a new pattern |
| From a mould | Start from a saved one |

Photos stay on the phone. The portrait tool needs one download of about 38 MB the first time.

A design can then be mixed with others, shaped (twist, wave, petals and more) and set raised or carved.

## What it prints

**Pendants (v6 press).** About 28 x 32 mm and 7 mm thick, with a side hole for 2 mm cord. The top is a plain band, or the art runs over it.

- **Insert:** the pattern, one for each design.
- **Bottom half:** twists onto the v5b handle and has two guide holes for the rod. Same one for every v6 pendant.
- **Hole rod:** makes the cord hole. A 2.5 mm steel rod or knitting needle works too.
- **Post:** the same as v5b, off by default.
- **Back bed:** holds the pendant face down while you smooth the back.
- **Logo stamp:** pressed into the back while the clay is still in the mould.
- **Edge wand:** rounds the sharp back edge. Its three notches are marked by dots: 1 is 0.8 mm, 2 is 1.2 mm, 3 is 1.6 mm.

The handle and plunger are the v5b ones. The app does not save them: get them from [`press/`](../press/README.md).

**Earrings.** 16 x 23 mm, 4 mm thick, with a 1.6 mm hook hole. Each shape has its own bottom half, used for every design in that shape. It goes on the same handle and post.

**Pattern rollers.** A 38 mm hollow roller with twist-on grips, two rails and a fit test.

**Print plate** puts up to 12 inserts in one file for one resin run.

## Files and backups

- **Print files** go to Downloads › Mould Maker, or to the share sheet. Each set comes with a notes file with the print and fit steps.
- **Automatic backup:** a few seconds after each change, to Downloads › Mould Maker › Backups. One file a day, newest 14 kept, still there if the app is removed.
- **In the backup:** moulds, drawings, cover photos, stock and sales. A piece's other photos are not.
- **Send to GitHub** (optional) puts a design's files in a repo folder. The token stays on the phone and out of backups.
- **Etsy** (optional) makes drafts only. You publish them on Etsy yourself.

## Layout

- `mould-src/`: the page, where nearly all of the app lives. See [its README](mould-src/README.md).
- `app/src/main/assets/mould/index.html`: the page built into one file. Don't edit it by hand.
- `app/src/main/java/art/joshfry/mouldmaker/`: the Android side. Saving and sharing files, updates, bake alarm, Etsy, GitHub, map fetching, portrait models.
- `tools/`: tests that use the built page in Chrome. They use made-up data and never call Etsy or a map service.

## Build and release

Rebuild the page after any change in `mould-src/`:

    cd mould-app
    python3 mould-src/build.py mould-src/fonts app/src/main/assets/mould/index.html

A push that touches `mould-app/` runs [the build](../.github/workflows/mould-app.yml): geometry tests, page test, then the APK. On `main` it also publishes release `mould-maker-v0.1.N`, and the app offers it as an update. Other branches get a draft release.

A push to `main` that touches `mould-src/` updates the website too, if its tests pass.
