// A made-up town for the Maps tests, written as real map tiles (Mapbox Vector Tile bytes) in both layouts the app reads.
// Nothing here comes from a map service, and the tests never call one.
const R = Math.PI / 180, EARTH = 40075016.7, S = 4096;
export const TOWN = { name: 'Testhaven', lon: -30, lat: 45 };
const vint = n => { const o = []; do { const b = n % 128; n = Math.floor(n / 128); o.push(n ? b + 128 : b); } while (n); return o; };
const str = s => [...new TextEncoder().encode(s)], field = (n, w, body) => [...vint(n * 8 + w), ...(w === 2 ? [...vint(body.length), ...body] : body)], zig = n => n < 0 ? -2 * n - 1 : 2 * n;
const value = v => typeof v === 'string' ? field(1, 2, str(v)) : typeof v === 'boolean' ? field(7, 0, [v ? 1 : 0]) : v < 0 ? field(6, 0, vint(zig(v))) : field(5, 0, vint(Math.round(v)));
// layers: { name: [{ type 1 point / 2 line / 3 shape, props, g: [ring of [x, y] in tile units] }] }
export function encode(layers) {
  const out = [];
  for (const [name, feats] of Object.entries(layers)) { if (!feats.length) continue; const keys = [], vals = [], L = [...field(15, 0, [2]), ...field(1, 2, str(name))];
    for (const f of feats) { const tags = [], geo = []; for (const [k, v] of Object.entries(f.props)) { let a = keys.indexOf(k), b = vals.indexOf(v); if (a < 0) a = keys.push(k) - 1; if (b < 0) b = vals.push(v) - 1; tags.push(...vint(a), ...vint(b)); }
      let x = 0, y = 0; const to = q => { const a = Math.round(q[0]), b = Math.round(q[1]); geo.push(...vint(zig(a - x)), ...vint(zig(b - y))); x = a; y = b; };
      for (const r of f.g) { geo.push(...vint(1 | 1 << 3)); to(r[0]); if (r.length > 1) { geo.push(...vint(2 | (r.length - 1) << 3)); r.slice(1).forEach(to); } if (f.type === 3) geo.push(...vint(7 | 1 << 3)); }
      for (const b of field(2, 2, [...field(2, 2, tags), ...field(3, 0, [f.type]), ...field(4, 2, geo)])) L.push(b); }
    for (const k of keys) L.push(...field(3, 2, str(k))); for (const v of vals) L.push(...field(4, 2, value(v))); L.push(...field(5, 0, vint(S))); for (const b of field(3, 2, L)) out.push(b); }
  return Uint8Array.from(out);
}
// the town, in metres from its middle (x east, y north): a grid of streets, an avenue, a river with a bridge, a park, houses and a few towers
const town = []; const add = (what, type, min, g, o = {}) => town.push(Object.assign({ what, type, min, g }, o)), box = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]];
for (let i = -7; i <= 7; i++) { if (i) add('road', 2, 12, [[[i * 130, -420], [i * 130, 900]]], { cls: 'minor', name: `${Math.abs(i)}${i < 0 ? ' West' : ' East'} Street` }); }
for (let j = -3; j <= 6; j++) if (j) add('road', 2, 12, [[[-910, j * 130], [910, j * 130]]], { cls: j === 3 ? 'secondary' : 'minor', name: j === 3 ? 'Mill Road' : `Row ${j + 4}` });
add('road', 2, 5, [[[-40000, 0], [-910, 0], [910, 0], [40000, 0]]], { cls: 'primary', name: 'Long Avenue' }); add('road', 2, 8, [[[0, -9000], [0, -760]], [[0, -420], [0, 9000]]], { cls: 'primary', name: 'Bridge Street' }); add('road', 2, 8, [[[0, -760], [0, -420]]], { cls: 'primary', name: 'Bridge Street', bridge: true });
add('water', 3, 4, [[[-9000, -460], [9000, -460], [9000, -720], [-9000, -720], [-9000, -460]]]); add('park', 3, 11, [box(150, 150, 220, 220)]);
for (let i = -7; i < 7; i++) for (let j = -3; j < 6; j++) { if (i >= 1 && i <= 2 && j >= 1 && j <= 2) continue; for (let k = 0; k < 4; k++) add('house', 3, 13, [box(i * 130 + 16 + (k % 2) * 52, j * 130 + 16 + (k >> 1) * 52, 40, 38)], { h: (i * 7 + j * 5 + k) % 6 ? 0 : 12 + ((i * i + j * 3 + 40) % 5) * 9 }); }
add('rail', 2, 10, [[[-9000, 1000], [9000, 1000]]]); add('place', 1, 6, [[[0, 0]]], { kind: 'town', name: TOWN.name }); add('place', 1, 12, [[[-600, 600]]], { kind: 'suburb', name: 'Northside' }); add('place', 1, 0, [[[-2e6, 0]]], { kind: 'country', name: 'Testland' });
const wx = lon => (lon + 180) / 360, wy = lat => (1 - Math.asinh(Math.tan(lat * R)) / Math.PI) / 2, m = 1 / (EARTH * Math.cos(TOWN.lat * R));
export function tile(z, x, y, src) {
  const n = 2 ** z, L = {}, put = (l, type, props, g) => (L[l] = L[l] || []).push({ type, props, g });
  for (const f of town) { if (z < f.min) continue; const g = f.g.map(r => r.map(q => [((wx(TOWN.lon) + q[0] * m) * n - x) * S, ((wy(TOWN.lat) - q[1] * m) * n - y) * S])), all = g.flat(), xs = all.map(q => q[0]), ys = all.map(q => q[1]);
    if (Math.max(...xs) < -64 || Math.min(...xs) > S + 64 || Math.max(...ys) < -64 || Math.min(...ys) > S + 64) continue; if (f.type === 1 && (xs[0] < 0 || xs[0] >= S || ys[0] < 0 || ys[0] >= S)) continue;
    if (src === 'osm') { if (f.what === 'road') { put('streets', 2, { kind: f.cls === 'minor' ? 'residential' : f.cls, ...(f.bridge ? { bridge: true } : {}) }, g); put('street_labels', 2, { kind: f.cls === 'minor' ? 'residential' : f.cls, name: f.name }, g); } else if (f.what === 'water') put('water_polygons', 3, { kind: 'river' }, g); else if (f.what === 'park') put('land', 3, { kind: 'park' }, g); else if (f.what === 'house') put('buildings', 3, {}, g); else if (f.what === 'rail') put('streets', 2, { kind: 'rail', rail: true }, g); else put('place_labels', 1, { kind: f.kind, name: f.name, population: 5000 }, g); }
    else if (f.what === 'road') { put('transportation', 2, { class: f.cls, ...(f.bridge ? { brunnel: 'bridge' } : {}) }, g); put('transportation_name', 2, { class: f.cls, name: f.name }, g); } else if (f.what === 'water') put('water', 3, { class: 'river' }, g); else if (f.what === 'park') put('landcover', 3, { class: 'grass', subclass: 'park' }, g); else if (f.what === 'house') put('building', 3, { render_height: f.h || 5 }, g); else if (f.what === 'rail') put('transportation', 2, { class: 'rail' }, g); else put('place', 1, { class: f.kind, name: f.name, rank: 5 }, g);
  }
  return encode(L);
}
export const NOMINATIM = JSON.stringify([{ name: TOWN.name, display_name: `${TOWN.name}, Middle County, Testland`, lat: String(TOWN.lat), lon: String(TOWN.lon), boundingbox: ['44.95', '45.05', '-30.08', '-29.92'] }, { name: 'Testhaven Park', display_name: 'Testhaven Park, Elsewhere, Testland', lat: '45.2', lon: '-30.4', boundingbox: ['45.199', '45.201', '-30.402', '-30.398'] }]);
export const PHOTON = JSON.stringify({ features: [{ geometry: { coordinates: [TOWN.lon, TOWN.lat] }, properties: { name: TOWN.name, country: 'Testland', extent: [-30.08, 45.05, -29.92, 44.95] } }] });
// what each host would answer. st: { free, osm, nominatim, photon: false = that one is down; log: [] }
export function answer(url, st) {
  const u = new URL(url), h = u.hostname, js = t => ({ status: 200, type: 'application/json', body: Buffer.from(t) }), no = { status: 503, type: 'text/plain', body: Buffer.from('') }; st.log.push(url);
  if (h === 'tiles.openfreemap.org') { if (st.free === false) return no; if (u.pathname === '/planet') return js(JSON.stringify({ tiles: ['https://tiles.openfreemap.org/planet/20261220_080001_pt/{z}/{x}/{y}.pbf'] })); const q = u.pathname.match(/^\/planet\/20261220_080001_pt\/(\d+)\/(\d+)\/(\d+)\.pbf$/); return q ? { status: 200, type: 'application/x-protobuf', body: Buffer.from((st.make || tile)(+q[1], +q[2], +q[3], 'free')) } : { ...no, status: 404 }; }
  if (h === 'vector.openstreetmap.org') { if (st.osm === false) return no; if (u.pathname === '/shortbread_v1/tilejson.json') return js(JSON.stringify({ tiles: ['https://vector.openstreetmap.org/shortbread_v1/{z}/{x}/{y}.mvt'] })); const q = u.pathname.match(/^\/shortbread_v1\/(\d+)\/(\d+)\/(\d+)\.mvt$/); return q ? { status: 200, type: 'application/x-protobuf', body: Buffer.from((st.make || tile)(+q[1], +q[2], +q[3], 'osm')) } : { ...no, status: 404 }; }
  if (h === 'nominatim.openstreetmap.org') return st.nominatim === false ? no : js(/testhaven/i.test(u.searchParams.get('q')) ? NOMINATIM : '[]');
  if (h === 'photon.komoot.io') return st.photon === false ? no : js(PHOTON); return null;
}
export const HOSTS = /^https:\/\/(tiles\.openfreemap\.org|vector\.openstreetmap\.org|nominatim\.openstreetmap\.org|photon\.komoot\.io)\//;
export const serve = (ctx, st) => ctx.route(HOSTS, r => { if (st.off) { st.log.push(r.request().url()); return r.abort('internetdisconnected'); } const a = answer(r.request().url(), st); return r.fulfill({ status: a.status, contentType: a.type, body: a.body, headers: { 'access-control-allow-origin': '*' } }); });
