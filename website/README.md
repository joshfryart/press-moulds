# Mould Maker website

The app's own page (`mould-app/mould-src`) made to work in any phone or computer browser. Nothing here touches the Android app.

- `build.py OUTDIR` builds the page and swaps the few words and calls that only work in the app.
- `web.js` saves files (several go as one zip), shares, handles the Back button. `sw.js` keeps the site working offline.
- `icons.py` draws the icons. `test.mjs` uses the site in a real browser.

`.github/workflows/website.yml` tests every change and puts the site online from `main`.
Moulds, stock and sales stay in each visitor's own browser. They leave it only when the visitor saves, shares or sends a file.
The Maps page is the one part that asks other sites: map tiles from OpenFreeMap (or OpenStreetMap), place searches from Nominatim (or Photon).
`test.mjs` answers for them with a made-up town (`mould-app/tools/map-fixtures.mjs`).
