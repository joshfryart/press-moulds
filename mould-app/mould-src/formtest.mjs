// card formula check: mixes, bakes and photo traces print what the pendant really shows, never the stale base formula
// node mould-src/formtest.mjs
import fs from 'fs';
const here = new URL('.', import.meta.url).pathname;
globalThis.window = globalThis;
for (const f of ['core.js', 'mix.js']) (0, eval)(fs.readFileSync(here + f, 'utf8'));
const X = globalThis.MouldMix;
const CROSS = 'sin(a (x + y)) sin(a (x - y)) = 0', ROSE = 'r = cos(7/4 theta)';
const lib = { 'Crosshatch disc': CROSS, Dunes: '2cos( x) + 4cos(3 y) = 0.4' };
const look = n => lib[n] || null;
const line = [[[0, 0], [1, 1]]];
let bad = 0;
const eq = (what, got, want) => { if (got !== want) { bad++; console.log('FAIL', what, JSON.stringify(got), '!=', JSON.stringify(want)); } else console.log('ok  ', what, JSON.stringify(got)); };
eq('plain formula', X.formulaOf({ text: CROSS }, look), CROSS);
eq('photo trace (new)', X.formulaOf({ text: ROSE, baked: { lines: line, from: ['Photo trace'], forms: [null] } }, look), '');
eq('photo trace (before forms)', X.formulaOf({ text: ROSE, baked: { lines: line, from: ['Photo trace'] } }, look), '');
eq('old bake: formula + saved design', X.formulaOf({ text: ROSE, baked: { lines: line, from: ['Formula', 'Crosshatch disc'] } }, look), ROSE + '  &  ' + CROSS);
eq('old bake: random layer unknown', X.formulaOf({ text: ROSE, baked: { lines: line, from: ['Formula', 'Random'] } }, look), '');
eq('new bake keeps forms', X.formulaOf({ text: ROSE, baked: { lines: line, from: ['Layer 1', 'Crosshatch disc'], forms: [CROSS] } }, look), CROSS);
eq('unbaked mix', X.formulaOf({ text: CROSS, layers: [X.newLayer('Dunes', lib.Dunes, {})] }, look), CROSS + '  &  ' + lib.Dunes);
eq('mix with traced layer', X.formulaOf({ text: CROSS, layers: [Object.assign(X.newLayer('Old', ROSE, {}, null, line), { form: null })] }, look), '');
eq('mix with baked saved layer', X.formulaOf({ text: CROSS, layers: [Object.assign(X.newLayer('Old', ROSE, {}, null, line), { form: lib.Dunes })] }, look), CROSS + '  &  ' + lib.Dunes);
eq('same formula twice once', X.formulaOf({ text: CROSS, layers: [X.newLayer('x', CROSS, {})] }, look), CROSS);
if (bad) { console.log(bad + ' failed'); process.exit(1); }
console.log('card formulas ok');
