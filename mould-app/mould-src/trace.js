/* Photo trace: turn a photo into line art for the pendant. Everything happens on the phone: the photo is read into a
   canvas, shrunk, made grey and blurred, then traced at one level (Outlines) or several (Bands) with marching squares.
   The photo itself is never saved or sent; only the traced lines become the design (like a baked design). */
(function (G) {
'use strict';

// ---------- pure parts (also used by tracetest.mjs)
function grey(rgba, w, h) {
  const g = new Float32Array(w * h);
  for (let k = 0; k < w * h; k++) { const a = rgba[4 * k + 3] / 255; g[k] = (1 - a) + a * (0.299 * rgba[4 * k] + 0.587 * rgba[4 * k + 1] + 0.114 * rgba[4 * k + 2]) / 255; }
  return g;
}
function blur(g, w, h, r) {            // box blur, 3 passes ~ gaussian
  r = Math.round(r); if (r < 1) return g;
  let a = Float32Array.from(g), b = new Float32Array(w * h);
  for (let pass = 0; pass < 3; pass++) {
    for (let y = 0; y < h; y++) { let s = 0, n = 0; const o = y * w;
      for (let x = -r; x < w + r; x++) {
        if (x + r < w) { s += a[o + x + r]; n++; }
        if (x - r - 1 >= 0) { s -= a[o + x - r - 1]; n--; }
        if (x >= 0 && x < w) b[o + x] = s / n;
      } }
    for (let x = 0; x < w; x++) { let s = 0, n = 0;
      for (let y = -r; y < h + r; y++) {
        if (y + r < h) { s += b[(y + r) * w + x]; n++; }
        if (y - r - 1 >= 0) { s -= b[(y - r - 1) * w + x]; n--; }
        if (y >= 0 && y < h) a[y * w + x] = s / n;
      } }
  }
  return a;
}
function pctl(g, p) { const s = Float32Array.from(g).sort(); return s[Math.min(s.length - 1, Math.max(0, Math.round(p / 100 * (s.length - 1))))]; }
// marching squares at level t -> polylines in pixel coords (x right, y down)
function iso(g, w, h, t) {
  const eid = (x, y, v) => ((y * w + x) << 1) | v;          // v 0: edge to the right of (x,y); 1: edge below
  const pt = new Map();
  const P = (x, y, v) => { const id = eid(x, y, v); let p = pt.get(id); if (!p) {
    const a = g[y * w + x], b = v ? g[(y + 1) * w + x] : g[y * w + x + 1], f = a === b ? 0.5 : (t - a) / (b - a);
    p = v ? [x, y + f] : [x + f, y]; pt.set(id, p); } return id; };
  const adj = new Map(), segs = [];
  const add = (e1, e2) => { const s = segs.length; segs.push([e1, e2]); for (const e of [e1, e2]) { const l = adj.get(e); if (l) l.push(s); else adj.set(e, [s]); } };
  for (let y = 0; y < h - 1; y++) for (let x = 0; x < w - 1; x++) {
    const a = g[y * w + x] > t, b = g[y * w + x + 1] > t, c = g[(y + 1) * w + x + 1] > t, d = g[(y + 1) * w + x] > t;
    const k = (a ? 8 : 0) | (b ? 4 : 0) | (c ? 2 : 0) | (d ? 1 : 0);
    if (k === 0 || k === 15) continue;
    const T = () => P(x, y, 0), R = () => P(x + 1, y, 1), B = () => P(x, y + 1, 0), L = () => P(x, y, 1);
    switch (k) {
      case 1: case 14: add(L(), B()); break;
      case 2: case 13: add(B(), R()); break;
      case 3: case 12: add(L(), R()); break;
      case 4: case 11: add(T(), R()); break;
      case 6: case 9: add(T(), B()); break;
      case 7: case 8: add(L(), T()); break;
      case 5: case 10: { const m = (g[y * w + x] + g[y * w + x + 1] + g[(y + 1) * w + x + 1] + g[(y + 1) * w + x]) / 4 > t;
        if ((k === 5) === m) { add(L(), T()); add(B(), R()); } else { add(T(), R()); add(L(), B()); } break; }
    }
  }
  const used = new Uint8Array(segs.length), out = [];
  const walk = (s0, from) => { const ids = [from]; let s = s0, e = from;
    for (;;) { used[s] = 1; const [p, q] = segs[s]; const nx = p === e ? q : p; ids.push(nx); e = nx;
      const nb = (adj.get(e) || []).find(z => !used[z]); if (nb === undefined) break; s = nb; }
    return ids; };
  for (let s = 0; s < segs.length; s++) {
    if (used[s]) continue;
    let ids = walk(s, segs[s][0]);
    const back = (adj.get(segs[s][0]) || []).find(z => !used[z]);       // open line: go the other way too
    if (back !== undefined) { const more = walk(back, segs[s][0]); ids = more.reverse().concat(ids.slice(1)); }
    out.push(ids.map(id => pt.get(id)));
  }
  return out;
}
function rdp(l, eps) {
  if (l.length < 3) return l;
  const [fx, fy] = l[0], [lx, ly] = l[l.length - 1];
  if (Math.hypot(lx - fx, ly - fy) < 1e-6) {            // closed loop: split at the point farthest from the start
    let m = 1, md = -1; for (let k = 1; k < l.length - 1; k++) { const d = Math.hypot(l[k][0] - fx, l[k][1] - fy); if (d > md) { md = d; m = k; } }
    if (md <= 0) return l;
    return rdp(l.slice(0, m + 1), eps).concat(rdp(l.slice(m), eps).slice(1));
  }
  const keep = new Uint8Array(l.length); keep[0] = keep[l.length - 1] = 1;
  const st = [[0, l.length - 1]];
  while (st.length) { const [i, j] = st.pop(); let md = -1, mi = -1;
    const [ax, ay] = l[i], [bx, by] = l[j], dx = bx - ax, dy = by - ay, ll = Math.hypot(dx, dy) || 1;
    for (let k = i + 1; k < j; k++) { const d = Math.abs((l[k][0] - ax) * dy - (l[k][1] - ay) * dx) / ll; if (d > md) { md = d; mi = k; } }
    if (md > eps) { keep[mi] = 1; st.push([i, mi], [mi, j]); } }
  return l.filter((p, k) => keep[k]);
}
const plen = l => { let s = 0; for (let i = 1; i < l.length; i++) s += Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]); return s; };
// o: { mode: 'outline'|'bands', level 0..100, bands 2..6, detail 0..100, minBit 0..100 } -> lines in the [-1,1] frame (y up)
function trace(g0, w, h, o) {
  const r = (1 - o.detail / 100) * Math.max(w, h) / 40;          // less detail = more blur
  const g = blur(g0, w, h, r), lo = pctl(g, 3), hi = pctl(g, 97);
  const levels = o.mode === 'bands' ? Array.from({ length: o.bands }, (_, i) => lo + (hi - lo) * (i + 1) / (o.bands + 1)) : [lo + (hi - lo) * o.level / 100];
  const side = Math.max(w, h), minLen = side * (0.01 + 0.25 * o.minBit / 100), sc = 2 / side;
  let lines = [];
  for (const t of levels) for (const l of iso(g, w, h, t)) {
    if (plen(l) < minLen) continue;
    lines.push(rdp(l, 0.35).map(p => [Math.round(((p[0] - (w - 1) / 2) * sc) * 1e4) / 1e4, Math.round((-(p[1] - (h - 1) / 2) * sc) * 1e4) / 1e4]));
  }
  lines.sort((a, b) => plen(b) - plen(a));
  let pts = 0; lines = lines.filter(l => (pts += l.length) <= 9000);   // keep the phone quick: longest lines first
  return lines;
}
G.MouldTrace = { grey, blur, iso, trace, rdp };
if (typeof document === 'undefined' || !G.MouldUI) return;

// ---------- screen
const UI = G.MouldUI, $ = s => document.querySelector(s);
const opt = { mode: 'outline', level: 50, bands: 3, detail: 60, minBit: 20 };
let img = null, lines = [], timer = 0;      // img: { g, w, h, cv } of the shrunk photo, in memory only
const MAXPX = 360;

function load(file) {
  if (!file) return;
  const url = URL.createObjectURL(file), im = new Image();
  im.onload = () => {
    const k = Math.min(1, MAXPX / Math.max(im.naturalWidth, im.naturalHeight)), w = Math.max(8, Math.round(im.naturalWidth * k)), h = Math.max(8, Math.round(im.naturalHeight * k));
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const c = cv.getContext('2d'); c.drawImage(im, 0, 0, w, h); URL.revokeObjectURL(url);
    img = { g: grey(c.getImageData(0, 0, w, h).data, w, h), w, h, cv };
    render(); retrace();
  };
  im.onerror = () => { URL.revokeObjectURL(url); UI.toast('Could not open that photo'); };
  im.src = url;
}
function retrace() {
  clearTimeout(timer);
  timer = setTimeout(() => { if (!img) return; try { lines = trace(img.g, img.w, img.h, opt); } catch (e) { lines = []; } draw(); }, 60);
}
function draw() {
  const cv = $('#traceView'); if (!cv || !img) return;
  const W = cv.width, H = cv.height, c = cv.getContext('2d'), s = Math.min(W / img.w, H / img.h);
  c.clearRect(0, 0, W, H); c.globalAlpha = 0.35; c.drawImage(img.cv, (W - img.w * s) / 2, (H - img.h * s) / 2, img.w * s, img.h * s); c.globalAlpha = 1;
  const side = Math.max(img.w, img.h) * s / 2;
  c.strokeStyle = getComputedStyle(document.body).getPropertyValue('--primary') || '#b4532a'; c.lineWidth = 2; c.lineJoin = c.lineCap = 'round';
  for (const l of lines) { c.beginPath(); l.forEach((p, i) => c[i ? 'lineTo' : 'moveTo'](W / 2 + p[0] * side, H / 2 - p[1] * side)); c.stroke(); }
  const n = $('#traceN'); if (n) n.textContent = lines.length ? `${lines.length} line${lines.length === 1 ? '' : 's'}` : 'No lines: try another level or more detail';
}
function chips(host, items, get, set) {
  const row = document.createElement('div'); row.className = 'chips'; row.style.margin = '8px 0 0';
  for (const [k, t] of items) { const b = document.createElement('button'); b.className = 'chip' + (get() === k ? ' on' : ''); b.textContent = t;
    b.onclick = () => { set(k); render(); retrace(); }; row.append(b); }
  host.append(row);
}
function render() {
  const host = $('#traceCard'); if (!host) return;
  host.replaceChildren();
  const d = document.createElement('details'); if (img) d.open = true;
  const sm = document.createElement('summary'); sm.textContent = 'Trace a photo'; d.append(sm);
  const p = document.createElement('p'); p.className = 'hint'; p.textContent = 'Turns a photo into lines for the pendant. The photo stays on this phone and is not saved; only the lines are.'; d.append(p);
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*'; inp.style.display = 'none'; inp.id = 'traceFile';
  inp.onchange = () => { load(inp.files && inp.files[0]); inp.value = ''; };
  const pick = document.createElement('button'); pick.className = 'big alt'; pick.textContent = img ? 'Pick another photo' : 'Pick or take a photo'; pick.onclick = () => inp.click();
  d.append(inp, pick);
  if (img) {
    const cv = document.createElement('canvas'); cv.id = 'traceView'; cv.width = 600; cv.height = 600;
    cv.style.cssText = 'width:100%;max-width:300px;display:block;margin:10px auto 4px;border-radius:12px;background:var(--surface-2)';
    const n = document.createElement('p'); n.className = 'hint'; n.id = 'traceN'; n.style.textAlign = 'center';
    d.append(cv, n);
    chips(d, [['outline', 'Outlines'], ['bands', 'Bands']], () => opt.mode, v => { opt.mode = v; });
    const sl = document.createElement('div'); d.append(sl);
    if (opt.mode === 'outline') UI.slider(sl, null, 'Level', 5, 95, 1, '% light', retrace, () => opt.level, v => { opt.level = v; });
    else UI.slider(sl, null, 'Bands', 2, 6, 1, '', retrace, () => opt.bands, v => { opt.bands = v; });
    UI.slider(sl, null, 'Detail', 0, 100, 1, '%', retrace, () => opt.detail, v => { opt.detail = v; });
    UI.slider(sl, null, 'Smallest bit', 0, 100, 1, '%', retrace, () => opt.minBit, v => { opt.minBit = v; });
    const use = document.createElement('button'); use.className = 'big'; use.id = 'traceUse'; use.textContent = 'Use as design'; use.style.marginTop = '10px';
    use.onclick = () => { if (!lines.length) { UI.toast('Nothing traced yet'); return; } UI.useLines(lines.map(l => l.slice()), 'Photo trace'); };
    d.append(use);
  }
  host.append(d);
  draw();
}
render();
})(typeof window !== 'undefined' ? window : globalThis);
