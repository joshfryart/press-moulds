// node evotest.mjs: evolve gives 6 drawable mutants for plain, slider, implicit and mixed designs
import fs from 'fs'; import vm from 'vm';
const ctx = { console, Math, JSON }; ctx.window = ctx; ctx.globalThis = ctx; vm.createContext(ctx);
for (const f of ['core.js', 'mix.js', 'evolve.js']) vm.runInContext(fs.readFileSync(new URL(f, import.meta.url), 'utf8'), ctx);
const C = ctx.MouldCore, MIX = ctx.MouldMix, EVO = ctx.MouldEvolve;
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const D = { params: {}, domain: {}, layers: [], mix_zoom: 100, rotate_deg: 0 };
const cases = [
  ['rose', Object.assign({}, D, { text: 'r = cos(4 theta)' })],
  ['slider', Object.assign({}, D, { text: 'r = a + b cos(5 theta)', params: { a: 1, b: 1 } })],
  ['hex', Object.assign({}, D, { text: 'cos(x) + cos(0.5 x + 0.866 y) + cos(0.5 x - 0.866 y) = -1', domain: { implicit: { x: [-10, 10], y: [-10, 10] } } })],
  ['mix', Object.assign({}, D, { text: 'cos(2 x) cos(3 y) - cos(3 x) cos(2 y) = 0', layers: [MIX.newLayer('Rose', 'r = cos(4 theta)', {}, null)] })],
];
let bad = 0;
for (const [name, st] of cases) for (const big of [false, true]) {
  const sp = C.parse(st.text);
  const kids = EVO.brood(st, sp, 6, rnd, big, s => { try { return MIX.sample(s, 400).lines.reduce((a, l) => a + l.length, 0) > 8; } catch (e) { return false; } });
  console.log(name, big ? 'big' : 'small', kids.length, kids.map(k => k.note).join(' | '));
  if (kids.length !== 6) bad++;
}
console.log(EVO.numbers('sin(3.5 atanh(min(sqrt(x^2 + y^2), 0.95))) sin(6 atan2(y, x)) = 0').map(n => n.v).join(','));
if (bad) { console.log('evolve FAILED'); process.exit(1); } else console.log('evolve OK');
