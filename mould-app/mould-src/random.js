/* Random formula generator: ~30 families, each with random whole numbers and reals,
   so the pool is effectively endless. Uses crypto randomness. */
(function (G) {
'use strict';
const u32 = () => { const a = new Uint32Array(1); (G.crypto || crypto).getRandomValues(a); return a[0] / 4294967296; };
const R = (lo, hi) => lo + (hi - lo) * u32();
const I = (lo, hi) => Math.floor(R(lo, hi + 1));
const pick = a => a[Math.floor(u32() * a.length)];
const f = (v, d = 2) => { const s = (+v.toFixed(d)).toString(); return s; };
const gcd = (a, b) => b ? gcd(b, a % b) : Math.abs(a);
const sgn = () => u32() < 0.5 ? '+' : '-';
const trig = () => pick(['sin', 'cos']);
const TP = 2 * Math.PI;

// each family returns [text, params, domain?]
const FAM = [
  [6, () => { const k = I(3, 12); return ['r = a + b cos(' + k + ' theta)', { a: f(R(0.2, 1.5)), b: 1 }]; }],
  [5, () => { const k = I(2, 9); return ['r = a*cos(' + k + ' theta)', { a: 1 }]; }],
  [4, () => { const n = I(1, 9), d = I(2, 7); if (gcd(n, d) !== 1) return null;
    return ['r = cos(' + n + '/' + d + ' theta)', {}, { theta: [0, f(TP * d * (n * d % 2 ? 1 : 2), 3)] }]; }],
  [5, () => { const k1 = I(2, 10), k2 = I(2, 14); return ['r = 2 + ' + f(R(0.3, 1)) + ' ' + trig() + '(' + k1 + ' theta) ' + sgn() + ' ' + f(R(0.2, 0.8)) + ' cos(' + k2 + ' theta)', {}]; }],
  [3, () => ['r = exp(sin(theta)) - ' + f(R(1, 3)) + ' cos(' + I(2, 6) + ' theta) + sin((2 theta - pi)/24)^5', {}, { theta: [0, f(TP * I(1, 3), 3)] }]],
  [5, () => { const m = I(3, 12), n1 = f(R(0.3, 8)), n2 = f(R(0.3, 6)), n3 = f(R(0.3, 6));
    return ['r = (abs(cos(' + m + ' theta/4))^' + n2 + ' + abs(sin(' + m + ' theta/4))^' + n3 + ')^(-1/' + n1 + ')', {}]; }],
  [6, () => { const Rr = I(3, 11), r = I(1, Rr - 1); if (gcd(Rr, r) !== 1) return null; const d = f(R(0.3, r + 1.5)), k = Rr - r;
    return ['x = ' + k + ' cos(t) + ' + d + ' cos(' + f(k / r, 4) + ' t), y = ' + k + ' sin(t) - ' + d + ' sin(' + f(k / r, 4) + ' t)', {}, { t: [0, f(TP * r, 4)] }]; }],
  [5, () => { const Rr = I(2, 9), r = I(1, 6); if (gcd(Rr, r) !== 1) return null; const d = f(R(0.3, r + 1)), k = Rr + r;
    return ['x = ' + k + ' cos(t) - ' + d + ' cos(' + f(k / r, 4) + ' t), y = ' + k + ' sin(t) - ' + d + ' sin(' + f(k / r, 4) + ' t)', {}, { t: [0, f(TP * r, 4)] }]; }],
  [5, () => { const a = I(1, 7), b = I(1, 7); if (a === b || gcd(a, b) !== 1) return null;
    return ['x = sin(' + a + ' t + ' + f(R(0, 1.6)) + '), y = sin(' + b + ' t)', {}]; }],
  [6, () => { const s = I(3, 9), j = I(1, 3), k = 1 + s * j, m = pick([1 - s, 1 - 2 * s, 1 + 2 * s]);
    const A = f(R(0.25, 0.7)), B = f(R(0.1, 0.45));
    return ['x = cos(t) + ' + A + ' cos(' + k + ' t) + ' + B + ' cos(' + m + ' t), y = sin(t) + ' + A + ' sin(' + k + ' t) + ' + B + ' sin(' + m + ' t)', {}]; }],
  [3, () => ['x = 16 sin(t)^3, y = 13 cos(t) - ' + f(R(3, 6)) + ' cos(2t) - ' + f(R(1, 3)) + ' cos(3t) - cos(4t)', {}]],
  [3, () => { const k = I(2, 8); return ['x = cos(t) (1 + ' + f(R(0.1, 0.5)) + ' cos(' + k + ' t)), y = sin(t) (1 + ' + f(R(0.1, 0.5)) + ' cos(' + k + ' t))', {}]; }],
  [3, () => { const turns = I(2, 5); return ['r = theta + ' + f(R(0.5, 3)) + ' sin(' + I(3, 9) + ' theta)', {}, { theta: [0, f(TP * turns, 3)] }]; }],
  [2, () => ['r = exp(' + f(R(0.08, 0.2)) + ' theta)', {}, { theta: [0, f(TP * I(2, 4), 3)] }]],
  [3, () => { const k = I(3, 8); return ['r = 1 + ' + f(R(0.05, 0.3)) + ' cos(' + k + ' theta) + ' + f(R(0.02, 0.15)) + ' cos(' + (2 * k) + ' theta)', {}]; }],
  [2, () => { const n = I(5, 12), k = I(2, Math.floor((n - 1) / 2)); if (gcd(n, k) !== 1) return null;
    return ['r = cos(pi/' + n + ') / cos(mod(theta, 2pi/' + n + ') - pi/' + n + ')', {}]; }],
  [3, () => ['x = sin(t) (exp(cos(t)) - 2 cos(' + I(3, 6) + ' t) - sin(t/12)^5), y = cos(t) (exp(cos(t)) - 2 cos(' + I(3, 6) + ' t) - sin(t/12)^5)', {}, { t: [0, f(TP * 2, 3)] }]],
  [4, () => { const p = f(R(0.6, 5)); return ['abs(x)^' + p + ' + abs(y)^' + p + ' = r^' + p, { r: 3 }, { x: [-4, 4], y: [-4, 4] }]; }],
  [3, () => { const c = f(R(0.8, 1.2)); return ['(x^2 + y^2)^2 - 2 (x^2 - y^2) = ' + c, {}, { x: [-2, 2], y: [-2, 2] }]; }],
  [3, () => { const n = I(3, 7); return ['(x^2 + y^2)^' + f((n + 1) / 2, 2) + ' = ' + f(R(0.6, 1.4)) + ' (x^2 + y^2) * cos(' + n + ' atan2(y, x))^2 + 0.05', {}, { x: [-1.6, 1.6], y: [-1.6, 1.6] }]; }],
  [3, () => { const a = I(1, 3), b = I(1, 3); return [trig() + '(' + a + ' x) + ' + trig() + '(' + b + ' y) = ' + f(R(-0.6, 0.6)), {}, { x: [-6, 6], y: [-6, 6] }]; }],
  [2, () => ['x^2 + y^2 + ' + f(R(0.5, 2)) + ' sin(' + I(2, 4) + ' x) sin(' + I(2, 4) + ' y) = ' + I(4, 9), {}, { x: [-4, 4], y: [-4, 4] }]],
  [2, () => ['y^2 = x^3 - ' + f(R(1, 3)) + ' x + ' + f(R(-0.5, 1)), {}, { x: [-3, 3], y: [-3, 3] }]],
  [5, () => ['z = a sin(' + f(R(0.5, 2)) + ' x) cos(' + f(R(0.5, 2)) + ' y)', { a: 1 }]],
  [4, () => ['z = cos(' + f(R(1, 4)) + ' sqrt(x^2 + y^2)) exp(-(x^2 + y^2)/' + I(8, 30) + ')', {}]],
  [3, () => ['z = sin(x) + sin(' + f(R(0.5, 1.5)) + ' y) + ' + f(R(0.2, 0.8)) + ' sin(x + y)', {}]],
  [3, () => { const k = I(3, 8); return ['z = (1 + ' + f(R(0.2, 0.6)) + ' cos(' + k + ' atan2(y, x))) - sqrt(x^2 + y^2)/4', {}]; }],
  [2, () => ['z = abs(sin(' + f(R(0.5, 1.5)) + ' x) cos(' + f(R(0.5, 1.5)) + ' y))^' + f(R(0.3, 1)), {}]],
  [2, () => ['y = sin(' + I(1, 4) + ' x) + ' + f(R(0.2, 0.7)) + ' sin(' + I(5, 11) + ' x)', {}, { x: [-6, 6] }]],
  [2, () => ['y = sin(x) / x * ' + f(R(2, 6)), {}, { x: [-15, 15] }]],
  // Dec 20 additions (his picks from the mockup sheet): line patterns that fill the whole pendant front
  [4, () => { const n = I(1, 6), m = I(1, 6); if (n === m) return null;      // Chladni plate
    return ['cos(' + n + ' x) cos(' + m + ' y) ' + sgn() + ' cos(' + m + ' x) cos(' + n + ' y) = 0', {}, { x: [-3.1416, 3.1416], y: [-3.1416, 3.1416] }]; }],
  [3, () => { const k = f(R(3.5, 6.5)), d = f(R(0.6, 1.5));               // two-stone ripples
    return ['cos(' + k + ' sqrt((x - ' + d + ')^2 + y^2)) + cos(' + k + ' sqrt((x + ' + d + ')^2 + y^2)) = ' + f(R(-0.4, 0.4)), {}, { x: [-4, 4], y: [-4, 4] }]; }],
  [3, () => { const N = pick([5, 5, 7]), L = f(R(N === 7 ? 10 : 11, N === 7 ? 13 : 16), 1);   // quasicrystal: N plane waves
    const w = []; for (let j = 0; j < N; j++) { const a = TP * j / N; w.push('cos(' + f(Math.cos(a), 3) + ' x ' + (Math.sin(a) < 0 ? '- ' : '+ ') + f(Math.abs(Math.sin(a)), 3) + ' y)'); }
    return [w.join(' + ') + ' = ' + f(R(-0.4, 0.5)), {}, { x: [-L, L], y: [-L, L] }]; }],
  [3, () => { const L = f(R(9, 14), 1);                                   // hex weave
    return ['cos(x) + cos(0.5 x + 0.866 y) + cos(0.5 x - 0.866 y) = ' + f(R(-1.1, -0.8)), {}, { x: [-L, L], y: [-L, L] }]; }],
  [3, () => { const L = f(R(2.5, 4), 1), sd = f(R(0, 50), 1);              // Truchet arcs (random tile flips)
    const s = 'floor(2 mod(sin(12.99 floor(x) + 78.23 floor(y) + ' + sd + ') 437.5, 1))', u = 'abs(' + s + ' - mod(x, 1))';
    return ['min(sqrt(' + u + '^2 + mod(y, 1)^2), sqrt((1 - ' + u + ')^2 + (1 - mod(y, 1))^2)) = 0.5', {}, { x: [-L, L], y: [-L, L] }]; }],
  [3, () => { const k = I(4, 7), e = f(R(0.4, 0.8));                         // inversion grid (kept light: the middle crowds)
    return ['sin(' + k + ' x / (x^2 + y^2 + ' + e + ')) sin(' + k + ' y / (x^2 + y^2 + ' + e + ')) = 0', {}, { x: [-3, 3], y: [-3, 3] }]; }],
  [3, () => { const a = f(R(1, 1.8));                                       // hyperbola grid (z^2 chessboard)
    return ['sin(' + a + ' (x^2 - y^2)) sin(' + f(2 * a) + ' x y) = 0', {}, { x: [-3, 3], y: [-3, 3] }]; }],
  [3, () => { const n = I(3, 5), k = f(R(1, 1.8));                           // two-pole web (kept light)
    return ['sin(' + n + ' atan2(2 y, x^2 + y^2 - 1)) sin(' + k + ' ln(((x - 1)^2 + y^2 + 0.05) / ((x + 1)^2 + y^2 + 0.05))) = 0', {}, { x: [-3, 3], y: [-3, 3] }]; }],
  [3, () => { const [p, q] = pick([[3, 5], [5, 8], [5, 8], [8, 13]]), t = R(0.4, 0.6);   // sunflower spirals (kept light)
    return ['sin(' + p + ' atan2(y, x) - ' + f(p * t) + ' sqrt(x^2 + y^2)) sin(' + q + ' atan2(y, x) + ' + f(q * t) + ' sqrt(x^2 + y^2)) = 0', {}, { x: [-3, 3], y: [-3, 3] }]; }],
  [3, () => ['sin(' + I(6, 10) + ' (sqrt(x^2 + y^2) + ' + f(R(0.06, 0.15)) + ' sin(' + I(5, 9) + ' atan2(y, x)))) = 0', {}, { x: [-3.2, 3.2], y: [-3.2, 3.2] }]],   // guilloche rings
  [3, () => { const k = f(R(4.5, 7)), d = f(R(0.4, 1));                     // moire rings
    return ['sin(' + k + ' sqrt((x - ' + d + ')^2 + y^2)) sin(' + k + ' sqrt((x + ' + d + ')^2 + y^2)) = 0', {}, { x: [-3, 3], y: [-3, 3] }]; }],
  [3, () => ['sin(' + f(R(2.5, 4)) + ' atanh(min(sqrt(x^2 + y^2), 0.95))) sin(' + I(4, 8) + ' atan2(y, x)) = 0', {}, { x: [-1, 1], y: [-1, 1] }]],   // disc web
  [3, () => { const L = f(R(7, 11), 1);                                     // star lattice
    return ['sin(x) sin(0.5 x + 0.866 y) sin(0.5 x - 0.866 y) = 0', {}, { x: [-L, L], y: [-L, L] }]; }],
];
const TOTAL = FAM.reduce((s, [w]) => s + w, 0);

// pattern style of a formula: its text with the numbers taken out, so "r = a*cos(5 theta)" and "r = a*cos(7 theta)" match
const sig = t => String(t || '').replace(/\s+/g, '').replace(/-?\d+(\.\d+)?/g, '#');
let skip = null;                          // set by Make: styles whose pressed pieces stuck or tore
function randomFormula() {
  for (let tries = 0; ; tries++) {
    let r = u32() * TOTAL, fam = FAM[0][1];
    for (const [w, g] of FAM) { if ((r -= w) < 0) { fam = g; break; } }
    const out = fam();
    if (!out) continue;
    const [text, params, dom] = out;
    if (skip && tries < 60 && skip(text)) continue;
    const P = {}; for (const k in params) P[k] = +params[k];
    const D = {}; if (dom) for (const k in dom) D[k] = dom[k].map(Number);
    return { text, params: P, domain: dom ? D : null };
  }
}
G.MouldRandom = { randomFormula, families: FAM.length, sig, setSkip: f => { skip = f; } };
})(typeof window !== 'undefined' ? window : globalThis);
