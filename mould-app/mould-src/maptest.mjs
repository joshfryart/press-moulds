// Maps, the part that needs no screen: reading both tile layouts, the view, the tiles it needs, the search answers and the credit.  node mould-src/maptest.mjs
import fs from 'fs'; import { tile, TOWN, NOMINATIM, PHOTON } from '../tools/map-fixtures.mjs';
globalThis.window = globalThis; (0, eval)(fs.readFileSync(new URL('./map-core.js', import.meta.url), 'utf8')); const M = globalThis.MouldMapCore; let bad = 0;
const ok = (c, t) => { if (!c) { bad++; console.log('FAIL', t); } }, near = (a, b, e, t) => ok(Math.abs(a - b) <= e, `${t}: ${a} is not ${b}`);
const V = { lon: TOWN.lon, lat: TOWN.lat, across: 1700, turn: 0 };
// both layouts give the same town
const got = {}; for (const src of ['free', 'osm']) { const T = M.pressTiles(V).map(q => M.decode(tile(q[0], q[1], q[2], src), q[0], q[1], q[2], src)), n = k => T.reduce((s, t) => s + t[k].length, 0); got[src] = ['water', 'park', 'bld', 'road', 'rail', 'names', 'places'].map(n); ok(got[src].every(x => x > 0), src + ' misses a kind: ' + got[src]);
  const P = M.proj(V), pl = T.flatMap(t => t.places).find(p => p.t === TOWN.name), q = P(pl.at); near(q[0], 0, 0.05, src + ' town middle x'); near(q[1], M.CY, 0.05, src + ' town middle y'); ok(T.some(t => t.road.some(r => r.br && r.k === 3)), src + ' bridge');
  if (src === 'free') { const B = T.flatMap(t => t.bld); ok(B.some(b => b.known && b.h > 11) && B.some(b => !b.known && b.h === 8), 'known and guessed heights'); } }
ok(String(got.free) === String(got.osm), `the two layouts differ: ${got.free} / ${got.osm}`);
// moving there and back, turned, and across the edge of the map
const A = Object.assign({}, V, { turn: 35 }), B = M.shift(M.shift(A, 5, -3), -5, 3); near(B.lon, V.lon, 1e-5, 'there and back'); near(B.lat, V.lat, 1e-5, 'there and back');
{ const q = M.proj(A)([M.wx(M.shift(A, 4, 2).lon), M.wy(M.shift(A, 4, 2).lat)]); near(q[0], 4, 1e-6, 'moved x'); near(q[1], 2 + M.CY, 1e-6, 'moved y'); }
near(M.lonOf(M.wx(-66.06)), -66.06, 1e-9, 'lon'); near(M.latOf(M.wy(45.27)), 45.27, 1e-9, 'lat');
for (const lon of [179.9999, -179.9999]) for (const [z, x, y] of M.pressTiles({ lon, lat: 10, across: 3000, turn: 20 })) ok(x >= 0 && x < 2 ** z && y >= 0 && y < 2 ** z, 'tile off the map');
for (const across of [M.MINACROSS, 1700, 9000, M.MAXACROSS]) for (const lat of [0, 45, 70]) { const t = M.pressTiles({ lon: 5, lat, across, turn: 45 }); ok(t.length >= 1 && t.length <= 20, `${t.length} tiles for ${across} m at ${lat}`); }
// broken bytes stop with an error, an empty tile is empty
let threw = 0; const cut = tile(14, ...M.pressTiles(V)[0].slice(1, 3), 'free'); try { M.decode(cut.slice(0, cut.length >> 1), 14, 0, 0, 'free'); } catch (e) { threw = 1; } ok(threw, 'half a tile was taken'); ok(M.decode(new Uint8Array(0), 14, 0, 0, 'free').road.length === 0, 'empty tile');
// search answers
for (const [t, s] of [[NOMINATIM, 'nominatim'], [PHOTON, 'photon']]) { const r = M.places(t, s)[0]; ok(r.name === TOWN.name && r.lon === TOWN.lon && r.lat === TOWN.lat, s); near(r.box[0], -30.08, 1e-9, s + ' box'); near(r.box[1], 44.95, 1e-9, s + ' box'); near(M.viewOf(r).across, 1700, 1, s + ' view'); }
ok(M.viewOf(M.places(NOMINATIM, 'nominatim')[1]).across < 800, 'a park opens close'); ok(M.places('[{"name":"x","lat":"abc","lon":"1"}]', 'nominatim').length === 0, 'a place with no spot');
// the credit is found on the drawing and inside a mix
const m = { by: 'free', name: 'a' }; ok(M.mapOf({ art: { map: m } }) === m && M.mapOf({ art: {}, fx: { mix: { a: { art: {} }, b: { art: { map: m } } } } }) === m && !M.mapOf({ art: {} }) && !M.mapOf(null), 'mapOf');
ok(/OpenMapTiles.*OpenStreetMap/.test(M.credit(m)[0]) && /openstreetmap\.org\/copyright/.test(M.credit(m)[1]) && !/OpenMapTiles/.test(M.credit({ by: 'osm' })[0]) && !M.credit(null).length, 'credit');
console.log(bad ? bad + ' failed' : 'maps: ok, ' + got.free); process.exit(bad ? 1 : 0);
