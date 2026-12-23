// roller parts, layer by layer as the printer sees them: no part of a layer may start in mid air, and no edge may jump out further than resin holds.
// node mould-src/slicetest.mjs [layer mm] [k/n]
import fs from 'fs';
import factory from './vendor/manifold.js';
const here = new URL('.', import.meta.url).pathname;
for (const f of ['core.js', 'v5b.js', 'roller-core.js']) (0, eval)(fs.readFileSync(here + f, 'utf8'));
const V = globalThis.V5B, R = globalThis.MouldRollerCore, dz = +(process.argv[2] || 0.1), [k0, kn] = (process.argv[3] || '1/1').split('/').map(Number); await V.init(factory);
(0, eval)(fs.readFileSync(here + 'mix.js', 'utf8')); const MX = globalThis.MouldMix, libs = [...fs.readFileSync(here + 'lib.js', 'utf8').matchAll(/\{ name: "([^"]+)"[^\n]*\n\s*st: (\{.*\}) \},?\n/g)].map(m => [m[1], JSON.parse(m[2])]);
const artOf = st => { const s = MX.sample(st, 900); return { lines: s.lines.filter(l => !MX.isCorner(l)) }; };
let bad = 0; const jobs = [{ pat: 'vine' }, { pat: 'dots', style: 'raised' }, { pat: 'stars', depth: 2, draft: 10, size: 150 }, { D: 60, W: 40, pat: 'quilt', depth: 1.4, style: 'raised' }, { D: 80, W: 30, pat: 'honey' }, { D: 28, W: 60, pat: 'waves', depth: 0.6 }, { D: 28, W: 30, pat: 'wood' }, { D: 50, W: 80, pat: 'topo' }, { lib: 'Basket weave' }, { lib: 'Disc web' }];
for (const set of jobs.filter((_, i) => i % kn === k0 - 1)) V.scoped(() => {
  const o = Object.assign({}, R.DEF, set), art = set.lib ? artOf(libs.find(l => l[0] === set.lib)[1]) : null; if (art) { o.src = 'art'; Object.assign(o, R.suggest(o, art)); } const b = R.build(o, art, 0.3);
  for (const [n, q] of Object.entries(b.parts)) { if (n === 'rail-2') continue; let m = R.solid(q), top = 0; const bb = m.boundingBox(); m = m.translate([0, 0, -bb.min[2]]); top = bb.max[2] - bb.min[2]; let prev = null, isl = 0, reach = 0, at = 0, first = 0, layers = 0, big = 0, cup = 0, vent = null; const { CrossSection } = V.M, all = CrossSection.square([400, 400], true);
    for (let z = dz / 2; z < top; z += dz) { const s = m.slice(z); layers++; big = Math.max(big, s.area());
      const air = all.subtract(s).decompose(), open = air.filter(a => a.area() > 5e4 || (vent && a.intersect(vent).area() > 1e-3)); for (const a of air) if (!open.includes(a)) cup = Math.max(cup, a.area()); vent = open.reduce((a, b) => a.add(b));      // a hollow with no way out towards the plate sucks on the film
      if (!prev) { first = s.area(); prev = s; continue; }
      const grown = prev.offset(0.6, 'Round', 2, 16), out = s.subtract(grown); if (out.area() > 0.02) { const far = s.subtract(prev.offset(1.5, 'Round', 2, 16)); if (far.area() > 0.02) { reach = Math.max(reach, far.area()); at = at || z; } }
      if (out.area() > 0.02) for (const c of s.decompose()) if (c.intersect(prev).area() < 1e-4) { isl++; at = at || z; } prev = s; }
    const ok = !isl && reach < 0.02 && first > 20 && big / first < 4.6 && cup < 0.5; if (!ok) bad++; console.log(ok ? '  ok  ' : '  FAIL', JSON.stringify(set), n, layers, 'layers, first layer', first.toFixed(0), 'mm2, biggest', big.toFixed(0), 'suction cup', cup.toFixed(1), 'islands', isl, 'wide ledges', reach.toFixed(2), at ? 'at ' + at.toFixed(1) + ' mm' : ''); }
}, () => []);
console.log(bad ? `SLICES FAILED (${bad})` : 'slices OK'); process.exit(bad ? 1 : 0);
