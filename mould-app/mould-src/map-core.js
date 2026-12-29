/* Maps, the part with no screen: reads open map tiles (Mapbox Vector Tile format), and turns a view into a raised pendant.
   Two sources, two layouts: OpenFreeMap (OpenMapTiles layers) and, when that is down, OpenStreetMap's own tiles (Shortbread layers).
   Everything is kept in "world" units: 0..1 across the whole square web map, x east, y south. */
(function (G) {
'use strict';
const R = Math.PI / 180, EARTH = 40075016.7, MM = 28, CY = 2, S = 0.05;      // the pendant is 28 mm wide; its middle sits at y = 2 mm
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const WIDE = 2200, MAXACROSS = 25000, MINACROSS = 200;       // metres across: past WIDE only main streets; past MAXACROSS nothing to press

// ---------- one tile, read by hand: layers, features, tags, lines (no library needed)
function readTile(buf) {
  const u = buf instanceof Uint8Array ? buf : new Uint8Array(buf), dv = new DataView(u.buffer, u.byteOffset, u.byteLength), txt = new TextDecoder();
  let p = 0;
  const vint = () => { let v = 0, m = 1; for (;;) { if (p >= u.length) throw new Error('map tile cut short'); const b = u[p++]; v += (b & 127) * m; if (b < 128) return v; m *= 128; } };
  const skip = w => { if (w === 0) vint(); else if (w === 1) p += 8; else if (w === 2) { const n = vint(); p += n; } else if (w === 5) p += 4; else throw new Error('not a map tile'); };
  const fields = (end, fn) => { while (p < end) { const t = vint(), f = Math.floor(t / 8), w = t & 7, at = p; if (!fn(f, w)) { p = at; skip(w); } } p = end; };
  const zig = n => n % 2 ? -(n + 1) / 2 : n / 2, layers = {};
  const value = end => { let v = null; fields(end, (f, w) => { if (f === 1) { const n = vint(); v = txt.decode(u.subarray(p, p += n)); } else if (f === 2) { v = dv.getFloat32(p, true); p += 4; } else if (f === 3) { v = dv.getFloat64(p, true); p += 8; } else if (f === 4 || f === 5) v = vint(); else if (f === 6) v = zig(vint()); else if (f === 7) v = !!vint(); else return false; return true; }); return v; };
  fields(u.length, (f, w) => {
    if (f !== 3 || w !== 2) return false;
    const L = { name: '', extent: 4096, keys: [], vals: [], raw: [] }, end = vint() + p; if (end > u.length) throw new Error('map tile cut short');
    fields(end, (g, w2) => {
      if (g === 1) { const n = vint(); L.name = txt.decode(u.subarray(p, p += n)); }
      else if (g === 2) { const e = vint() + p; L.raw.push([p, e]); p = e; }
      else if (g === 3) { const n = vint(); L.keys.push(txt.decode(u.subarray(p, p += n))); }
      else if (g === 4) L.vals.push(value(vint() + p));
      else if (g === 5) L.extent = vint(); else return false; return true;
    });
    L.each = fn => { for (const [a, e] of L.raw) {
      p = a; const o = { type: 0, props: {} }; let ga = 0, ge = 0;
      fields(e, g => { if (g === 2) { const q = vint() + p; while (p < q) { const k = vint(), v = vint(); o.props[L.keys[k]] = L.vals[v]; } } else if (g === 3) o.type = vint(); else if (g === 4) { ge = vint() + p; ga = p; p = ge; } else return false; return true; });
      o.lines = () => { p = ga; const out = []; let x = 0, y = 0, cur = null; while (p < ge) { const c = vint(), n = c >> 3, k = c & 7; if (k === 7) continue; for (let i = 0; i < n; i++) { x += zig(vint()); y += zig(vint()); if (k === 1) out.push(cur = [[x, y]]); else if (cur) cur.push([x, y]); } } return out; };
      fn(o);
    } };
    layers[L.name] = L; return true;
  });
  return layers;
}

// ---------- the two layouts -> the same short list
const KIND = { motorway: 4, trunk: 4, primary: 3, secondary: 3, tertiary: 2, minor: 1, unclassified: 1, residential: 1, living_street: 1, busway: 1, raceway: 1, pedestrian: 1, service: 0, track: 0, path: 0, footway: 0, cycleway: 0, steps: 0, bridleway: 0 };
const GREEN = new Set(['park', 'village_green', 'recreation_ground', 'golf_course', 'cemetery', 'grave_yard']), WOOD = new Set(['wood', 'forest', 'scrub', 'shrubbery', 'heath']), GRASS = new Set(['grass', 'meadow', 'grassland', 'garden', 'allotments', 'orchard', 'vineyard', 'plant_nursery']);
const SMALLWATER = new Set(['swimming_pool', 'pond', 'stream', 'ditch', 'drain']), PLACE = { country: 0, continent: 9, state: 1, province: 1, capital: 2, state_capital: 2, city: 2, town: 3, borough: 4, village: 4, suburb: 5, quarter: 6, neighbourhood: 6, hamlet: 6, island: 5 };
const yes = v => v === true || v === 1 || v === 'yes' || v === '1' || v === 'true';
function decode(buf, z, x, y, src) {
  const L = readTile(buf), n = 2 ** z, o = { z, x, y, water: [], park: [], wood: [], grass: [], pier: [], bld: [], road: [], rail: [], edge: [], names: [], places: [] };
  const each = (name, fn) => { const l = L[name]; if (!l) return; const e = l.extent, geo = f => f.lines().map(r => r.map(q => [(x + q[0] / e) / n, (y + q[1] / e) / n])); l.each(f => fn(f, f.props, () => geo(f))); };
  const nameOf = p => p.name || p['name:latin'] || p.name_en || '';
  if (src === 'osm') {
    each('ocean', (f, p, g) => { if (f.type === 3) o.water.push(g()); });
    each('water_polygons', (f, p, g) => { if (f.type === 3 && p.kind !== 'glacier' && p.kind !== 'basin') o.water.push(g()); });
    each('land', (f, p, g) => { if (f.type !== 3) return; const to = GREEN.has(p.kind) ? 'park' : WOOD.has(p.kind) ? 'wood' : GRASS.has(p.kind) ? 'grass' : ''; if (to) o[to].push(g()); });
    each('pier_polygons', (f, p, g) => { if (f.type === 3) o.pier.push(g()); });
    each('buildings', (f, p, g) => { if (f.type === 3) o.bld.push({ g: g(), h: 8, known: false }); });
    each('streets', (f, p, g) => { if (f.type !== 2 || yes(p.tunnel)) return; if (yes(p.rail)) { o.rail.push(g()); return; } const k = KIND[p.kind]; if (k !== undefined) o.road.push({ g: g(), k, link: yes(p.link), br: yes(p.bridge) }); });
    each('street_labels', (f, p, g) => { if (nameOf(p) && f.type === 2) o.names.push({ t: nameOf(p), k: KIND[p.kind] || 0, g: g() }); });
    each('boundaries', (f, p, g) => { if (f.type === 2 && !yes(p.maritime) && +p.admin_level <= 4) o.edge.push(g()); });
    each('place_labels', (f, p, g) => { const r = PLACE[p.kind]; if (r !== undefined && nameOf(p)) o.places.push({ t: nameOf(p), r, n: -(+p.population || 0), at: g()[0][0] }); });
    each('boundary_labels', (f, p, g) => { if (nameOf(p) && f.type === 1) o.places.push({ t: nameOf(p), r: +p.admin_level === 2 ? 0 : 1, n: 0, at: g()[0][0] }); });
  } else {
    each('water', (f, p, g) => { if (f.type === 3 && !SMALLWATER.has(p.class) && !yes(p.intermittent) && p.brunnel !== 'tunnel') o.water.push(g()); });
    each('landcover', (f, p, g) => { if (f.type !== 3) return; const to = GREEN.has(p.subclass) ? 'park' : WOOD.has(p.class) || WOOD.has(p.subclass) ? 'wood' : p.class === 'grass' ? 'grass' : ''; if (to) o[to].push(g()); });
    each('landuse', (f, p, g) => { if (f.type === 3 && p.class === 'cemetery') o.park.push(g()); });
    each('building', (f, p, g) => { if (f.type !== 3 || yes(p.hide_3d)) return; const t = +p.render_height || 0, known = t > 0 && t !== 5; o.bld.push({ g: g(), h: known ? t : 8, known }); });      // 5 m is what these tiles say when nobody mapped a height
    each('transportation', (f, p, g) => {
      if (p.brunnel === 'tunnel') return; if (p.class === 'pier') { if (f.type === 3) o.pier.push(g()); return; } if (f.type !== 2) return;
      if (p.class === 'rail' || p.class === 'transit') { o.rail.push(g()); return; } const k = p.class === 'path' && p.subclass === 'pedestrian' ? 1 : KIND[p.class]; if (k !== undefined) o.road.push({ g: g(), k, link: yes(p.ramp), br: p.brunnel === 'bridge' }); });
    each('transportation_name', (f, p, g) => { if (nameOf(p) && f.type === 2 && KIND[p.class] !== undefined) o.names.push({ t: nameOf(p), k: KIND[p.class], g: g() }); });
    each('boundary', (f, p, g) => { if (f.type === 2 && !yes(p.maritime) && +p.admin_level <= 4) o.edge.push(g()); });
    each('place', (f, p, g) => { const r = PLACE[p.class]; if (r !== undefined && r < 9 && nameOf(p) && f.type === 1) o.places.push({ t: nameOf(p), r, n: +p.rank || 0, at: g()[0][0] }); });
  }
  return o;
}

// ---------- view: { lon, lat, across (metres over the pendant's 28 mm), turn (degrees) }
const wx = lon => (lon + 180) / 360, wy = lat => (1 - Math.asinh(Math.tan(lat * R)) / Math.PI) / 2, lonOf = x => x * 360 - 180, latOf = y => Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) / R;
const perWorld = V => EARTH * Math.cos(V.lat * R) * MM / V.across;      // mm for the whole world at this view
function proj(V) { const cx = wx(V.lon), cy = wy(V.lat), k = perWorld(V), c = Math.cos(V.turn * R), s = Math.sin(V.turn * R); return p => { const x = (p[0] - cx) * k, y = -(p[1] - cy) * k; return [x * c - y * s, x * s + y * c + CY]; }; }
// move by so many mm on the pendant (x right, y up)
function shift(V, dx, dy) { const k = perWorld(V), c = Math.cos(V.turn * R), s = Math.sin(V.turn * R), x = dx * c + dy * s, y = -dx * s + dy * c; let X = wx(V.lon) + x / k; X -= Math.floor(X); return Object.assign({}, V, { lon: lonOf(X), lat: latOf(clamp(wy(V.lat) - y / k, 0.02, 0.98)) }); }
// the tiles that cover a box of w x h mm round the middle, whatever the turn
function cover(V, z, w, h) { const n = 2 ** z, r = Math.hypot(w, h) / 2 / perWorld(V) * n, c = Math.cos(V.turn * R), s = Math.sin(V.turn * R), rx = Math.min(r, (Math.abs(w * c) + Math.abs(h * s)) / 2 / perWorld(V) * n), ry = Math.min(r, (Math.abs(w * s) + Math.abs(h * c)) / 2 / perWorld(V) * n), x = wx(V.lon) * n, y = wy(V.lat) * n, o = [];
  for (let j = Math.max(0, Math.floor(y - ry)); j <= Math.min(n - 1, Math.floor(y + ry)); j++) for (let i = Math.floor(x - rx); i <= Math.floor(x + rx); i++) o.push([z, ((i % n) + n) % n, j, i]);      // i can run past the edge of the map: it wraps
  return o.sort((a, b) => Math.hypot(a[3] + 0.5 - x, a[2] + 0.5 - y) - Math.hypot(b[3] + 0.5 - x, b[2] + 0.5 - y)); }
const PW = 29, PH = 34;       // mm a pendant needs, with a little spare
function pressTiles(V) { let z = 14, t = cover(V, z, PW, PH); while (t.length > 20 && z > 8) t = cover(V, --z, PW, PH); return t; }

// ---------- cells
function edt(m, w, h) {      // distance (cells) from each cell to the nearest 1
  const INF = 1e9, f = new Float64Array(w), d = new Float64Array(w), v = new Int32Array(w), z = new Float64Array(w + 1), D = new Float32Array(w * h);
  for (let x = 0; x < w; x++) { let a = 1e4; for (let y = 0; y < h; y++) { a = m[y * w + x] ? 0 : a + 1; D[y * w + x] = a; } a = 1e4; for (let y = h - 1; y >= 0; y--) { a = m[y * w + x] ? 0 : a + 1; if (a < D[y * w + x]) D[y * w + x] = a; } }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) f[x] = Math.min(1e8, D[y * w + x] ** 2);
    let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF;
    for (let q = 1; q < w; q++) { let s; for (;;) { const p = v[k]; s = ((f[q] + q * q) - (f[p] + p * p)) / (2 * q - 2 * p); if (s <= z[k] && k > 0) k--; else break; } k++; v[k] = q; z[k] = s; z[k + 1] = INF; }
    k = 0; for (let q = 0; q < w; q++) { while (z[k + 1] < q) k++; d[q] = (q - v[k]) ** 2 + f[v[k]]; } for (let x = 0; x < w; x++) D[y * w + x] = Math.sqrt(d[x]);
  }
  return D;
}
function blur(Z, w, h, s) {
  const r = Math.ceil(3 * s), K = []; let t = 0; for (let i = -r; i <= r; i++) { const v = Math.exp(-i * i / 2 / s / s); K.push(v); t += v; } const A = new Float32Array(w * h), B = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let v = 0; for (let i = -r; i <= r; i++) v += K[i + r] * Z[y * w + clamp(x + i, 0, w - 1)]; A[y * w + x] = v / t; }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let v = 0; for (let i = -r; i <= r; i++) v += K[i + r] * A[clamp(y + i, 0, h - 1) * w + x]; B[y * w + x] = v / t; }
  return B;
}
const inv = m => m.map(v => v ? 0 : 1);

// ---------- a view -> which cell is water, street, park, building (the slow part; height and waves are added after)
const DEF = { street: 0.4, height: 1, waves: 1, parks: true };
function plan(tiles, V, T, O) {
  O = Object.assign({}, DEF, O); const w = T.w, h = T.h, N = w * h, P = proj(V), cx = wx(V.lon), cv = document.createElement('canvas'); cv.width = w; cv.height = h; const c = cv.getContext('2d', { willReadFrequently: true });
  const X = p => { const q = P([p[0] - Math.round(p[0] - cx), p[1]]); return [(q[0] - T.x0) / S, (T.y1 - q[1]) / S]; };
  const put = g => { let a = 1e9, b = -1e9, d = 1e9, e = -1e9; const r = g.map(l => l.map(p => { const q = X(p); if (q[0] < a) a = q[0]; if (q[0] > b) b = q[0]; if (q[1] < d) d = q[1]; if (q[1] > e) e = q[1]; return q; })); return b > -20 && a < w + 20 && e > -20 && d < h + 20 ? r : null; };
  const all = k => { const o = []; for (const t of tiles) for (const g of t[k]) { const r = put(g.g || g); if (r) o.push(g.g ? Object.assign({}, g, { g: r }) : r); } return o; };
  const path = (g, close) => { for (const r of g) { r.forEach((q, i) => i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])); if (close) c.closePath(); } };
  const clear = () => { c.clearRect(0, 0, w, h); c.fillStyle = c.strokeStyle = '#000'; c.lineCap = c.lineJoin = 'round'; };
  const grab = () => { const D = c.getImageData(0, 0, w, h).data, m = new Uint8Array(N); for (let k = 0; k < N; k++) m[k] = D[4 * k + 3] > 127 ? 1 : 0; return m; };
  const fill = L => { clear(); for (const g of L) { c.beginPath(); path(g, 1); c.fill('evenodd'); } return grab(); };
  const grow = (m, r) => { const D = edt(m, w, h), q = r / S, o = new Uint8Array(N); for (let k = 0; k < N; k++) o[k] = D[k] <= q ? 1 : 0; return o; }, shrink = (m, r) => inv(grow(inv(m), r)), opn = (m, r) => grow(shrink(m, r), r), cls = (m, r) => shrink(grow(m, r), r);
  const smooth = m => { const g = blur(Float32Array.from(m), w, h, 1.7), o = new Uint8Array(N); for (let k = 0; k < N; k++) o[k] = g[k] > 0.5 ? 1 : 0; return o; };
  const W = smooth(cls(opn(fill(all('water')), 0.15), 0.15)), pier = opn(fill(all('pier')), 0.15); for (let k = 0; k < N; k++) if (pier[k]) W[k] = 0;
  const roads = all('road').filter(r => r.k > 0 && !(r.link && V.across > 2000)), main = O.street * 1.3;
  const stroke = (L, wd) => { clear(); for (const r of L) { c.lineWidth = wd(r) / S; c.beginPath(); path(r.g); c.stroke(); } return grab(); };
  const share = m => { let a = 0, b = 0; for (let k = 0; k < N; k++) if (T.live[k] > 0 && !W[k]) { b++; a += m[k]; } return b ? a / b : 0; };
  // too many streets for the clay: keep the bigger ones, a step at a time, until the blocks between them can be pressed
  let least = V.across > 9000 ? 3 : V.across > WIDE ? 2 : 1, used, St; const from = least;
  for (;;) { used = roads.filter(r => r.k >= least); St = smooth(cls(stroke(used, r => r.k > 2 ? main : O.street), 0.12)); if (share(St) < 0.5 || least >= 4) break; least++; }
  if (!used.length && from > 1) { least = 1; used = roads.filter(r => r.k >= 1); St = smooth(cls(stroke(used, r => r.k > 2 ? main : O.street), 0.12)); if (share(St) >= 0.5) { used = []; St = new Uint8Array(N); } }
  const Br = stroke(used.filter(r => r.br), () => main + 0.16);
  let Pk = new Uint8Array(N); if (O.parks) { Pk = fill(all('park')); for (let k = 0; k < N; k++) if (W[k] || St[k]) Pk[k] = 0; Pk = opn(Pk, 0.3); }
  const B = all('bld').sort((a, b) => a.h - b.h); let known = 0; clear(); for (const b of B) { if (b.known) known++; c.fillStyle = `rgb(${Math.min(255, Math.round(b.h * 4))},0,0)`; c.beginPath(); path(b.g, 1); c.fill('evenodd'); }
  const D = c.getImageData(0, 0, w, h).data, b0 = new Uint8Array(N), hv = new Float32Array(N); for (let k = 0; k < N; k++) if (D[4 * k + 3] > 127) { b0[k] = 1; hv[k] = D[4 * k] / 4; }
  const land = new Uint8Array(N); for (let k = 0; k < N; k++) land[k] = !W[k] && !St[k] ? 1 : 0; const Bk = opn(land, 0.2), room = shrink(Bk, 0.06); let bm = cls(b0, 0.17); for (let k = 0; k < N; k++) bm[k] &= room[k]; bm = smooth(opn(bm, 0.225));
  const wt = blur(Float32Array.from(b0), w, h, 2), hs = blur(hv, w, h, 2), tall = new Float32Array(N); for (let k = 0; k < N; k++) tall[k] = wt[k] > 0.02 ? hs[k] / wt[k] : 8;      // a height carried into the closed gaps, softened
  let water = 0, live = 0; for (let k = 0; k < N; k++) if (T.live[k] > 0) { live++; water += W[k]; }
  return { T, W, Br, Pk, bm, Bk, tall, DW: edt(inv(W), w, h), streets: used.length, dropped: least > 1 && roads.some(r => r.k < least), least, buildings: B.length, known, water: live ? water / live : 0, crowded: share(St) };
}
function relief(M, O) {
  O = Object.assign({}, DEF, O); const { T, W, Br, Pk, bm, Bk, tall, DW } = M, w = T.w, h = T.h, Z = new Float32Array(w * h), p = 0.62;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const k = j * w + i, x = T.x0 + (i + 0.5) * S, y = T.y1 - (j + 0.5) * S; let z;
    if (W[k]) { const far = clamp((DW[k] * S - 0.25) / 0.3, 0, 1); z = Br[k] ? 0.42 : O.waves * 0.055 * (1 + Math.cos(2 * Math.PI * (y + 0.16 * Math.sin(2 * Math.PI * x / 3.4)) / 0.62)) * far; }
    else if (Pk[k]) { let q = 9; for (const [a, b] of [[0, 0], [p / 2, p * 0.866]]) { const u = ((x - a + p / 2) % p + p) % p - p / 2, v = ((y - b + p * 0.866) % (p * 1.732) + p * 1.732) % (p * 1.732) - p * 0.866; q = Math.min(q, Math.hypot(u, v)); } z = 0.46 + 0.24 * Math.sqrt(clamp(1 - (q / 0.21) ** 2, 0, 1)); }
    else if (bm[k]) z = 0.5 + (0.12 + (clamp(tall[k], 3, 50) / 50) ** 0.75) * O.height;
    else z = Bk[k] ? 0.5 : 0.24;
    Z[k] = z;
  }
  const a = 2.15 * S, b = a * Math.SQRT2;      // side walls no steeper than about 65 degrees, so the clay lets go
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const k = j * w + i; let z = Z[k]; if (i) z = Math.min(z, Z[k - 1] + a); if (j) { z = Math.min(z, Z[k - w] + a); if (i) z = Math.min(z, Z[k - w - 1] + b); if (i < w - 1) z = Math.min(z, Z[k - w + 1] + b); } Z[k] = z; }
  for (let j = h - 1; j >= 0; j--) for (let i = w - 1; i >= 0; i--) { const k = j * w + i; let z = Z[k]; if (i < w - 1) z = Math.min(z, Z[k + 1] + a); if (j < h - 1) { z = Math.min(z, Z[k + w] + a); if (i < w - 1) z = Math.min(z, Z[k + w + 1] + b); if (i) z = Math.min(z, Z[k + w - 1] + b); } Z[k] = z; }
  return blur(Z, w, h, 0.9);
}
// heights in mm (0 to about 1.65) -> a drawing on the full pendant; the floor rises gently toward the cord tunnel, where there is less clay to press into
function toDoc(Z, T, C) {
  const d = new C.Doc(T, 0.8), L = d.L; L.a.fill(1);
  for (let k = 0; k < T.N; k++) { const y = T.y1 - (((k / T.w) | 0) + 0.5) * S, t = clamp((y - 1) / 10, 0, 1), lo = Math.max(-T.cut[k], -1 + t * t * (3 - 2 * t)); L.p[k] = clamp(lo + (1 - lo) * Z[k] / 1.65, -T.cut[k], 1); }
  d.touch(); let left = C.check(d, 0.36, 0.1).spots.length; for (let i = 0; i < 4 && left; i++) { C.mend(d, 0.36, 0.1); left = C.check(d, 0.36, 0.1).spots.length; }
  d.thin = left; return d;
}

// ---------- places found by name, from either search service, in one shape
function places(txt, svc) {
  const j = JSON.parse(txt), num = v => Number.isFinite(+v) ? +v : NaN, out = [];
  if (svc === 'photon') for (const f of (j && Array.isArray(j.features) ? j.features : [])) { const p = f.properties || {}, c = (f.geometry || {}).coordinates || [], e = p.extent, t = String(p.name || p.street || p.city || ''); out.push({ name: t, sub: [...new Set([p.city, p.state, p.country])].filter(x => x && x !== t).join(', '), lon: num(c[0]), lat: num(c[1]), box: Array.isArray(e) ? [e[0], e[3], e[2], e[1]].map(num) : null }); }
  else for (const r of Array.isArray(j) ? j : []) { const all = String(r.display_name || '').split(',').map(s => s.trim()).filter(Boolean), t = String(r.name || all[0] || ''), rest = all.filter((s, i) => !(i === 0 && s === t)), b = r.boundingbox; out.push({ name: t, sub: (rest.length > 3 ? [rest[0], ...rest.slice(-2)] : rest).join(', '), lon: num(r.lon), lat: num(r.lat), box: Array.isArray(b) ? [b[2], b[0], b[3], b[1]].map(num) : null }); }
  const seen = new Set(); return out.filter(r => { const k = r.name + '|' + r.sub; if (!r.name || !(Math.abs(r.lon) <= 180) || !(Math.abs(r.lat) <= 85) || seen.has(k)) return false; seen.add(k); return true; }).slice(0, 6);
}
// a town opens on its middle at a width that presses well; a park or a street opens so it fits
function viewOf(r) { let a = 1700; if (r.box) { const w = Math.abs(r.box[2] - r.box[0]) / 360 * EARTH * Math.cos(r.lat * R), h = Math.abs(r.box[3] - r.box[1]) / 360 * EARTH; const fit = Math.max(w, h * 0.875) * 1.25; if (fit > 0) a = clamp(fit, 500, 1700); } return { lon: r.lon, lat: r.lat, across: a, turn: 0 }; }

// ---------- whose map it is: the licence asks for this on the card and in the shop
const mapOf = st => { if (!st || typeof st !== 'object') return null; if (st.art && st.art.map) return st.art.map; const m = st.fx && st.fx.mix; return m ? mapOf(m.a) || mapOf(m.b) : null; };      // two drawings mixed: either one
const credit = m => m ? [m.by === 'osm' ? 'Map data © OpenStreetMap' : 'Map © OpenMapTiles, data © OpenStreetMap', 'openstreetmap.org/copyright'] : [];

G.MouldMapCore = { readTile, decode, proj, perWorld, shift, cover, pressTiles, plan, relief, toDoc, places, viewOf, mapOf, credit, wx, wy, lonOf, latOf, DEF, WIDE, MAXACROSS, MINACROSS, MM, CY, EARTH };
})(typeof window === 'undefined' ? globalThis : window);
