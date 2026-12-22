/* Portrait: a photo of a person becomes a raised portrait on the v6 pendant, like a coin (round 7 of the portrait loop).
   Everything happens on the phone. The photo is read into memory, the face is found (Android's face finder), the depth tool
   (Depth Anything V2 Small, run by ONNX Runtime) guesses how far each part of the face is, and portrait-core.js sculpts the relief.
   The photo is never saved or sent; only the relief becomes the design. The depth tool is downloaded once (about 38 MB). */
(function (G) {
'use strict';
if (typeof document === 'undefined' || !G.MouldUI) return;
const P = G.MouldPortraitCore, C = G.MouldPenCore, UI = G.MouldUI, P5 = G.V5B;
const $ = (s, r) => (r || document).querySelector(s);
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const app = () => G.MouldApp;
const BASE = 'https://raw.githubusercontent.com/joshfryart/press-moulds/2d38ebcfe779918965afefecee513f7335ef43ac/';
const FILES = [
  { name: 'ort-wasm-simd-threaded.wasm', sha: '207d02be4591c156b0a98f024f3d58005b5b04c92274d759fb390338c63559ea', size: 11246032 },
  { name: 'portrait-depth-w8.onnx', sha: '39f7d771f21161c34678419508f1098072cd6331713588430ed36578bfa57a6b', size: 27121493 },
];
const AMP = 0.8;                          // the Draw blank's full height: 0 mm of relief sits at -0.8, the face top at +0.8
const MAXPX = 1600, GW = 280, GH = 320;   // photo kept in memory up to 1600 px; guide drawn at 280 x 320 (CSS px)

let photo = null;     // { cv, w, h, data } the photo, in memory only
let crop = null;      // { x, y, w, h, a } in photo pixels (shape 28:32, the pendant's; a = its turn)
let eyes = null;      // { L, R } the eyes in photo pixels, as seen on screen (the user can drag each)
let view = { tilt: 0, zoom: 1, off: [0, 0] };   // the user's own lean, size and shift on top of the eyes
let detail = 1;       // 1 = round 7's detail; 1.4 More, 1.8 Most (fine lines from the photo's light)
let drag = null;      // an eye being dragged: { k: 'L' | 'R', c: the crop when it started }
let faceSay = '';     // what the face finder found
let subject = 'person';  // 'person' or 'pet': a pet keeps the whole head and ears, no face oval, light fur raised
let edge = 'plain';      // 'plain' or 'border': border = a low ledge inside the rim, the face a little smaller, its bottom fading out
let look = null;         // slider values 0..100 { lines, edges, marks, pupils }; null = the auto values for the subject
let base = null;         // the slow part of a portrait (depth, close-ups, relief, found lines); sliders only redo the fast part
let job = 0, busy = false, result = null, session = null, tool = null, lookT = 0;
let stepTxt = '';

// ---------- the depth tool: two files, downloaded once (the app keeps them; checked by SHA-256)
async function getFile(f, onp) {
  const a = app();
  if (a && a.modelStatus) {
    let s;
    for (;;) { s = JSON.parse(a.modelStatus(BASE + f.name, f.sha)); if (s.state === 'ready') break; if (s.state === 'error') throw new Error(s.err || 'download failed'); onp(s.got || 0); await sleep(350); }
    onp(f.size); const n = s.total, out = new Uint8Array(n), CH = 1 << 20;
    for (let off = 0; off < n; off += CH) { const b = atob(a.modelChunk(f.sha, off, CH)); if (!b.length) throw new Error('could not read the file'); for (let i = 0; i < b.length; i++) out[off + i] = b.charCodeAt(i); if ((off / CH) % 4 === 3) await sleep(0); }
    return out;
  }
  const r = await fetch(BASE + f.name); if (!r.ok) throw new Error('HTTP ' + r.status);     // in a browser (tests): straight from the repo
  const out = new Uint8Array(await r.arrayBuffer()); onp(f.size);
  if (G.crypto && crypto.subtle) { const h = [...new Uint8Array(await crypto.subtle.digest('SHA-256', out))].map(b => b.toString(16).padStart(2, '0')).join(''); if (h !== f.sha) throw new Error('the file did not check out'); }
  return out;
}
async function moduleUrl(text) {   // a Blob URL where the page may import one (it can't on some file pages), else a data URL
  const blob = t => URL.createObjectURL(new Blob([t], { type: 'text/javascript' }));
  try { const u = blob('export default 1;'), m = await import(/* webpackIgnore: true */ u); URL.revokeObjectURL(u); if (m.default === 1) return blob(text); } catch (e) { }
  return 'data:text/javascript;base64,' + btoa(unescape(encodeURIComponent(text)));
}
async function depthTool(say) {
  if (session) return session;
  if (!tool) tool = (async () => {
    const got = [0, 0], all = FILES[0].size + FILES[1].size;
    const tick = () => say(`Getting the portrait tool (first time only): ${Math.round((got[0] + got[1]) / 1e6)} of ${Math.round(all / 1e6)} MB`);
    const wasm = await getFile(FILES[0], n => { got[0] = n; tick(); });
    const model = await getFile(FILES[1], n => { got[1] = n; tick(); });
    say('Starting the portrait tool');
    const ort = G.ort; ort.env.logLevel = 'error'; ort.env.wasm.numThreads = 1; ort.env.wasm.proxy = false; ort.env.wasm.wasmBinary = wasm;
    // The glue works out paths from its own address; a blob: or data: address can't be a base, so give it the repo's
    // (nothing is fetched from there: the wasm is handed over above and one thread starts no workers)
    const glue = G.ORT_GLUE.split('import.meta.url').join(JSON.stringify(BASE + 'ort-wasm-simd-threaded.mjs'));
    ort.env.wasm.wasmPaths = { mjs: await moduleUrl(glue) };     // ONNX Runtime starts only once, so pick a way that loads first
    return session = await ort.InferenceSession.create(model, { executionProviders: ['wasm'], logSeverityLevel: 3 });
  })();
  try { return await tool; } catch (e) { tool = null; throw e; }
}

// ---------- photo in, face found
function load(file) {
  if (!file) return;
  const url = URL.createObjectURL(file), im = new Image();
  im.onload = () => {
    const k = Math.min(1, MAXPX / Math.max(im.naturalWidth, im.naturalHeight)), w = Math.max(16, Math.round(im.naturalWidth * k)), h = Math.max(16, Math.round(im.naturalHeight * k));
    const cv = el('canvas'); cv.width = w; cv.height = h; const c = cv.getContext('2d'); c.drawImage(im, 0, 0, w, h); URL.revokeObjectURL(url);
    photo = { cv, w, h, data: c.getImageData(0, 0, w, h).data }; result = null; base = null;
    findFace(); render();
  };
  im.onerror = () => { URL.revokeObjectURL(url); UI.toast('Could not open that photo'); };
  im.src = url;
}
const Z0 = { person: 1, pet: 0.7 };   // a pet's head is wide for its eye gap: start it bigger
function setEyes(ex, ey, d) { drag = null; eyes = { L: { x: ex - d / 2, y: ey }, R: { x: ex + d / 2, y: ey } }; view = { tilt: 0, zoom: Z0[subject], off: [0, 0] }; recrop(); }
function recrop() { crop = P.cropEyes(eyes.L, eyes.R, view); }
const MARK = 'Drag L onto the eye on the left of the screen and R onto the other. The photo turns so the eyes sit level.';
function findFace() {
  { const h = Math.min(photo.h, photo.w * 32 / 28) * 0.9, d = h / P.CROP.H; setEyes(photo.w / 2, photo.h / 2 - P.CROP.DY * d, d); }   // no face found: the middle of the photo
  faceSay = '';
  const a = app();
  if (!a || !a.faces) { faceSay = MARK; return; }
  let best = null;
  try {
    const k = Math.min(1, 640 / Math.max(photo.w, photo.h)), w = Math.max(2, Math.round(photo.w * k) & ~1), h = Math.max(2, Math.round(photo.h * k));
    const cv = el('canvas'); cv.width = w; cv.height = h; cv.getContext('2d').drawImage(photo.cv, 0, 0, w, h);
    const found = JSON.parse(a.faces(cv.toDataURL('image/jpeg', 0.9).split(',')[1]) || '[]');
    for (const f of found) if (f.c >= 0.3 && f.d > 4 && (!best || f.d * f.c > best.d * best.c)) best = f;
    if (best) { best = { x: best.x / k, y: best.y / k, d: best.d / k, n: found.length }; }
  } catch (e) { best = null; }
  if (!best) { faceSay = "I couldn't find a face. " + MARK; return; }
  setEyes(best.x, best.y, best.d);
  faceSay = best.n > 1 ? 'Found more than one face; I picked the biggest. If it is the wrong one, drag the L and R dots onto the right eyes.' : 'Found the face. If the L and R dots are off the eyes, drag them on.';
}

// ---------- the guide: the photo under the pendant shape, the face oval and two eye marks
let veil = null;
function veilCanvas() {
  if (veil) return veil;
  const m = P.inside(), cv = el('canvas'); cv.width = P.NX; cv.height = P.NY; const c = cv.getContext('2d'), id = c.createImageData(P.NX, P.NY);
  for (let k = 0; k < m.length; k++) { id.data[4 * k] = 20; id.data[4 * k + 1] = 26; id.data[4 * k + 2] = 22; id.data[4 * k + 3] = m[k] ? 0 : 170; }
  c.putImageData(id, 0, 0); return veil = cv;
}
function drawGuide() {
  const cv = $('#portraitView'); if (!cv || !photo) return;
  const cr = drag ? drag.c : crop, W = cv.width, H = cv.height, c = cv.getContext('2d'), s = W / cr.w;
  c.fillStyle = '#777'; c.fillRect(0, 0, W, H);
  c.save(); c.translate(W / 2, H / 2); c.scale(s, s); c.rotate(-(cr.a || 0)); c.translate(-(cr.x + cr.w / 2), -(cr.y + cr.h / 2));
  c.drawImage(photo.cv, 0, 0); c.restore();
  c.drawImage(veilCanvas(), 0, 0, W, H);
  const g = W / P.NX;
  c.lineWidth = Math.max(1.5, 2 * g * 2); c.setLineDash([6 * g * 2, 5 * g * 2]); c.strokeStyle = 'rgba(255,255,255,.9)';
  c.beginPath(); c.ellipse(280 * g, 360 * g, 125 * g, 165 * g, 0, 0, 2 * Math.PI); c.stroke(); c.setLineDash([]);
  const r = 9 * W / 280;   // the two eye dots, where the user put them
  for (const k of ['L', 'R']) {
    const q = P.toCrop(cr, eyes[k]), x = q.u * W, y = q.v * H;
    c.beginPath(); c.arc(x, y, r, 0, 2 * Math.PI); c.fillStyle = drag && drag.k === k ? 'rgba(255,200,60,.55)' : 'rgba(255,255,255,.25)'; c.fill();
    c.lineWidth = 2 * W / 280; c.strokeStyle = '#fff'; c.stroke(); c.beginPath(); c.arc(x, y, 1.6 * W / 280, 0, 2 * Math.PI); c.fillStyle = '#fff'; c.fill();
    c.font = `600 ${11 * W / 280}px sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineWidth = 3 * W / 280; c.strokeStyle = 'rgba(0,0,0,.6)';
    c.strokeText(k, x, y - r - 8 * W / 280); c.fillStyle = '#fff'; c.fillText(k, x, y - r - 8 * W / 280);
  }
}
function changed() { recrop(); result = null; base = null; drawGuide(); showResult(); syncSliders(); const k = $('#portraitLook'); if (k) k.replaceChildren(); }
function syncSliders() { const a = $('#portraitSize'), b = $('#portraitTilt'), t = $('#portraitTiltN');
  if (a) a.value = Math.round(100 / view.zoom); if (b) b.value = Math.round(view.tilt * 180 / Math.PI); if (t) t.textContent = tiltWords(); }
const tiltWords = () => { const d = Math.round(view.tilt * 180 / Math.PI); return d ? Math.abs(d) + '° ' + (d > 0 ? 'right' : 'left') : 'level'; };
function moveBy(dx, dy) { if (!crop || busy) return; const v = $('#portraitView'); view.off = [view.off[0] - dx / v.clientWidth * 28 / 32, view.off[1] - dy / v.clientHeight]; changed(); }
function zoomTo(z) { if (!crop || busy) return; view.zoom = Math.max(0.5, Math.min(2, z)); changed(); }
function hookGestures(cv) {
  const pts = new Map(); let pinch = null;
  const at = e => { const b = cv.getBoundingClientRect(); return { u: (e.clientX - b.left) / b.width, v: (e.clientY - b.top) / b.height, b }; };
  cv.addEventListener('pointerdown', e => {
    if (busy || !crop) return; cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (pts.size === 1) {   // on an eye dot (within a fingertip): drag that eye; anywhere else: move the photo
      const { u, v, b } = at(e); let k = null, best = 26;
      for (const n of ['L', 'R']) { const q = P.toCrop(crop, eyes[n]), dd = Math.hypot((q.u - u) * b.width, (q.v - v) * b.height); if (dd < best) { best = dd; k = n; } }
      drag = k ? { k, c: crop } : null; if (k) drawGuide();
    } else { if (drag) { drag = null; recrop(); drawGuide(); } const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), z: view.zoom }; }
  });
  cv.addEventListener('pointermove', e => {
    const p = pts.get(e.pointerId); if (!p) return; e.preventDefault();
    if (drag) { if (busy) { drag = null; return; } const { u, v } = at(e); eyes[drag.k] = P.toPhoto(drag.c, Math.max(0, Math.min(1, u)), Math.max(0, Math.min(1, v))); result = null; drawGuide(); return; }
    if (pts.size === 1) { moveBy(e.clientX - p[0], e.clientY - p[1]); pts.set(e.pointerId, [e.clientX, e.clientY]); return; }
    pts.set(e.pointerId, [e.clientX, e.clientY]); if (pinch) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (d > 10) zoomTo(pinch.z * pinch.d / d); }
  });
  const up = e => { pts.delete(e.pointerId); if (pts.size < 2) pinch = null;
    if (drag && !pts.size) { const c0 = drag.c; drag = null;
      if (P.toCrop(c0, eyes.R).u < P.toCrop(c0, eyes.L).u) eyes = { L: eyes.R, R: eyes.L };   // dots crossed over: keep L on the left, so the face stays upright
      faceSay = 'Eyes marked. The photo turned and sized to fit them.'; const fs = $('#portraitFace'); if (fs) fs.textContent = faceSay; changed(); } };   // kept in faceSay so a redraw (detail pick) keeps it
  cv.addEventListener('lostpointercapture', up);
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.style.touchAction = 'none';
}

// ---------- make it
async function make() {
  if (busy || !photo) return;
  const my = ++job; busy = true; result = null; render();
  const say = t => { stepTxt = t; const s = $('#portraitStep'); if (s) s.textContent = t; };
  const pause = () => sleep(30);
  try {
    say('Getting the photo ready'); await pause();
    const oh = Math.max(230, Math.min(720, Math.round(crop.h))), cr = P.cropRGBA(photo.data, photo.w, photo.h, crop, oh);
    const inp = P.inputs(cr.rgba, cr.w, cr.h), notes = P.photoNotes(inp.grey, P.NX, P.NY, crop.h / P.CROP.H);
    const s = await depthTool(say);
    const ort = G.ort, run = async x => { const out = await s.run({ [s.inputNames[0]]: new ort.Tensor('float32', x, [1, 3, P.DSIZE, P.DSIZE]) }); return out[s.outputNames[0]].data; };
    const g = p => { const q = P.toCrop(crop, p); return { x: q.u * P.NX, y: q.v * P.NY }; };
    const words = { read: 'Reading the depth of the face', depth: 'Shaping the face', detail: 'Adding the fine detail', solve: 'Building the relief', shape: 'Keeping the slopes pressable',
      finish: 'Rounding the face', smooth: 'Smoothing the last bits', find: 'Finding the lines, nostrils and outlines' };
    const near = { eyeL: 'the left eye', eyeR: 'the right eye', nose: 'the nose and mouth' };
    const step = async (w, n) => { say(w === 'close' ? 'Looking closer at ' + (near[n] || 'the face') : words[w] || 'Working'); await pause(); };
    const b = await P.prepare(cr.rgba, cr.w, cr.h, { L: g(eyes.L), R: g(eyes.R) }, run, { detail, pet: subject === 'pet', say: step });
    if (my !== job) return;
    const share = P.subjectShare(b.mask);
    if (share < 0.5) notes.push(subject === 'pet' ? 'The depth tool saw little of the animal in the shape. A photo with plain space behind works best.'
      : 'The depth tool saw little of a person in the oval. A photo with plain space behind the person works best.');
    base = b; base.notes = notes; build();
    say('');
  } catch (e) {
    if (my !== job) return;
    say(''); UI.toast('The portrait did not work: ' + (e && e.message ? e.message : 'something went wrong'));
    result = null; G.__portraitErr = String(e && e.message || e);
  } finally { if (my === job) { busy = false; render(); } }
}
// the fast part: the slider values on top of the slow part, then the clay picture
const LOOKS = [['smooth', 'Soften', 'Iron out small lumps'], ['depth', 'Depth', 'How far cheeks, brow, muzzle and fur stand out'], ['comb', 'Fur strokes', 'Fine fur lines combed the way the fur runs (pets)'], ['lines', 'Lines', 'Mouth, lid and nostril lines'], ['edges', 'Outlines', 'Jaw, lip and ear outlines'], ['marks', 'Light fur', 'Light patches of fur raised'], ['fur', 'Texture', 'Fur and hair strands from the photo'], ['pupils', 'Pupils', 'Pupil bowls with a shine bead'], ['outline', 'Head edge', 'Head and ears raised as one shape'], ['crisp', 'Clean edges', 'Smooth jagged steps along jaw, ear and head edges'], ['stripe', 'Stripe', 'A light stripe up the face, raised a little'], ['nose', 'Nose skin', 'Fine pebbled skin on the nose'], ['flat', 'Background', 'Flatten what is behind the head'], ['safe', 'Clay-safe', 'Fill grooves too thin for clay to reach']];
const autoLook = () => { const a = P.LOOK[subject], o = {}; for (const [k] of LOOKS) o[k] = Math.round((a[k] || 0) * 100); return o; };
function build() {
  if (!base) return; const v = look || autoLook(), f = { edge };
  const a0 = autoLook(); for (const [k] of LOOKS) f[k] = (v[k] ?? a0[k]) / 100;
  const r = P.features(base, f), T = C.template({ ptype: 'pendant', top: 'full' }, P5), d = new C.Doc(T, AMP);
  d.L.name = 'Portrait'; d.L.p.set(P.toLayer(r.H, T)); d.L.a.fill(1); d.touch();
  result = { d, art: C.toArt(d, 'portrait' + Date.now()), notes: base.notes };
}
function lookChanged() { clearTimeout(lookT); lookT = setTimeout(() => { build(); showResult(); }, 140); }
function renderLook() {
  const box = $('#portraitLook'); if (!box) return; box.replaceChildren();
  if (!base || busy) return;
  box.append(el('p', 'hint', 'Found by themselves. Slide to change; 0 turns one off.'));
  const v = look || autoLook();
  for (const [k, label, aria] of LOOKS) { if ((k === 'marks' || k === 'stripe' || k === 'nose') && subject !== 'pet') continue;
    const row = el('div', 'orow'), sl = el('input'); sl.type = 'range'; sl.min = 0; sl.max = k === 'depth' || k === 'stripe' ? 200 : 100; sl.step = 1; sl.value = v[k]; sl.id = 'portraitLook_' + k; sl.setAttribute('aria-label', aria);
    sl.oninput = () => { look = Object.assign({}, look || autoLook(), { [k]: +sl.value }); lookChanged(); };
    const lb = el('label', '', label); lb.style.minWidth = '64px'; row.append(lb, sl); row.style.cssText = 'display:flex;gap:10px;align-items:center;margin:6px 0'; sl.style.flex = '1'; box.append(row); }
  const rs = el('div', 'chips'); rs.style.cssText = 'display:flex;gap:6px;justify-content:center;margin:2px 0 8px';
  const b = el('button', 'chip', 'Back to auto'); b.id = 'portraitAuto'; b.onclick = () => { look = null; build(); renderLook(); showResult(); }; rs.append(b); box.append(rs);
}
function showResult() {
  const box = $('#portraitResult'); if (!box) return; box.replaceChildren();
  if (!result) return;
  const { d } = result, cv = el('canvas'); cv.width = d.w; cv.height = d.h; cv.id = 'portraitShade';
  cv.style.cssText = 'width:100%;max-width:280px;display:block;margin:10px auto 4px;';
  const c = cv.getContext('2d'), img = c.createImageData(d.w, d.h); d.flat([0, 0, d.w, d.h]); C.shade(d, img, [0, 0, d.w, d.h], { tint: false }); c.putImageData(img, 0, 0);
  box.append(cv, el('p', 'hint ctr', 'Clay look, lit from the top left. ' + (subject === 'pet' ? 'Head' : 'Face') + ' 1.6 mm high from the plain back. Print with 0.02 mm layers for the fine lines.'));
  for (const n of result.notes) box.append(el('p', 'hint warn', n));
  const use = el('button', 'big', 'Use this portrait'); use.id = 'portraitUse';
  use.onclick = () => { UI.useArt(result.art, { amp: AMP }); close(); UI.toast('The portrait is the design now. Undo brings the old one back'); };
  const again = el('button', 'big ghost', 'Change the crop'); again.onclick = () => { result = null; render(); $('#portraitView').scrollIntoView({ behavior: 'smooth', block: 'center' }); };
  box.append(use, again);
}
function close() { job++; busy = false; drag = null; photo = null; crop = null; result = null; base = null; const c = $('#portraitCard'); if (c) c.classList.remove('on'); render(); }

// ---------- screen
function render() {
  const host = $('#portraitCard'); if (!host) return;
  host.replaceChildren();
  const top = el('div', 'eqbar'); top.style.margin = '0';
  top.append(el('h2', '', 'Portrait from a photo')); top.append(el('div', 'sp'));
  const x = el('button', 'chip', 'Close'); x.onclick = close; top.append(x); host.append(top);
  host.append(el('p', 'hint', 'The photo stays on this phone. Never saved, never sent. Only the relief is kept.'));
  const inp = el('input'); inp.type = 'file'; inp.accept = 'image/*'; inp.style.display = 'none'; inp.id = 'portraitFile';
  inp.onchange = () => { load(inp.files && inp.files[0]); inp.value = ''; };
  const pick = el('button', photo ? 'big ghost' : 'big', photo ? 'Pick another photo' : 'Take or pick a photo'); pick.id = 'portraitPick'; pick.onclick = () => inp.click(); pick.disabled = busy;
  host.append(inp);
  if (!photo) { host.append(el('p', 'hint', 'Best: one face looking at the camera, lit evenly, plain space behind. A person or a pet.'), pick); return; }
  const cv = el('canvas'); cv.id = 'portraitView'; const dpr = Math.min(2, G.devicePixelRatio || 1); cv.width = GW * dpr; cv.height = GH * dpr;
  cv.style.cssText = `width:100%;max-width:${GW}px;aspect-ratio:${GW}/${GH};display:block;margin:10px auto 4px;border-radius:14px;`;
  cv.setAttribute('aria-label', 'The photo under the pendant shape. Drag the L and R dots onto the eyes, drag the photo to move it, pinch to size.');
  hookGestures(cv); host.append(cv);
  const fs = el('p', 'hint ctr'); fs.id = 'portraitFace'; fs.textContent = faceSay; host.append(fs);
  const slider = (id, label, min, max, val, aria, on, tail) => {
    const row = el('div', 'orow'), sl = el('input'); sl.type = 'range'; sl.min = min; sl.max = max; sl.step = 1; sl.value = val; sl.id = id; sl.setAttribute('aria-label', aria);
    sl.oninput = () => on(+sl.value); sl.disabled = busy; const lb = el('label', '', label); lb.style.minWidth = '64px';
    row.append(lb, sl); if (tail) row.append(tail); row.style.cssText = 'display:flex;gap:10px;align-items:center;margin:6px 0'; sl.style.flex = '1'; host.append(row);
  };
  slider('portraitSize', 'Face size', 50, 200, Math.round(100 / view.zoom), 'Face size', v => zoomTo(100 / v));
  const tn = el('span', 'hint', tiltWords()); tn.id = 'portraitTiltN'; tn.style.cssText = 'min-width:54px;text-align:right;margin:0';
  slider('portraitTilt', 'Head tilt', -30, 30, Math.round(view.tilt * 180 / Math.PI), 'Head tilt in degrees', v => { if (busy) return; view.tilt = v * Math.PI / 180; changed(); }, tn);
  const fix = el('div', 'chips'); fix.style.cssText = 'display:flex;gap:6px;justify-content:center;flex-wrap:wrap;margin:2px 0 8px';
  const chip = (t, f) => { const b = el('button', 'chip', t); b.disabled = busy; b.onclick = f; fix.append(b); return b; };
  chip('Turn photo 90°', () => { const m = { x: (eyes.L.x + eyes.R.x) / 2, y: (eyes.L.y + eyes.R.y) / 2 }, r = p => ({ x: m.x - (p.y - m.y), y: m.y + (p.x - m.x) });
    eyes = { L: r(eyes.L), R: r(eyes.R) }; changed(); }).id = 'portraitTurn';
  chip('Dots to the middle', () => {   // dots lost off screen: put them where eyes sit in the oval now, the view stays as it is
    const eu = 0.5 / P.CROP.H * 32 / 28 / view.zoom, ev = 0.5 - P.CROP.DY / P.CROP.H / view.zoom;
    eyes = { L: P.toPhoto(crop, 0.5 - eu, ev), R: P.toPhoto(crop, 0.5 + eu, ev) }; view = { tilt: 0, zoom: view.zoom, off: [0, 0] }; changed(); }).id = 'portraitDots';
  chip('Reset', () => { view = { tilt: 0, zoom: Z0[subject], off: [0, 0] }; changed(); }).id = 'portraitReset';
  host.append(fix);
  const dr = el('div', 'chips'); dr.style.cssText = 'display:flex;gap:6px;justify-content:center;align-items:center;flex-wrap:wrap;margin:2px 0 8px';
  dr.append(el('span', 'hint', 'Detail'));
  for (const [t, v] of [['Smooth', 1], ['More', 1.4], ['Most', 1.8]]) { const b = el('button', 'chip' + (detail === v ? ' on' : ''), t); b.disabled = busy; b.dataset.detail = v;
    b.setAttribute('aria-pressed', detail === v ? 'true' : 'false'); b.onclick = () => { detail = v; result = null; base = null; render(); }; dr.append(b); }
  host.append(dr);
  const pick2 = (label, opts, cur, set, idp) => { const r = el('div', 'chips'); r.style.cssText = dr.style.cssText; r.append(el('span', 'hint', label));
    for (const [t, v] of opts) { const b = el('button', 'chip' + (cur === v ? ' on' : ''), t); b.disabled = busy; b.id = idp + v; b.setAttribute('aria-pressed', cur === v ? 'true' : 'false'); b.onclick = () => set(v); r.append(b); }
    host.append(r); };
  pick2('Who', [['A person', 'person'], ['A pet', 'pet']], subject, v => { if (v === subject) return; subject = v; look = null; result = null; base = null;
    if (crop && !busy && view.zoom === Z0[v === 'pet' ? 'person' : 'pet']) zoomTo(Z0[v]); render(); }, 'portraitWho_');
  pick2('Edge', [['Plain', 'plain'], ['Border', 'border']], edge, v => { if (v === edge) return; edge = v; if (base) build(); render(); }, 'portraitEdge_');
  const go = el('button', 'big', busy ? 'Working…' : result ? 'Make it again' : 'Make portrait'); go.id = 'portraitGo'; go.disabled = busy; go.onclick = make;
  const step = el('p', 'hint ctr'); step.id = 'portraitStep'; step.textContent = busy ? stepTxt : '';
  step.setAttribute('aria-live', 'polite');
  const res = el('div'); res.id = 'portraitResult'; const lk = el('div'); lk.id = 'portraitLook';
  host.append(go, step, res, lk, pick);
  drawGuide(); showResult(); renderLook();
}
function openPortrait() {
  const c = $('#portraitCard'); c.classList.add('on'); $('#photoPick').classList.remove('on'); render();
  c.scrollIntoView({ behavior: 'smooth', block: 'start' });
  if (!photo) { const f = $('#portraitFile'); if (f) f.click(); }
}
function openTrace() {
  $('#photoPick').classList.remove('on');
  const c = $('#traceCard'); c.classList.add('on');
  const d = c.querySelector('details'); if (d) d.open = true;
  const f = $('#traceFile'); if (f) f.click();
  c.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
function renderPick() {
  const host = $('#photoPick'); if (!host) return; host.replaceChildren();
  host.append(el('h2', '', 'What is in the photo?'));
  const g = el('div', 'pick2');
  const a = el('button', 'opt'); a.id = 'pickPerson'; a.append(el('b', '', 'A person or a pet'), el('small', '', 'Raised portrait, like a coin')); a.onclick = openPortrait;
  const b = el('button', 'opt'); b.id = 'pickLines'; b.append(el('b', '', 'Lines from a drawing'), el('small', '', 'Trace outlines or bands')); b.onclick = openTrace;
  g.append(a, b); host.append(g);
  host.append(el('p', 'hint', 'The photo stays on this phone. Never saved, never sent.'));
}
renderPick(); render();
const tile = $('#fromPhoto');
if (tile) tile.onclick = () => {
  const p = $('#photoPick'); p.classList.add('on'); p.scrollIntoView({ behavior: 'smooth', block: 'start' });
};
G.MouldPortrait = { open: openPortrait, state: () => ({ photo: !!photo, crop, busy, result: !!result, subject, edge, look: look || autoLook(), err: G.__portraitErr || '' }) };
})(typeof window !== 'undefined' ? window : globalThis);
