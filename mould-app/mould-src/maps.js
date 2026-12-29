/* Maps: find a place, frame it under the pendant outline, turn it into raised clay, keep it as a mould.
   Reading tiles and shaping is in map-core.js; this file is the map on screen, the two map services and the page.
   The app fetches through MouldApp.mapGet (Places.kt: fixed list of hosts, a copy kept on the phone); the website fetches in the browser. */
(function (G) {
'use strict';
if (typeof document === 'undefined' || !G.MouldUI) return;
const M = G.MouldMapCore, C = G.MouldPenCore, UI = G.MouldUI, P5 = G.V5B, KEY = 'mould.maps', clamp = C.clamp;
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
const ico = id => { const w = el('span'); w.innerHTML = `<svg class="ic" aria-hidden="true"><use href="#i-${id}"/></svg>`; return w.firstChild; };
const btn = (cls, txt, fn, icon) => { const b = el('button', cls); b.type = 'button'; if (icon) b.append(ico(icon)); if (txt) b.append(txt); b.onclick = fn; return b; };
const css = el('style'); css.textContent = `
#p-maps .mbox { display: flex; gap: 8px; margin: 4px 0 10px; } #p-maps .mbox label { flex: 1; min-width: 0; display: flex; align-items: center; gap: 8px; background: var(--surface); border: 1px solid var(--outline); border-radius: 14px; padding: 0 12px; min-height: 48px; }
#p-maps .mbox label .ic { color: var(--muted); } #p-maps .mbox input { flex: 1; min-width: 0; width: 100%; border: 0; background: none; color: var(--ink); font: var(--t-body); outline: none; min-height: 46px; padding: 0; } #p-maps .mbox label:focus-within { outline: 2px solid var(--primary); outline-offset: 1px; }
#p-maps .mbox .big { width: auto; margin: 0; min-height: 48px; padding: 0 18px; border-radius: 14px; }
#p-maps .mwrap { position: relative; height: max(280px, calc(100dvh - var(--nav-h) - 268px)); max-height: 760px; border-radius: 18px; overflow: hidden; border: 1px solid var(--outline-soft); background: #F1EBDD; }
#p-maps .mwrap > canvas { position: absolute; inset: 0; width: 100%; height: 100%; touch-action: none; cursor: grab; }
#p-maps .mres { position: absolute; left: 8px; right: 8px; top: 8px; z-index: 3; max-height: calc(100% - 16px); overflow: auto; background: var(--surface); border-radius: 14px; border: 1px solid var(--outline-soft); box-shadow: 0 6px 20px rgba(0,0,0,.22); }
#p-maps .mres button { display: block; width: 100%; text-align: left; border: 0; background: none; padding: 11px 16px; font: var(--t-title); color: var(--ink); min-height: 48px; } #p-maps .mres button + button { border-top: 1px solid var(--outline-soft); } #p-maps .mres button:active { background: var(--surface-2); }
#p-maps .mres small { display: block; font: var(--t-small); font-size: .875rem; color: var(--muted); margin-top: 2px; } #p-maps .mres p { margin: 0; padding: 14px 16px; }
#p-maps .mpill { position: absolute; left: 50%; transform: translateX(-50%); top: 10px; max-width: calc(100% - 20px); background: var(--stage); color: var(--on-stage); border-radius: 18px; padding: 8px 14px; font: var(--t-label); text-align: center; width: max-content; pointer-events: none; }
#p-maps .mpill.w { background: #F0AE47; color: #2B1A03; }
#p-maps .mcred { position: absolute; right: 0; bottom: 0; background: rgba(255,255,255,.86); color: #333; font: 500 11px/1.3 Bric, sans-serif; padding: 4px 8px; border: 0; border-top-left-radius: 8px; text-decoration: none; }
#p-maps .mctl { position: absolute; right: 8px; bottom: 32px; display: grid; gap: 6px; } #p-maps .mctl button { width: 44px; height: 44px; border-radius: 12px; border: 1px solid var(--outline-soft); background: var(--surface); color: var(--ink); display: grid; place-items: center; font: 600 1.35rem/1 Bric, sans-serif; box-shadow: 0 2px 8px rgba(0,0,0,.18); padding: 0; }
#p-maps .mnet { position: absolute; left: 16px; right: 16px; top: 50%; transform: translateY(-50%); z-index: 2; background: var(--surface); color: var(--ink); border-radius: 16px; padding: 16px; text-align: center; box-shadow: 0 6px 20px rgba(0,0,0,.22); } #p-maps .mnet p { margin: 0 0 10px; }
#p-maps .row2 { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; } #p-maps .row2 .big { margin: 0; } #p-maps .lbl { display: block; margin-top: 12px; } #p-maps #mapsName { min-height: 48px; margin-bottom: 8px; }
#p-maps [hidden] { display: none !important; }
#p-maps .mstage { position: relative; background: radial-gradient(110% 85% at 50% 18%, var(--stage-2) 0%, var(--stage) 72%); border-radius: 18px; display: flex; justify-content: center; padding: 12px 0; margin-top: 4px; } #p-maps .mstage canvas { height: min(40vh, 340px); width: auto; touch-action: auto; transition: opacity .15s; } #p-maps .mstage.wait canvas { opacity: .45; }
#p-maps .mline { display: grid; grid-template-columns: 104px 1fr 62px; align-items: center; gap: 10px; min-height: 46px; font: var(--t-label); color: var(--ink); } #p-maps .mline > :last-child { justify-self: end; } #p-maps .mline .v { color: var(--muted); font: var(--t-small); font-size: .875rem; } #p-maps .mline input[type=range] { width: 100%; min-width: 0; margin: 0; grid-column: auto; grid-row: auto; }
#p-maps .mline.two { grid-template-columns: 1fr auto; } #p-maps .set { padding: 6px 16px; margin: 10px 0; }`;
document.head.append(css);

// ---------- getting things from the internet
const HOME = { lon: -45, lat: 38, across: 3.2e6, turn: 0 };      // first time: the North Atlantic, both sides in sight
const App = () => G.MouldApp && G.MouldApp.mapGet ? G.MouldApp : null, waits = new Map(); let seq = 0;
const lost = (msg, status) => Object.assign(new Error(msg), { status: status || 0 });
function get(url) {                      // -> bytes. status 0 = no answer at all
  const A = App();
  if (A) return new Promise((ok, no) => { const id = 'm' + (++seq), t = setTimeout(() => { waits.delete(id); no(lost('no answer')); }, 45000); waits.set(id, (st, b64) => { clearTimeout(t); waits.delete(id); if (st === 200) { const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); ok(u); } else no(lost('status ' + st, st)); }); try { A.mapGet(id, url); } catch (e) { clearTimeout(t); waits.delete(id); no(lost(e.message)); } });
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), 20000);
  return fetch(url, { signal: ac.signal, credentials: 'omit' }).then(async r => { if (r.status !== 200) throw lost('status ' + r.status, r.status); return new Uint8Array(await r.arrayBuffer()); }, e => { throw lost(e.message); }).finally(() => clearTimeout(t));
}
const text = u => new TextDecoder().decode(u);
// OpenFreeMap first. Its tile address has a date in it, so it is asked for each time. When it does not answer, OpenStreetMap's own tiles
const SRC = { free: { list: 'https://tiles.openfreemap.org/planet', host: 'https://tiles.openfreemap.org/', credit: '© OpenStreetMap © OpenMapTiles OpenFreeMap' }, osm: { list: 'https://vector.openstreetmap.org/shortbread_v1/tilejson.json', host: 'https://vector.openstreetmap.org/', credit: '© OpenStreetMap' } };
let src = 'free', url = '', opening = null, fails = 0, down = false;
async function address(k) { const j = JSON.parse(text(await get(SRC[k].list))), u = j && j.tiles && j.tiles[0]; if (typeof u !== 'string' || !u.startsWith(SRC[k].host) || !/\{z\}.*\{x\}.*\{y\}/.test(u)) throw lost('odd map list'); return u; }
function open() { return opening = opening || (async () => { for (const k of src === 'osm' ? ['osm'] : ['free', 'osm']) try { url = await address(k); if (src !== k) use(k); down = false; return; } catch (e) {} down = true; opening = null; throw lost('no map'); })(); }
function use(k) { src = k; fails = 0; tiles.clear(); want = []; const c = ui.cred; if (c) c.textContent = SRC[k].credit; }
const tiles = new Map(); let want = [], busyN = 0, tick = 0;      // 'z/x/y' -> { s: wait | ok | bad, d: what it holds, p: paths, at }
function tile(z, x, y, first) {
  const k = z + '/' + x + '/' + y; let t = tiles.get(k); if (t && !(t.s === 'bad' && first && Date.now() - t.when > 1500)) { t.at = ++tick; return t; }
  t = { s: 'wait', k, z, x, y, at: ++tick, src }; t.done = new Promise(r => { t.end = r; }); tiles.set(k, t); if (first) want.unshift(t); else want.push(t); pump(); return t;
}
function pump() { while (busyN < 4 && want.length) { const t = want.shift(); if (tiles.get(t.k) !== t) { t.s = 'bad'; t.end(); continue; } busyN++; load(t).finally(() => { busyN--; t.end(); pump(); paint(); }); } }
async function load(t) {
  try {
    await open(); if (t.src !== src) { t.s = 'bad'; if (tiles.get(t.k) === t) tiles.delete(t.k); return; }
    let u; try { u = await get(url.replace('{z}', t.z).replace('{x}', t.x).replace('{y}', t.y)); } catch (e) { if (e.status === 404 || e.status === 204) u = new Uint8Array(0); else throw e; }      // nothing there: open sea
    if (t.src !== src) { t.s = 'bad'; return; } t.d = M.decode(u, t.z, t.x, t.y, src); t.s = 'ok'; fails = 0; down = false;
    if (tiles.size > 90) for (const o of [...tiles.values()].filter(o => o.s !== 'wait').sort((a, b) => a.at - b.at).slice(0, 30)) tiles.delete(o.k);
  } catch (e) { t.s = 'bad'; t.when = Date.now(); if (t.src === src && ++fails >= 3) { if (src === 'free') { use('osm'); opening = null; } else down = true; } }
}
const drop = keep => { want = want.filter(t => { if (keep.has(t.k)) return true; t.s = 'bad'; tiles.delete(t.k); t.end(); return false; }); };
function retry() { down = false; fails = 0; src = 'free'; opening = null; tiles.clear(); want = []; ui.cred.textContent = SRC.free.credit; paint(); }

let lastAsk = 0; const asked = new Map();      // the search service allows one question a second, on a press of the button only
async function find(q) {
  const k = q.toLowerCase(); if (asked.has(k)) return asked.get(k);
  const gap = lastAsk + 1100 - Date.now(); if (gap > 0) await new Promise(r => setTimeout(r, gap)); lastAsk = Date.now();
  const e = encodeURIComponent(q), lang = encodeURIComponent((navigator.language || 'en').slice(0, 5)); let r = null, err = null;
  try { r = M.places(text(await get(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&accept-language=${lang}&q=${e}`)), 'nominatim'); } catch (x) { err = x; }
  if (!r) try { r = M.places(text(await get(`https://photon.komoot.io/api/?limit=6&q=${e}`)), 'photon'); } catch (x) { throw err; }
  if (asked.size > 40) asked.clear(); asked.set(k, r); return r;
}

// ---------- the map on screen
let V = Object.assign({}, HOME), O = Object.assign({}, M.DEF), place = null, ui = {}, cv = null, ctx = null, W = 0, H = 0, D = 1, raf = 0, slow = 0, soft = 0, cost = 0, buf = null, bufV = null, T = null, mode = 'find';
try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s && s.V && [s.V.lon, s.V.lat, s.V.across, s.V.turn].every(Number.isFinite)) { V = s.V; if (s.O) for (const k of ['street', 'height', 'waves']) if (Number.isFinite(s.O[k])) O[k] = s.O[k]; if (s.O && s.O.parks === false) O.parks = false; if (s.place && typeof s.place.name === 'string') place = s.place; } } catch (e) {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ V, O, place })); } catch (e) {} };
const ppm = () => Math.min(H * 0.82 / 32.6, W * 0.74 / 28), midY = () => H / 2 + 14;      // screen pixels for each mm of pendant
const mat = v => { const q = M.perWorld(v) * ppm() * D, r = v.turn * Math.PI / 180, c = Math.cos(r) * q, s = Math.sin(r) * q, x = M.wx(v.lon), y = M.wy(v.lat); return new DOMMatrix([c, -s, s, c, W / 2 * D - c * x - s * y, midY() * D + s * x - c * y]); };
const zoomOf = v => Math.log2(M.perWorld(v) * ppm() / 512);
const paint = () => { if (!raf && cv && cv.isConnected && mode === 'find') raf = requestAnimationFrame(() => { raf = 0; frame(); }); };
const COL = { land: '#F1EBDD', park: '#CBE3C4', wood: '#DCE6CC', grass: '#E3EACF', water: '#A9CFDA', bld: '#DDD2BF', rail: '#B9AE9A', edge: '#A79A86', big: '#F6CF86', bigE: '#D9A94F', road: '#FFFFFF', roadE: '#D8CDB9', path: '#C9BC9F' };
function paths(t) {
  if (t.p) return t.p; const n = 2 ** t.z, p = t.p = { road: [0, 1, 2, 3, 4].map(() => new Path2D()) }, X = q => [(q[0] * n - t.x) * 4096, (q[1] * n - t.y) * 4096];
  const add = (P, g, shut) => { for (const r of g) { r.forEach((q, i) => { const a = X(q); i ? P.lineTo(a[0], a[1]) : P.moveTo(a[0], a[1]); }); if (shut) P.closePath(); } };
  for (const k of ['water', 'park', 'wood', 'grass', 'pier']) { p[k] = new Path2D(); for (const g of t.d[k]) add(p[k], g, 1); } p.bld = new Path2D(); for (const b of t.d.bld) add(p.bld, b.g, 1);
  for (const k of ['rail', 'edge']) { p[k] = new Path2D(); for (const g of t.d[k]) add(p[k], g); } for (const r of t.d.road) add(p.road[r.k], r.g); return p;
}
function full(c) {                       // the whole map, sharp
  const Z = zoomOf(V), z = Z > 12.6 ? 14 : clamp(Math.round(Z), 0, 14), m = mat(V), need = M.cover(V, z, W / ppm() + 2, H / ppm() + 4), show = []; const keep = new Set(need.map(q => `${q[0]}/${q[1]}/${q[2]}`)); drop(new Set([...keep, ...hold])); let miss = 0;
  for (const [, x, y, i] of need) { const t = tile(z, x, y); if (t.s === 'ok') show.push([t, i, null]); else { miss++; for (let u = 1; u <= z; u++) { const f = 2 ** u, a = tiles.get(`${z - u}/${Math.floor(x / f)}/${Math.floor(y / f)}`); if (a && a.s === 'ok') { show.push([a, Math.floor(i / f), [i, y, f]]); break; } } } }
  c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.fillStyle = COL.land; c.fillRect(0, 0, W * D, H * D); c.lineCap = c.lineJoin = 'round';
  const on = (fn) => { for (const [t, i, part] of show) { const n = 2 ** t.z, a = m.translate(i / n, t.y / n).scale(1 / n / 4096); c.save(); c.setTransform(a); if (part) { const s = 4096 / part[2]; c.beginPath(); c.rect((part[0] - i * part[2]) * s, (part[1] - t.y * part[2]) * s, s, s); c.clip(); } fn(paths(t), 1 / Math.hypot(a.a, a.b), t); c.restore(); } };
  on(p => { for (const k of ['grass', 'wood', 'park', 'water']) { c.fillStyle = COL[k]; c.fill(p[k]); } c.fillStyle = COL.land; c.fill(p.pier); if (Z > 12.6) { c.fillStyle = COL.bld; c.fill(p.bld); } });
  const f = clamp(2 ** ((Z - 14.4) * 0.55), 0.24, 2.4) * D, base = [1.2, 3.2, 3.8, 4.8, 5.4], low = Z > 14.2 ? 0 : Z > 11.8 ? 1 : 0;
  on((p, u) => { c.strokeStyle = COL.rail; c.lineWidth = 1.1 * D * u; if (Z > 11) c.stroke(p.rail); if (low === 0 && Z > 14.2) { c.strokeStyle = COL.path; c.lineWidth = 1.1 * D * u; c.stroke(p.road[0]); } for (let k = 1; k < 5; k++) if (base[k] * f > 1.8 * D) { c.strokeStyle = k > 2 ? COL.bigE : COL.roadE; c.lineWidth = (base[k] * f + 1.6 * D) * u; c.stroke(p.road[k]); } });
  on((p, u) => { for (let k = 1; k < 5; k++) { c.strokeStyle = k > 2 ? (base[k] * f > 1.8 * D ? COL.big : COL.bigE) : base[k] * f > 1.8 * D ? COL.road : COL.roadE; c.lineWidth = Math.max(base[k] * f, 0.8 * D) * u; c.stroke(p.road[k]); } if (Z < 9) { c.strokeStyle = COL.edge; c.lineWidth = 1 * D * u; c.setLineDash([4 * D * u, 3 * D * u]); c.stroke(p.edge); c.setLineDash([]); } });
  c.setTransform(1, 0, 0, 1, 0, 0); labels(c, Z, m, show); return miss;
}
const SEE = [[1, 5.4], [3.6, 7.5], [3.8, 13.4], [7.6, 14.6], [10.4, 16], [11.4, 17], [12.8, 18]], SIZE = [13, 12, 15, 13.5, 12, 12, 11.5];
function labels(c, Z, m, show) {
  const got = new Set(), box = [], L = []; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
  const free = (x, y, w, h) => { if (x - w < 2 || x + w > W * D - 2 || y - h < 2 || y + h > H * D - 2 || box.some(b => Math.abs(b[0] - x) < b[2] + w && Math.abs(b[1] - y) < b[3] + h)) return false; box.push([x, y, w + 6 * D, h + 5 * D]); return true; };
  const put = (t, x, y, a, px, col) => { c.save(); c.translate(x, y); c.rotate(a); c.lineWidth = 3.2 * D; c.strokeStyle = 'rgba(255,255,255,.9)'; c.strokeText(t, 0, 0); c.fillStyle = col; c.fillText(t, 0, 0); c.restore(); };
  const X = (q, t, i) => { const p = m.transformPoint(new DOMPoint(q[0] + (i - t.x) / 2 ** t.z, q[1])); return [p.x, p.y]; };
  for (const [t, i] of show) for (const p of t.d.places) if (Z >= SEE[p.r][0] && Z < SEE[p.r][1]) L.push([p, t, i]);
  L.sort((a, b) => a[0].r - b[0].r || a[0].n - b[0].n); let n = 0;
  for (const [p, t, i] of L) { if (n > 26) break; if (got.has(p.t)) continue; const px = SIZE[p.r] * D; c.font = `${p.r < 4 ? 700 : 600} ${px}px Bric, sans-serif`; const [x, y] = X(p.at, t, i), w = c.measureText(p.t).width / 2; if (!free(x, y, w, px * 0.6)) continue; got.add(p.t); n++; put(p.t, x, y, 0, px, p.r > 4 ? '#6B6250' : '#3D372B'); }
  if (Z < 13.3) return; const best = new Map(), low = Z < 14.3 ? 2 : 1;
  for (const [t, i] of show) for (const s of t.d.names) if (s.k >= low) for (const g of s.g) { let from = null; for (let q = 1; q < g.length; q++) { const a = from || X(g[q - 1], t, i), b = X(g[q], t, i), l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = g[q + 1] && X(g[q + 1], t, i), bend = nx ? Math.abs(Math.sin(Math.atan2(nx[1] - b[1], nx[0] - b[0]) - Math.atan2(b[1] - a[1], b[0] - a[0]))) : 1; if (bend < 0.12) { from = a; continue; } from = null; const x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2; if (x < 0 || y < 0 || x > W * D || y > H * D) continue; const o = best.get(s.t); if (!o || l * (1 + s.k) > o.w) best.set(s.t, { w: l * (1 + s.k), l, x, y, a: Math.atan2(b[1] - a[1], b[0] - a[0]) }); } }
  c.font = `600 ${11 * D}px Bric, sans-serif`; n = 0;
  for (const [t, q] of [...best].sort((a, b) => b[1].w - a[1].w)) { if (n > 16) break; const w = c.measureText(t).width; if (q.l < w * 0.8) continue; let a = q.a; if (a > Math.PI / 2) a -= Math.PI; if (a < -Math.PI / 2) a += Math.PI; if (!free(q.x, q.y, Math.abs(Math.cos(a)) * w / 2 + 6, Math.abs(Math.sin(a)) * w / 2 + 6 * D)) continue; n++; put(t, q.x, q.y, a, 0, '#4A4335'); }
}
function outline(c) {                    // the pendant over the map
  const s = ppm() * D, x = W / 2 * D, y = midY() * D, p = new Path2D(); T.P.forEach((q, i) => i ? p.lineTo(x + q[0] * s, y - (q[1] - M.CY) * s) : p.moveTo(x + q[0] * s, y - (q[1] - M.CY) * s)); p.closePath();
  const all = new Path2D(); all.rect(0, 0, W * D, H * D); all.addPath(p); c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = 'rgba(20,28,22,.40)'; c.fill(all, 'evenodd'); c.lineWidth = 3.5 * D; c.strokeStyle = '#F0AE47'; c.stroke(p);
}
function frame(force) {
  if (!cv || !size()) return; if (!T) T = C.template({ ptype: 'pendant', top: 'full' }, P5);
  const old = cost > 22 && bufV && !force;
  if (old) {                             // a busy map on a slow phone: slide the last picture while the finger moves, redraw when it rests
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = COL.land; ctx.fillRect(0, 0, W * D, H * D); ctx.setTransform(mat(V).multiply(mat(bufV).inverse())); ctx.drawImage(buf, 0, 0); clearTimeout(slow); slow = setTimeout(() => { if (mode === 'find') frame(true); }, 110);
  } else { const t0 = performance.now(); if (!buf) buf = document.createElement('canvas'); if (buf.width !== cv.width || buf.height !== cv.height) { buf.width = cv.width; buf.height = cv.height; } const miss = full(buf.getContext('2d')); bufV = Object.assign({}, V); cost = performance.now() - t0; ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(buf, 0, 0); ui.miss = miss; }
  outline(ctx); say();
}
function size() { const b = cv.parentNode.getBoundingClientRect(); if (!b.width || !b.height) return false; const d = Math.min(2, G.devicePixelRatio || 1); if (b.width !== W || b.height !== H || d !== D || cv.width !== Math.round(b.width * d)) { W = b.width; H = b.height; D = d; cv.width = Math.round(W * D); cv.height = Math.round(H * D); bufV = null; } return true; }
const km = a => a < 1000 ? Math.round(a / 10) * 10 + ' m' : a < 9950 ? (a / 1000).toFixed(1) + ' km' : Math.round(a / 1000).toLocaleString() + ' km';
const LEVEL = a => a > M.MAXACROSS ? [`${km(a)} across. Zoom in to use it`, 'w', 0] : a > 9000 ? [`${km(a)} across. Only the biggest roads fit`, 'w', 1] : a > M.WIDE ? [`${km(a)} across. Only main streets fit`, 'w', 1] : [`${km(a)} across. Good size`, '', 1];
function say() {
  const [t, cls, ok] = LEVEL(V.across); if (ui.pill.textContent !== t) ui.pill.textContent = t; ui.pill.className = 'mpill ' + cls; ui.pill.hidden = !ui.res.hidden; ui.go.disabled = !ok || working; ui.north.hidden = Math.abs(V.turn) < 0.5;
  ui.net.hidden = !down; if (down) ui.netP.textContent = navigator.onLine === false ? 'No internet. Maps needs it to find places. Your saved moulds still open.' : 'The map did not answer. Check the internet, or try again in a bit.';
}
const moved = () => { V.across = clamp(V.across, M.MINACROSS, 1.6e7); V.turn = ((V.turn + 180) % 360 + 360) % 360 - 180; if (Math.abs(V.turn) < 0.01) V.turn = 0; paint(); clearTimeout(soft); soft = setTimeout(save, 500); };
// zoom by f and turn by a about a screen point, which stays where it is
function about(x, y, f, a) { const s = ppm(), dx = (x - W / 2) / s, dy = -(y - midY()) / s; V = M.shift(V, dx, dy); V.across = clamp(V.across / f, M.MINACROSS, 1.6e7); V.turn += a; V = M.shift(V, -dx, -dy); }
function hands() {
  const P = new Map(); let turnOn = false, sum = 0; const at = e => { const b = cv.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  cv.onpointerdown = e => { if (e.button) return; try { cv.setPointerCapture(e.pointerId); } catch (x) {} P.set(e.pointerId, at(e)); turnOn = false; sum = 0; if (!ui.res.hidden) shut(); if (document.activeElement === ui.q) ui.q.blur(); };
  cv.onpointermove = e => { const a = P.get(e.pointerId); if (!a) return; const b = at(e), s = ppm();
    if (P.size === 1) V = M.shift(V, -(b[0] - a[0]) / s, (b[1] - a[1]) / s);
    else if (P.size === 2) { const o = [...P].find(q => q[0] !== e.pointerId)[1], m0 = [(a[0] + o[0]) / 2, (a[1] + o[1]) / 2], m1 = [(b[0] + o[0]) / 2, (b[1] + o[1]) / 2], l0 = Math.hypot(a[0] - o[0], a[1] - o[1]), l1 = Math.hypot(b[0] - o[0], b[1] - o[1]); let t = (Math.atan2(b[1] - o[1], b[0] - o[0]) - Math.atan2(a[1] - o[1], a[0] - o[0])) * 180 / Math.PI; t = ((t + 180) % 360 + 360) % 360 - 180;
      sum += t; if (!turnOn && Math.abs(sum) > 9) turnOn = true;      // a plain pinch should not tip the map
      V = M.shift(V, -(m1[0] - m0[0]) / s, (m1[1] - m0[1]) / s); if (l0 > 8 && l1 > 8) about(m1[0], m1[1], l1 / l0, turnOn ? -t : 0); }
    P.set(e.pointerId, b); moved(); };
  cv.onpointerup = cv.onpointercancel = e => { P.delete(e.pointerId); turnOn = false; sum = 0; };
  cv.onwheel = e => { e.preventDefault(); const [x, y] = at(e); about(x, y, Math.exp(-clamp(e.deltaY * (e.deltaMode ? 20 : 1), -300, 300) / 420), 0); moved(); };
  cv.ondblclick = e => { const [x, y] = at(e); about(x, y, 2, 0); moved(); };
  cv.onkeydown = e => { const k = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]; if (k) V = M.shift(V, k[0] * 2, k[1] * 2); else if (e.key === '+' || e.key === '=') V.across /= 1.25; else if (e.key === '-') V.across *= 1.25; else return; e.preventDefault(); moved(); };
}

// ---------- page one: find and frame
const shut = () => { ui.res.hidden = true; ui.res.replaceChildren(); paint(); };
async function search() {
  const q = ui.q.value.trim(); if (!q) { ui.q.focus(); return; } ui.q.blur(); const box = ui.res, my = ui.turn = (ui.turn || 0) + 1; box.hidden = false; box.replaceChildren(el('p', '', 'Looking…')); ui.pill.hidden = true; let L; ui.find.disabled = true;
  try { L = await find(q); } catch (e) { if (my === ui.turn) box.replaceChildren(el('p', '', navigator.onLine === false ? 'No internet. Search needs it.' : e.status === 429 ? 'The search is busy. Wait a minute, or move the map by hand.' : 'The search did not answer. Try again, or move the map by hand.')); return; } finally { ui.find.disabled = false; }
  if (my !== ui.turn || !box.isConnected) return;
  if (!L.length) { box.replaceChildren(el('p', '', `Nothing found for “${q}”. Check the spelling, or add the country.`)); return; }
  box.replaceChildren(...L.map(r => { const b = btn('', r.name, () => { V = M.viewOf(r); place = { name: r.name, lon: r.lon, lat: r.lat }; ui.q.value = r.name; shut(); save(); }); if (r.sub) b.append(el('small', '', r.sub)); return b; }));
}
const far = (a, b) => Math.hypot((a.lon - b.lon) * Math.cos(b.lat * Math.PI / 180), a.lat - b.lat) * 111320;
function called() {                      // a name for this view: the place that was searched, or the nearest one on the map
  if (place && far(place, V) < Math.max(5000, V.across)) return place.name; let best = null, d = 1e9;
  for (const t of tiles.values()) if (t.s === 'ok') for (const p of t.d.places) if (p.r > 1) { const q = far({ lon: M.lonOf(p.at[0]), lat: M.latOf(p.at[1]) }, V) * (p.r > 4 ? 1 : 1.3); if (q < d && q < 12000) { d = q; best = p.t; } }
  return best || 'Map';
}
function home() {
  const host = document.querySelector('#p-maps'); if (!host) return; if (mode === 'shape' && doc) { shapePage(); return; } mode = 'find';
  const box = el('form', 'mbox'), lab = el('label'); ui = { q: el('input') }; Object.assign(ui.q, { type: 'search', placeholder: 'City, street or park', enterKeyHint: 'search', autocomplete: 'off', value: place && far(place, V) < 5000 ? place.name : '' }); ui.q.id = 'mapsQ'; ui.q.setAttribute('aria-label', 'Place to find'); lab.append(ico('search'), ui.q); ui.find = btn('big', 'Search', null); ui.find.type = 'submit'; ui.find.id = 'mapsFind'; box.append(lab, ui.find); box.onsubmit = e => { e.preventDefault(); search(); };
  const wrap = el('div', 'mwrap'); cv = el('canvas'); cv.id = 'mapsCv'; cv.tabIndex = 0; cv.setAttribute('role', 'application'); cv.setAttribute('aria-label', 'Map. Drag to move, arrow keys work too. The outline is the pendant.'); ctx = cv.getContext('2d'); W = 0;
  ui.pill = el('div', 'mpill'); ui.pill.id = 'mapsPill'; ui.pill.setAttribute('aria-live', 'polite'); ui.res = el('div', 'mres'); ui.res.id = 'mapsRes'; ui.res.hidden = true;
  if (App()) { ui.cred = btn('mcred', SRC[src].credit, () => { if (App().mapCredit) App().mapCredit(); }); } else { ui.cred = el('a', 'mcred', SRC[src].credit); ui.cred.href = 'https://www.openstreetmap.org/copyright'; ui.cred.target = '_blank'; ui.cred.rel = 'noopener'; } ui.cred.id = 'mapsCred';
  const ctl = el('div', 'mctl'), b = (t, name, fn) => { const x = btn('', t, () => { fn(); moved(); }); x.setAttribute('aria-label', name); x.title = name; return x; }; ui.north = b('N', 'North up', () => { V.turn = 0; }); ui.north.hidden = true;
  ctl.append(ui.north, b('↻', 'Turn', () => { V.turn -= 15; }), b('+', 'Zoom in', () => { V.across /= 1.5; }), b('−', 'Zoom out', () => { V.across *= 1.5; }));
  ui.net = el('div', 'mnet'); ui.net.id = 'mapsNet'; ui.net.hidden = true; ui.netP = el('p'); ui.net.append(ui.netP, btn('chip', 'Try again', retry));
  wrap.append(cv, ui.pill, ctl, ui.cred, ui.net, ui.res); ui.go = btn('big', 'Use this view', make); ui.go.id = 'mapsGo';
  host.replaceChildren(box, wrap, ui.go, el('p', 'hint', 'Drag to move, pinch to zoom, twist two fingers to turn. The map services see which places you look at.')); hands(); paint();
}
addEventListener('resize', paint);
const sized = 'ResizeObserver' in G ? new ResizeObserver(paint) : null;
if (document.fonts && document.fonts.ready) document.fonts.ready.then(paint);

// ---------- page two: the clay
let doc = null, plan = null, got = [], hold = new Set(), working = false, art = null, nameIs = '', timer = 0;
const rest = () => new Promise(r => setTimeout(r, 30));
async function make() {
  if (working) return; working = true; ui.go.disabled = true; const label = ui.go.textContent, at = JSON.stringify(V);
  try {
    let L = [], bad = true;
    for (let k = 0; k < 3 && bad; k++) { const from = src, need = M.pressTiles(V); hold = new Set(need.map(q => `${q[0]}/${q[1]}/${q[2]}`)); L = need.map(q => tile(q[0], q[1], q[2], true)); let n = 0; ui.go.textContent = 'Getting the map…'; await Promise.all(L.map(t => t.s === 'wait' ? t.done.then(() => { n++; ui.go.textContent = `Getting the map… ${n} of ${L.length}`; }) : 0)); L = need.map(q => tiles.get(`${q[0]}/${q[1]}/${q[2]}`)); bad = L.some(t => !t || t.s !== 'ok'); if (bad && down) break; if (bad && from === src) await new Promise(r => setTimeout(r, 1600)); }
    if (bad) { UI.toast(navigator.onLine === false ? 'No internet. Maps needs it for a new place.' : 'Part of the map did not come. Try again.'); return; }
    if (JSON.stringify(V) !== at) { return; }
    ui.go.textContent = 'Shaping the clay…'; await rest(); got = L.map(t => t.d); build(true); nameIs = called(); save(); mode = 'shape'; shapePage(); window.scrollTo(0, 0);
  } catch (e) { G.__mapsErr = e; UI.toast('Could not shape this view: ' + e.message); }
  finally { working = false; hold = new Set(); if (mode === 'find' && ui.go) { ui.go.textContent = label; paint(); } }
}
function build(all) { if (!T) T = C.template({ ptype: 'pendant', top: 'full' }, P5); if (all || !plan) plan = M.plan(got, V, T, O); doc = M.toDoc(M.relief(plan, O), T, C); doc.map = { by: src, name: nameIs || called(), v: [V.lon, V.lat, V.across, V.turn].map(x => Math.round(x * 1e6) / 1e6), o: Object.assign({}, O) }; art = null; }
const NOTE = () => { const n = []; if (!plan.streets && !plan.buildings && plan.water < 0.02) n.push('There is not much on the map here, so the pendant comes out plain.'); else if (!plan.streets && plan.crowded) n.push('The streets are too close together to press at this size. Zoom in for streets.'); else if (plan.dropped) n.push('Small streets are left out so the clay can press. Zoom in to keep them.');
  if (plan.buildings > 3 && plan.known < plan.buildings / 2) n.push(plan.known ? 'Many building heights here are guesses.' : 'All building heights here are guesses.'); if (doc.thin) n.push(`${doc.thin} thin spot${doc.thin > 1 ? 's' : ''} may tear. Wider streets help.`); return n.join(' '); };
function draw() { const c = ui.clay; if (!c) return; doc.flat([0, 0, doc.w, doc.h]); c.width = doc.w; c.height = doc.h; const x = c.getContext('2d'), im = x.createImageData(doc.w, doc.h); C.shade(doc, im, [0, 0, doc.w, doc.h], { tint: false }); x.putImageData(im, 0, 0); const n = NOTE(); ui.note.textContent = n; ui.note.hidden = !n; }
function redo(all) { save(); clearTimeout(timer); ui.all = ui.all || all; ui.stage.classList.add('wait'); timer = setTimeout(async () => { await rest(); if (mode !== 'shape') return; const a = ui.all; ui.all = false; try { build(a); draw(); } catch (e) { G.__mapsErr = e; UI.toast('Could not shape this view: ' + e.message); } ui.stage.classList.remove('wait'); }, 160); }
function shapePage() {
  const host = document.querySelector('#p-maps'); if (!host) return; ui = {}; cv = null; bufV = null;
  ui.stage = el('div', 'mstage'); ui.clay = el('canvas'); ui.clay.id = 'mapsClay'; ui.clay.setAttribute('role', 'img'); ui.clay.setAttribute('aria-label', 'The pressed clay'); ui.stage.append(ui.clay); ui.note = el('p', 'hint warn'); ui.note.id = 'mapsNote';
  const set = el('div', 'card set'), line = (id, name, k, a, b, st, show, all) => { const r = el('div', 'mline'), l = el('label', '', name), i = el('input'), v = el('span', 'v', show(O[k])); Object.assign(i, { type: 'range', min: a, max: b, step: st, id }); i.value = O[k]; l.htmlFor = id; i.oninput = () => { O[k] = +i.value; v.textContent = show(O[k]); redo(all); }; r.append(l, i, v); return r; };
  const pr = el('div', 'mline two'), sw = el('label', 'sw'), ck = el('input'); ck.type = 'checkbox'; ck.checked = !!O.parks; ck.id = 'mapsParks'; ck.setAttribute('aria-label', 'Parks as dots'); ck.onchange = () => { O.parks = ck.checked; redo(true); }; sw.append(ck, el('i')); pr.append(el('span', '', 'Parks as dots'), sw);
  set.append(line('mapsStreet', 'Street width', 'street', 0.35, 0.8, 0.05, v => v.toFixed(2) + ' mm', true), line('mapsHeight', 'Buildings', 'height', 0, 1.5, 0.05, v => v ? Math.round(v * 100) + '%' : 'Flat', false), line('mapsWaves', 'Water waves', 'waves', 0, 1.6, 0.1, v => v ? Math.round(v * 100) + '%' : 'Smooth', false), pr);
  const nm = el('label', 'lbl', 'Name'), i = el('input', 'field'); nm.htmlFor = 'mapsName'; i.id = 'mapsName'; i.value = nameIs; i.maxLength = 60; i.setAttribute('aria-label', 'Name'); i.oninput = () => { nameIs = i.value; };
  const keep = btn('big', 'Save to Moulds', () => { const a = piece(); if (!a) return; const m = G.MouldLib.keepNew(stateOf(a), nameIs.trim() || called(), 'Maps'); if (!m) { UI.toast('Could not save. Storage is full'); return; } delete m.ml; UI.toast('Saved ' + m.name + ' to Moulds'); G.MouldLib.renderAll(); keep.lastChild.textContent = 'Saved as ' + m.name; keep.disabled = true; }, 'save'); keep.id = 'mapsSave'; ui.keep = keep; i.addEventListener('input', () => fresh()); set.addEventListener('input', () => fresh());
  const more = el('div', 'row2'); more.append(btn('big alt', 'Open in Design', () => { const a = piece(); if (!a) return; UI.useArt(a, { amp: doc.amp }); }), btn('big alt', 'Move the view', back));
  host.replaceChildren(ui.stage, ui.note, set, nm, i, keep, more, el('p', 'hint', M.credit({ by: src }).join(', ') + '. This line goes on the card and the Etsy listing for you: the map makers ask for it.')); draw();
}
const fresh = () => { if (ui.keep) { ui.keep.disabled = false; ui.keep.lastChild.textContent = 'Save to Moulds'; } };
function piece() { if (ui.stage.classList.contains('wait')) { UI.toast('One moment, still shaping'); return null; } doc.map.name = nameIs.trim() || called(); return art = C.toArt(doc, 'map' + Date.now().toString(36)); }
const stateOf = a => ({ art: a, baked: null, layers: [], moves: [], mix_zoom: 100, rotate_deg: 0, off_x: 0, off_y: 0, mirror: false, style: 'raised', ptype: 'pendant', top: 'full', amp_mm: doc.amp });
function back() { if (mode === 'shape') { clearTimeout(timer); mode = 'find'; home(); window.scrollTo(0, 0); return true; } if (ui.res && !ui.res.hidden) { shut(); return true; } return false; }
// a saved map mould: its view back on the map
function edit(a) { const m = a && a.map; if (!m || !Array.isArray(m.v)) return; V = { lon: m.v[0], lat: m.v[1], across: m.v[2], turn: m.v[3] }; if (m.o) O = Object.assign({}, M.DEF, m.o); place = { name: m.name || 'Map', lon: V.lon, lat: V.lat }; mode = 'find'; save(); UI.page('maps'); }
G.MouldMaps = { home, back, edit, got: (id, st, b) => { const f = waits.get(id); if (f) f(st, b); }, view: v => { if (v) { V = Object.assign(V, v); moved(); } return Object.assign({ mode, src, down, miss: ui.miss, cost, waiting: want.length + busyN }, V); }, plan: () => plan, doc: () => doc };
})(window);
