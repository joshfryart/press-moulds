/* Send to GitHub: puts a design's files in a folder of his GitHub repo, one commit per send, so he can grab them on a PC.
   Settings (repo, folder, token) live only on this phone in localStorage 'mould.gh'. Backups write the mould DB only, so the token never goes in a backup. */
(function () {
  const KEY = 'mould.gh', $ = s => document.querySelector(s);
  const cfg = () => { try { return Object.assign({ repo: 'joshfryart/press-moulds', folder: 'prints', token: '' }, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { return { repo: 'joshfryart/press-moulds', folder: 'prints', token: '' }; } };
  const put = c => localStorage.setItem(KEY, JSON.stringify(c));
  const clean = s => (s || '').trim().replace(/[^A-Za-z0-9 _.-]/g, '').replace(/\s+/g, '-').replace(/^[.-]+/, '');
  const b64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
  const why = (st, j) => {
    const m = (j && j.message) || '';
    if (st === 401) return 'GitHub said the token is wrong or expired. Make a new one and paste it in GitHub settings.';
    if (st === 403) return 'GitHub said no. The token needs Contents: Read and write on this repo.' + (m ? ' (' + m + ')' : '');
    if (st === 404) return 'GitHub could not find that repo. Check the name (owner/repo) and that the token covers it.';
    if (st === 409) return 'The repo is empty. Add any file to it on GitHub first (a README is fine).';
    if (st === 422) return 'GitHub did not take the files: ' + m;
    return 'GitHub error ' + st + (m ? ': ' + m : '');
  };
  async function send(files, name, step) {   // files: [[name, mime, Uint8Array]]
    const c = cfg();
    if (!c.token) throw new Error('Set up GitHub first: Save step › GitHub settings.');
    if (!/^[\w.-]+\/[\w.-]+$/.test(c.repo)) throw new Error('Repo should look like owner/repo.');
    const api = async (p, body, method) => {
      let r;
      try {
        r = await fetch('https://api.github.com/repos/' + c.repo + p, { method: method || (body ? 'POST' : 'GET'), cache: 'no-store',
          headers: Object.assign({ Authorization: 'Bearer ' + c.token, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' }, body ? { 'Content-Type': 'application/json' } : {}),
          body: body ? JSON.stringify(body) : undefined });
      } catch (e) { throw new Error('Could not reach GitHub. Check the internet and try again.'); }
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(why(r.status, j));
      return j;
    };
    const dir = [clean(c.folder).replace(/^\/+|\/+$/g, ''), clean(name) || 'design'].filter(Boolean).join('/');
    step('Connecting to GitHub…');
    const repo = await api('');
    const br = repo.default_branch || 'main';
    const ref = await api('/git/ref/heads/' + encodeURIComponent(br));
    const head = await api('/git/commits/' + ref.object.sha);
    // GitHub's file API refuses big files (a 4-insert plate is ~45 MB), so those go zipped to the "Mould Maker prints" release page
    const canBig = !!(window.MouldApp && window.MouldApp.ghAsset);
    const big = files.filter(f => f[2].length > BIG), tree = [];
    if (big.length && !canBig) throw new Error('This file is too big to send from here. Use Save instead.');
    const strip = fn => fn.replace(/-\d{8}-\d{4}(?=[-.])/, '');
    const small = files.filter(f => !big.includes(f));
    for (let i = 0; i < small.length; i++) {
      const [fn, , data] = small[i];
      step(`Uploading ${i + 1} of ${small.length}…`);
      let blob;
      try { blob = await api('/git/blobs', { content: b64(data), encoding: 'base64' }); }
      catch (e) { if (canBig && /too large|too big/i.test(e.message)) { big.push(small[i]); continue; } throw e; }
      tree.push({ path: dir + '/' + strip(fn), mode: '100644', type: 'blob', sha: blob.sha });
    }
    let link = '', zipName = '';
    if (big.length) {
      zipName = (clean(name) || 'design') + '-' + big[0][0].replace(/\.[^.]+$/, '') + '.zip';
      link = await bigUpload(c, big, zipName, step);
      const page = 'https://github.com/' + c.repo + '/releases/tag/prints';
      const txt = [`${big.map(f => f[0]).join(', ')} ${big.length === 1 ? 'was' : 'were'} too big for this folder, so ${big.length === 1 ? 'it is' : 'they are'} zipped here:`, link, '',
        'All big print files: ' + page, '(on the repo page, Releases › Mould Maker prints)'].join('\n') + '\n';
      const blob = await api('/git/blobs', { content: b64(new TextEncoder().encode(txt)), encoding: 'base64' });
      tree.push({ path: dir + '/' + strip(big[0][0]).replace(/\.[^.]+$/, '') + '-download-link.txt', mode: '100644', type: 'blob', sha: blob.sha });
    }
    step('Saving on GitHub…');
    const t = await api('/git/trees', { base_tree: head.tree.sha, tree });
    const cm = await api('/git/commits', { message: 'Mould Maker: ' + (name || 'design') + ' files', tree: t.sha, parents: [ref.object.sha] });
    await api('/git/refs/heads/' + encodeURIComponent(br), { sha: cm.sha }, 'PATCH');
    if (!big.length) return `Sent ${files.length} files to GitHub: ${c.repo} › ${dir}`;
    return `Sent to GitHub. The big file ${zipName} is on the repo's Releases page, under Mould Maker prints. ${dir} has the notes and a link to it.`;
  }
  // big files: staged in the app, zipped and uploaded by the Android side (no size limit there)
  const BIG = 12e6, waits = {}; let seq = 0;
  window.__ghAssetStep = (id, t) => { const w = waits[id]; if (w) w.step(t); };
  window.__ghAssetDone = (id, r) => { const w = waits[id]; if (!w) return; delete waits[id]; r.startsWith('ok:') ? w.ok(r.slice(3)) : w.no(new Error(r.slice(4))); };
  function bigUpload(c, list, zipName, step) {
    return new Promise((ok, no) => {
      const A = window.MouldApp, id = 'a' + (++seq);
      step('Getting the big file ready…');
      try {
        A.reset();
        for (const [fn, mime, data] of list) { A.begin(fn, mime); for (let i = 0; i < data.length; i += 3 * 1024 * 512) A.chunk(b64(data.subarray(i, i + 3 * 1024 * 512))); A.end(); }
        waits[id] = { ok, no, step }; A.ghAsset(c.repo, c.token, zipName, id);
      } catch (e) { delete waits[id]; no(new Error('Could not get the file ready: ' + e.message)); }
    });
  }
  const ready = () => !!cfg().token;

  // settings card on the Save step
  function card() {
    const host = $('#ghCard'); if (!host) return;
    const c = cfg();
    host.innerHTML = '';
    const d = document.createElement('details'); d.innerHTML = '<summary>GitHub settings</summary>';
    const mk = (label, el) => { const w = document.createElement('div'); w.style.margin = '8px 0'; const l = document.createElement('div'); l.className = 'lbl'; l.textContent = label; w.append(l, el); return w; };
    const inp = (v, ph, type) => { const i = document.createElement('input'); i.className = 'field'; i.value = v; i.placeholder = ph; i.type = type || 'text'; i.autocomplete = 'off'; i.spellcheck = false; i.autocapitalize = 'off'; return i; };
    const repo = inp(c.repo, 'owner/repo'), folder = inp(c.folder, 'prints'), tok = inp('', c.token ? 'Token saved on this phone' : 'Paste token here');
    tok.id = 'ghToken'; tok.style.webkitTextSecurity = 'disc';   // dotted, but not a password box, so no password-manager prompts
    const note = document.createElement('p'); note.className = 'hint';
    note.textContent = 'Each send puts the files in ' + (clean(c.folder) || 'the repo') + '/<design name>/ as one commit. Same names are replaced; GitHub keeps the old ones in history. Big files, like print plates, go as zips to the repo\'s Releases page, under Mould Maker prints, and the folder gets a link to them. The token stays on this phone and is never in backups.';
    const save = document.createElement('button'); save.className = 'big'; save.textContent = 'Save GitHub settings';
    save.onclick = () => { const n = cfg(); n.repo = repo.value.trim().replace(/^https?:\/\/github\.com\//, '').replace(/\.git$|\/$/g, ''); n.folder = folder.value.trim(); if (tok.value.trim()) n.token = tok.value.trim(); put(n); card(); sync(); window.MouldUI && MouldUI.toast('GitHub settings saved'); };
    const forget = document.createElement('button'); forget.className = 'big alt'; forget.textContent = 'Forget token';
    forget.onclick = () => { const n = cfg(); n.token = ''; put(n); card(); sync(); window.MouldUI && MouldUI.toast('Token removed from this phone'); };
    const row = document.createElement('div'); row.className = 'two'; row.append(save, forget);
    d.append(mk('Repo', repo), mk('Folder', folder), mk('Token', tok), row, note);
    d.open = !c.token;   // no token yet: show the boxes straight away
    host.append(d);
  }
  function sync() { const b = $('#ghFiles'); if (b) b.textContent = ready() ? 'Send to GitHub' : 'Send to GitHub (set up below)'; }
  window.MouldGH = { send, ready, card, sync, cfg: () => { const c = cfg(); return { repo: c.repo, folder: c.folder, token: !!c.token }; } };
  card(); sync();
})();
