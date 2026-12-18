require(__dirname + '/core.js'); require(__dirname + '/random.js');
const C = globalThis.MouldCore, Rn = globalThis.MouldRandom;
let ok = 0, bad = 0; const seen = new Set(), fails = [];
for (let i = 0; i < 400; i++) {
  const r = Rn.randomFormula(); seen.add(r.text);
  try { const s = C.parse(r.text); const dom = r.domain || null; const t = C.form(s, r.params, dom, Object.assign({}, C.DEF_FORM), 0.3, 1500); C.mould(t.hm, {}); ok++; }
  catch (e) { bad++; if (fails.length < 12) fails.push(r.text + '  -> ' + e.message); }
}
console.log('families', Rn.families, 'ok', ok, 'bad', bad, 'unique', seen.size); fails.forEach(x => console.log(x));
