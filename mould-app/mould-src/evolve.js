// Evolve: small random changes (mutations) to a whole design, so you can pick the best of 6 and go again.
// A design state (text, params, domain, layers, mix_zoom, rotate_deg) goes in, a changed copy and a short note come out.
// Changes: slider values, numbers inside the formula, the range (zoom and shift), and the mix layers (place, size, turn, fade).
(function (G) {
  const C = G.MouldCore;
  const clone = o => JSON.parse(JSON.stringify(o));
  const r3 = v => Math.round(v * 1000) / 1000;
  const pick = (a, rnd) => a[Math.floor(rnd() * a.length)];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  // a number nudged: whole numbers of 2 or more step by whole numbers, others scale by up to +-35% (big: +-70%)
  function nudge(v, rnd, big) {
    const k = big ? 2 : 1;
    if (Number.isInteger(v) && Math.abs(v) >= 2) { const d = Math.max(1, Math.round(Math.abs(v) * 0.3 * k)); const n = v + Math.round((rnd() * 2 - 1) * d); return n === v ? v + (rnd() < 0.5 ? -1 : 1) || v + 1 : n; }
    const f = 1 + (rnd() * 2 - 1) * 0.35 * k; return r3(v * f) || r3((rnd() * 2 - 1));
  }
  // numbers in the formula text that are safe to change: not part of a name (x2), not a power (^2), not 0
  function numbers(text) {
    const out = [], re = /\d*\.?\d+(?:e[-+]?\d+)?/gi; let m;
    while ((m = re.exec(text))) {
      const i = m.index, before = text.slice(0, i).replace(/\s+$/, ''), prev = before.slice(-1);
      if (/[A-Za-z_]/.test(text[i - 1] || '') || /[A-Za-z_]/.test(text[i + m[0].length] || '')) continue;
      if (prev === '^') continue;
      const v = parseFloat(m[0]); if (!isFinite(v) || v === 0) continue;
      out.push({ i, n: m[0].length, v });
    }
    return out;
  }
  const fmtN = v => { const s = (+v.toFixed(3)).toString(); return s; };
  function mutText(text, rnd, big) {
    const N = numbers(text); if (!N.length) return null;
    const k = Math.min(N.length, big ? 1 + Math.floor(rnd() * 3) : 1), used = new Set(), ch = [];
    for (let t = 0; t < k; t++) { const j = Math.floor(rnd() * N.length); if (used.has(j)) continue; used.add(j); ch.push(N[j]); }
    ch.sort((a, b) => b.i - a.i);
    let s = text; const notes = [];
    for (const c of ch) { const v = Math.abs(nudge(c.v, rnd, big)) || c.v; s = s.slice(0, c.i) + fmtN(v) + s.slice(c.i + c.n); notes.push(fmtN(c.v) + ' → ' + fmtN(v)); }
    return s === text ? null : { text: s, note: notes.reverse().join(', ') };
  }
  // add a small wave to a curve: r = ... gets + c cos(k theta); x = ..., y = ... get a small circle turning k times
  function spice(text, kind, rnd, big) {
    const k = 2 + Math.floor(rnd() * (big ? 14 : 9)), c = fmtN((big ? 0.15 + rnd() * 0.45 : 0.06 + rnd() * 0.22));
    let m;
    if (kind === 'polar' && (m = /^\s*r\s*=\s*(.+)$/.exec(text))) return { text: 'r = ' + m[1] + ' + ' + c + ' cos(' + k + ' theta)', note: 'added a ' + k + '-wave' };
    if (kind === 'parametric' && (m = /^\s*x\s*=\s*(.+),\s*y\s*=\s*(.+)$/.exec(text))) return { text: 'x = ' + m[1] + ' + ' + c + ' cos(' + k + ' t), y = ' + m[2] + ' + ' + c + ' sin(' + k + ' t)', note: 'added ' + k + ' loops' };
    return null;
  }
  function mutRange(dom, rnd, big) {    // zoom in or out and shift a little
    const d = clone(dom), z = Math.exp((rnd() * 2 - 1) * (big ? 0.5 : 0.25));
    for (const a of Object.keys(d)) {
      const [a0, a1] = d[a].map(Number), c = (a0 + a1) / 2, h = (a1 - a0) / 2 * z, sh = (rnd() * 2 - 1) * (big ? 0.2 : 0.08) * (a1 - a0);
      d[a] = [r3(c - h + sh), r3(c + h + sh)];
    }
    return { dom: d, note: z > 1 ? 'zoomed out' : 'zoomed in' };
  }
  function mutLayer(Ly, rnd, big) {
    const k = big ? 2 : 1, what = pick(Ly.win === 'fade' ? ['place', 'soft', 'size', 'zoom', 'turn', 'design'] : ['place', 'size', 'zoom', 'turn', 'design'], rnd);
    switch (what) {
      case 'place': Ly.x = Math.round(clamp((+Ly.x || 0) + (rnd() * 2 - 1) * 15 * k, -90, 90)); Ly.y = Math.round(clamp((+Ly.y || 0) + (rnd() * 2 - 1) * 15 * k, -90, 90)); return 'moved';
      case 'soft': Ly.soft = Math.round(clamp((+Ly.soft || 50) * Math.exp((rnd() * 2 - 1) * 0.4 * k), 5, 100)); return 'fade width ' + Ly.soft;
      case 'size': Ly.size = Math.round(clamp((+Ly.size || 35) * Math.exp((rnd() * 2 - 1) * 0.25 * k), 10, 95)); return 'window ' + Ly.size;
      case 'zoom': Ly.zoom = Math.round(clamp((+Ly.zoom || 60) * Math.exp((rnd() * 2 - 1) * 0.3 * k), 15, 250)); return 'pattern size ' + Ly.zoom;
      case 'turn': Ly.turn = Math.round(((+Ly.turn || 0) + (rnd() * 2 - 1) * 30 * k + 540) % 360 - 180); return 'turned ' + Ly.turn + '°';
      default: {
        if (Ly.lines) return null;
        const t = mutText(Ly.text || '', rnd, big); if (t) { Ly.text = t.text; return t.note; }
        const ps = Object.keys(Ly.params || {}); if (ps.length) { const p = pick(ps, rnd); Ly.params[p] = nudge(+Ly.params[p] || 1, rnd, big); return p + ' ' + fmtN(Ly.params[p]); }
        return null;
      }
    }
  }
  // one mutant of st. spec is the parsed main formula (or null for a baked design)
  function mutate(st0, spec, rnd, big) {
    const st = clone(st0), notes = [];
    const layers = Array.isArray(st.layers) ? st.layers : [];
    const ops = [];
    if (spec && !st.baked) {
      if (spec.params.length) ops.push(['params', 3]);
      if (numbers(st.text || '').length) ops.push(['text', 3]);
      if (spec.kind === 'implicit' || spec.kind === 'surface') ops.push(['range', 2]);
      if (spec.kind === 'polar' || spec.kind === 'parametric') ops.push(['spice', big ? 2 : 1]);
    }
    if (layers.length) ops.push(['layer', 4], ['mixzoom', 1]);
    if (!ops.length) return null;
    const tot = ops.reduce((a, o) => a + o[1], 0), times = big ? 2 : 1;
    for (let t = 0; t < times; t++) {
      let r = rnd() * tot, op = ops[0][0]; for (const [o, w] of ops) if ((r -= w) < 0) { op = o; break; }
      if (op === 'params') {
        const ps = spec.params.filter(() => rnd() < (big ? 0.8 : 0.6)); if (!ps.length) ps.push(pick(spec.params, rnd));
        st.params = Object.assign({}, st.params);
        for (const p of ps) { const v = isFinite(+st.params[p]) ? +st.params[p] : 1; st.params[p] = nudge(v, rnd, big); notes.push(p + ' ' + fmtN(st.params[p])); }
      } else if (op === 'text') { const m = mutText(st.text, rnd, big); if (m) { st.text = m.text; notes.push(m.note); } }
      else if (op === 'spice') { const m = spice(st.text, spec.kind, rnd, big); if (m) { st.text = m.text; notes.push(m.note); } }
      else if (op === 'range') {
        const dom = (st.domain || {})[spec.kind] || spec.domain, m = mutRange(dom, rnd, big);
        st.domain = Object.assign({}, st.domain, { [spec.kind]: m.dom }); notes.push(m.note);
      } else if (op === 'layer') { const i = Math.floor(rnd() * layers.length), n = mutLayer(layers[i], rnd, big); if (n) notes.push('layer ' + (i + 2) + ' ' + n); }
      else { st.mix_zoom = Math.round(clamp((+st.mix_zoom || 100) * Math.exp((rnd() * 2 - 1) * 0.25 * (big ? 2 : 1)), 30, 250)); notes.push('layer 1 size ' + st.mix_zoom); }
    }
    return notes.length ? { st, note: notes.join(' · ') } : null;
  }
  // n mutants that parse and draw. draws(st) -> true when it gives lines
  function brood(st, spec, n, rnd, big, draws) {
    const out = [], seen = new Set([JSON.stringify([st.text, st.params, st.domain, st.layers, st.mix_zoom])]);
    for (let tries = 0; out.length < n && tries < n * 6; tries++) {
      const m = mutate(st, spec, rnd, big); if (!m) break;
      const key = JSON.stringify([m.st.text, m.st.params, m.st.domain, m.st.layers, m.st.mix_zoom]); if (seen.has(key)) continue; seen.add(key);
      try { if (m.st.text !== st.text) C.parse(m.st.text); if (!draws(m.st)) continue; } catch (e) { continue; }
      out.push(m);
    }
    return out;
  }
  G.MouldEvolve = { mutate, brood, numbers, nudge };
})(typeof window !== 'undefined' ? window : globalThis);
