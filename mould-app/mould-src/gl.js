/* Tiny WebGL viewer: one lit mesh, orbit with one finger, zoom with two. */
(function (G) {
'use strict';
const VS = `attribute vec3 p; attribute vec3 n; uniform mat4 mvp; varying vec3 vn; varying float vz;
void main(){ vn = n; vz = p.z; gl_Position = mvp * vec4(p, 1.0); }`;
const FS = `precision mediump float; varying vec3 vn; varying float vz; uniform vec3 col; uniform vec3 eye; uniform float rake;
void main(){ vec3 N = normalize(vn); if (!gl_FrontFacing) N = -N;
  vec3 L1 = normalize(mix(vec3(-0.4, -0.5, 0.9), vec3(-0.9, 0.55, 0.42), rake)), L2 = normalize(vec3(0.7, 0.6, 0.35));
  float d = max(dot(N, L1), 0.0) * 0.75 + max(dot(N, L2), 0.0) * 0.3;
  vec3 V = normalize(eye); vec3 Hh = normalize(L1 + V); float s = pow(max(dot(N, Hh), 0.0), 40.0) * 0.25;
  float rim = pow(1.0 - max(dot(N, V), 0.0), 3.0) * 0.18;
  gl_FragColor = vec4(col * (0.32 - 0.1 * rake + d) + vec3((s + rim) * (1.0 - 0.6 * rake)), 1.0); }`;

function mat4mul(a, b) { const o = new Float32Array(16); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + j] * b[i * 4 + k]; o[i * 4 + j] = s; } return o; }
function persp(f, asp, n, fa) { const t = 1 / Math.tan(f / 2); return new Float32Array([t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (fa + n) / (n - fa), -1, 0, 0, 2 * fa * n / (n - fa), 0]); }
function lookAt(e, c, u) {
  let z = [e[0] - c[0], e[1] - c[1], e[2] - c[2]]; let l = Math.hypot(...z); z = z.map(v => v / l);
  let x = [u[1] * z[2] - u[2] * z[1], u[2] * z[0] - u[0] * z[2], u[0] * z[1] - u[1] * z[0]]; l = Math.hypot(...x); x = x.map(v => v / l);
  const y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
  const d = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -d(x, e), -d(y, e), -d(z, e), 1]);
}

function normals(pos, idx) {
  const n = new Float32Array(pos.length);
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2];
    const vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (const v of [a, b, c]) { n[v] += nx; n[v + 1] += ny; n[v + 2] += nz; }
  }
  return n;
}

class Viewer {
  constructor(canvas) {
    this.c = canvas;
    const gl = this.gl = canvas.getContext('webgl', { antialias: true, alpha: true, preserveDrawingBuffer: true });
    if (!gl) { this.dead = true; return; }
    gl.getExtension('OES_element_index_uint');
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; };
    const p = this.prog = gl.createProgram();
    gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(p);
    this.loc = { p: gl.getAttribLocation(p, 'p'), n: gl.getAttribLocation(p, 'n'), mvp: gl.getUniformLocation(p, 'mvp'), col: gl.getUniformLocation(p, 'col'), eye: gl.getUniformLocation(p, 'eye'), rake: gl.getUniformLocation(p, 'rake') };
    this.bp = gl.createBuffer(); this.bn = gl.createBuffer(); this.bi = gl.createBuffer(); this.count = 0;
    this.yaw = -0.5; this.pitch = 0.75; this.zoom = 1; this.col = [0.95, 0.85, 0.7];
    this.ptrs = new Map();
    canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); this.ptrs.set(e.pointerId, [e.clientX, e.clientY]); this.pinch = null; });
    canvas.addEventListener('pointermove', e => {
      if (!this.ptrs.has(e.pointerId)) return;
      const old = this.ptrs.get(e.pointerId); this.ptrs.set(e.pointerId, [e.clientX, e.clientY]);
      if (this.ptrs.size === 1) { this.yaw -= (e.clientX - old[0]) * 0.01; this.pitch = Math.max(0.05, Math.min(1.5, this.pitch + (e.clientY - old[1]) * 0.01)); }
      else if (this.ptrs.size === 2) {
        const [a, b] = [...this.ptrs.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (this.pinch) this.zoom = Math.max(0.3, Math.min(4, this.zoom * this.pinch / d));
        this.pinch = d;
      }
      this.draw();
    });
    const up = e => { this.ptrs.delete(e.pointerId); this.pinch = null; };
    canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('wheel', e => { e.preventDefault(); this.zoom = Math.max(0.3, Math.min(4, this.zoom * Math.exp(e.deltaY * 0.001))); this.draw(); }, { passive: false });
    canvas.addEventListener('dblclick', () => this.reset());
    new ResizeObserver(() => this.draw()).observe(canvas);
  }
  reset() { this.yaw = -0.5; this.pitch = 0.75; this.zoom = 1; this.draw(); }
  set(mesh, col) {
    if (this.dead) return;
    const gl = this.gl, list = Array.isArray(mesh) ? mesh : [[mesh, col]];
    let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (const [m] of list) for (let i = 0; i < m.pos.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], m.pos[i + k]); hi[k] = Math.max(hi[k], m.pos[i + k]); }
    this.ctr = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2];
    this.rad = Math.max(1e-3, Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2);
    (this.parts || []).forEach(p => { gl.deleteBuffer(p.bp); gl.deleteBuffer(p.bn); gl.deleteBuffer(p.bi); });
    this.parts = list.map(([m, c]) => {
      const bp = gl.createBuffer(), bn = gl.createBuffer(), bi = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, bp); gl.bufferData(gl.ARRAY_BUFFER, m.pos, gl.STATIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, bn); gl.bufferData(gl.ARRAY_BUFFER, normals(m.pos, m.idx), gl.STATIC_DRAW);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, bi); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.idx, gl.STATIC_DRAW);
      return { bp, bn, bi, n: m.idx.length, col: c };
    });
    this.count = this.parts.reduce((a, p) => a + p.n, 0); this.draw();
  }
  draw() {
    if (this.dead || this.raf) return;
    this.raf = requestAnimationFrame(() => { this.raf = 0; this.render(); });
  }
  render() {
    const gl = this.gl, c = this.c, dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round(c.clientWidth * dpr)), h = Math.max(1, Math.round(c.clientHeight * dpr));
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    if (!this.count) return;
    gl.enable(gl.DEPTH_TEST);
    const dist = this.rad * 2.6 * this.zoom, cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    const eyeDir = [Math.sin(this.yaw) * sp, -Math.cos(this.yaw) * sp, cp];
    const eye = [this.ctr[0] + eyeDir[0] * dist, this.ctr[1] + eyeDir[1] * dist, this.ctr[2] + eyeDir[2] * dist];
    const mvp = mat4mul(persp(0.7, w / h, dist * 0.05, dist * 4), lookAt(eye, this.ctr, [0, 0, 1]));
    gl.useProgram(this.prog); gl.uniform1f(this.loc.rake, this.rake || 0);
    gl.uniformMatrix4fv(this.loc.mvp, false, mvp); gl.uniform3fv(this.loc.eye, eyeDir);
    for (const p of this.parts) {
      gl.uniform3fv(this.loc.col, p.col);
      gl.bindBuffer(gl.ARRAY_BUFFER, p.bp); gl.enableVertexAttribArray(this.loc.p); gl.vertexAttribPointer(this.loc.p, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, p.bn); gl.enableVertexAttribArray(this.loc.n); gl.vertexAttribPointer(this.loc.n, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, p.bi); gl.drawElements(gl.TRIANGLES, p.n, gl.UNSIGNED_INT, 0);
    }
  }
}

// piece mesh: heightmap top over cells that touch the form, plus its flat back
function pieceMesh(hm) {
  const { H, nx, ny, px } = hm, pos = [], idx = [], map = new Int32Array(nx * ny).fill(-1), mapB = new Int32Array(nx * ny).fill(-1);
  const v = (i, j) => { const k = i * nx + j; if (map[k] < 0) { map[k] = pos.length / 3; pos.push(j * px, i * px, H[k]); } return map[k]; };
  const vb = (i, j) => { const k = i * nx + j; if (H[k] <= 0) return v(i, j); if (mapB[k] < 0) { mapB[k] = pos.length / 3; pos.push(j * px, i * px, 0); } return mapB[k]; };
  for (let i = 0; i < ny - 1; i++) for (let j = 0; j < nx - 1; j++) {
    const a = i * nx + j; if (H[a] <= 0 && H[a + 1] <= 0 && H[a + nx] <= 0 && H[a + nx + 1] <= 0) continue;
    idx.push(v(i, j), v(i, j + 1), v(i + 1, j + 1), v(i, j), v(i + 1, j + 1), v(i + 1, j));
    idx.push(vb(i, j), vb(i + 1, j + 1), vb(i, j + 1), vb(i, j), vb(i + 1, j), vb(i + 1, j + 1));
  }
  return { pos: new Float32Array(pos), idx: new Uint32Array(idx) };
}

// v5 die: 35 x 41.5 x 24 block with a 28.2 x 33.1 x 8.4 face pocket on top (pocket centred)
function box(x0, y0, z0, w, h, d) {
  const P = [], I = [], X = [x0, x0 + w], Y = [y0, y0 + h], Z = [z0, z0 + d], v = (i, j, k) => [X[i], Y[j], Z[k]];
  const q = (a, b, c, e) => { const k = P.length / 3; P.push(...a, ...b, ...c, ...e); I.push(k, k + 1, k + 2, k, k + 2, k + 3); };
  q(v(0, 0, 0), v(0, 1, 0), v(1, 1, 0), v(1, 0, 0)); q(v(0, 0, 1), v(1, 0, 1), v(1, 1, 1), v(0, 1, 1)); q(v(0, 0, 0), v(1, 0, 0), v(1, 0, 1), v(0, 0, 1));
  q(v(1, 1, 0), v(0, 1, 0), v(0, 1, 1), v(1, 1, 1)); q(v(1, 0, 0), v(1, 1, 0), v(1, 1, 1), v(1, 0, 1)); q(v(0, 1, 0), v(0, 0, 0), v(0, 0, 1), v(0, 1, 1));
  return { pos: new Float32Array(P), idx: new Uint32Array(I) };
}
function merge(list) {
  let n = 0, m = 0; for (const a of list) { n += a.pos.length; m += a.idx.length; }
  const pos = new Float32Array(n), idx = new Uint32Array(m); let o = 0, oi = 0;
  for (const a of list) { pos.set(a.pos, o); for (let i = 0; i < a.idx.length; i++) idx[oi + i] = a.idx[i] + o / 3; o += a.pos.length; oi += a.idx.length; }
  return { pos, idx };
}
function dieMesh(W, L, H, pw, pl, pd) {
  const x0 = -W / 2, y0 = -L / 2, a = -pw / 2, b = -pl / 2;
  return merge([box(x0, y0, 0, W, L, H - pd), box(x0, y0, H - pd, a - x0, L, pd), box(-a, y0, H - pd, a - x0, L, pd),
    box(a, y0, H - pd, pw, b - y0, pd), box(a, -b, H - pd, pw, b - y0, pd)]);
}
function shift(m, dx, dy, dz) { const p = Float32Array.from(m.pos); for (let i = 0; i < p.length; i += 3) { p[i] += dx; p[i + 1] += dy; p[i + 2] += dz; } return { pos: p, idx: m.idx }; }

G.MouldGL = { Viewer, pieceMesh, dieMesh, shift };
})(window);
