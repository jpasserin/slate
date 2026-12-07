/* app.js — Slate 2: the screens. Step 1 (foundations): the bar, Settings
   (the sheet, sync, export / import, About) and a read-only look at what is
   kept - Today, Checklists, Projects, Care - so an import can be checked.
   Editing comes with the next steps. */
(function (S) {
const { esc, store } = S;
S.APP_VERSION = 2;
const ui = S.ui = { tab: ['today', 'requests', 'projects', 'care'].includes(store.ui.tab) ? store.ui.tab : 'today', about:null, io:null };

/* ------------------------------------------------------------ relations */
const stepsOf = (listId) => S.live('S').filter((s) => s.list === listId).sort((a, b) => (+a.order||0) - (+b.order||0));
const listOf = (parent) => S.live('L').find((l) => l.parent === parent) || null;
const progress = (steps) => { const st = steps.filter((s) => !s.repeat), n = st.length, d = st.filter((s) => s.done).length; return { n, d, pct: n ? Math.round(d*100/n) : 0 }; };
const costsOf = (parent) => S.live('K').filter((c) => c.parent === parent);
function budget(costs){ const out = {};
  for (const c of costs) { const v = S.num(c.amount); if (v == null) continue; const cur = c.cur || 'EUR';
    const b = out[cur] || (out[cur] = { total:0, paid:0, due:0 }); b.total = S.r2(b.total + v); if (c.paid) b.paid = S.r2(b.paid + v); else b.due = S.r2(b.due + v); }
  return out; }
/* where a checklist belongs: its project, care item or request (there are no loose ones) */
function owner(l){ const p = S.splitParent(l.parent), k = S.OWNER_KEY[p.kind], r = k ? S.byId(k, p.id) : null; return r && !r.deleted ? r : null; }
const ownerName = (l) => (owner(l) || {}).name || '';
/* a checklist with no owner left (one made before, or its owner deleted) */
const loose = () => S.live('L').filter((l) => !owner(l));
Object.assign(S, { stepsOf, listOf, progress, costsOf, budget, owner, ownerName, loose });

/* --------------------------------------------------------------- screens */
const ICONS = {
  today:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  requests:'<path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z"/><path d="M14 3v5h5"/><path d="M9 13l2 2 4-4"/>',
  projects:'<path d="M3 21V9l9-6 9 6v12"/><path d="M9 21v-6h6v6"/><path d="M3 13h4M17 13h4"/>',
  care:'<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M12 18.5l-2.6-2.5a1.7 1.7 0 0 1 2.6-2.2 1.7 1.7 0 0 1 2.6 2.2z"/>',
  gear:'<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
};
const BAR = [['today', 'Today'], ['requests', 'Requests'], ['projects', 'Projects'], ['care', 'Care']];
const bar = (p) => `<div class="bbar"><i class="${p.pct===100?'full':''}" style="width:${p.pct}%"></i></div>`;
const STATUS_COLOR = { 'Backlog':'#000000', 'Todo':'#8a92a6', 'In progress':'#3b82f6', 'Blocked':'#f87171', 'Waiting':'#fbbf24', 'Done':'#4ade80',
  'To Do':'#8a92a6', 'Completed':'#4ade80', 'Archived':'#4b5263' };
const sdot = (s) => `<span class="sdot${s==='Backlog'?' ring':''}" style="background:${STATUS_COLOR[s]||'#8a92a6'}"></span>`;
const preview = '<div class="hint pv">Slate 2 preview · step 1: what is kept, read only. Editing comes next.</div>';

/* Today: every step not done that is late, due today or this week, wherever it is */
function screenToday(){
  const td = S.TODAY(), we = S.weekEnd(), lists = new Map(S.live('L').map((l) => [l.id, l]));
  const due = S.live('S').filter((s) => !s.done && s.due && s.due <= we && lists.has(s.list)).sort((a, b) => a.due.localeCompare(b.due));
  const row = (s) => { const l = lists.get(s.list), o = ownerName(l);
    return `<div class="srow"><span class="when ${S.dueClass(s.due)}">${esc(s.due < td ? 'late' : S.dLabel(s.due))}</span><span class="st"><span class="stx">${esc(s.text)}${s.repeat ? ' <span class="rp1">↻</span>' : ''}</span><span class="stk">${esc(o && o !== l.title ? o + ' · ' + l.title : l.title)}</span></span></div>`; };
  const counts = S.TABLES.map((t) => [t.tab, S.live(t.key).length]).filter(([, n]) => n), lz = loose();
  return `${preview}
  ${lz.length ? `<div class="card"><h2><span class="ttl">Checklists with no owner<span class="n">${lz.length}</span></span></h2><div class="hint">Every checklist belongs to a project, a care item or a request: these need one.</div>${lz.map((l) => `<div class="trow"><span class="tn">${esc(l.title)}</span></div>`).join('')}</div>` : ''}
  <div class="card"><h2><span class="ttl">This week<span class="n">${due.length}</span></span></h2>${due.map(row).join('') || '<div class="empty">Nothing due this week.</div>'}</div>
  <div class="card"><h2>What is kept</h2><div class="rows">${counts.map(([n, c]) => `<div class="row"><span class="k">${esc(n)}</span><span class="v">${c}</span></div>`).join('') || '<div class="empty">Nothing yet: import a file in Settings.</div>'}</div></div>`;
}
/* Requests: what is open first (To Do, Waiting), then what is done */
function screenRequests(){
  const rank = { 'To Do':0, 'Waiting':1, 'Completed':2, 'Archived':3 };
  const rs = S.live('Q').sort((a, b) => (rank[a.status] ?? 0) - (rank[b.status] ?? 0) || (+a.order||0) - (+b.order||0) || a.name.localeCompare(b.name));
  const open = rs.filter((r) => rank[r.status] < 2), done = rs.filter((r) => rank[r.status] >= 2);
  const row = (r) => { const par = S.parentOf('request', r.id), l = listOf(par), p = progress(l ? stepsOf(l.id) : []), ups = S.live('U').filter((u) => u.parent === par).length;
    return `<div class="trow">${sdot(r.status)}<span class="tn">${esc(r.name)}</span><span class="when">${[p.n ? p.d + '/' + p.n : '', ups ? ups + ' upd' : ''].filter(Boolean).join(' · ')}</span></div>`; };
  return `${preview}<div class="card"><h2><span class="ttl">Requests<span class="n">${open.length}</span></span></h2>${open.map(row).join('') || '<div class="empty">Nothing to deal with.</div>'}</div>
    ${done.length ? `<div class="card"><h2><span class="ttl">Done<span class="n">${done.length}</span></span></h2>${done.map(row).join('')}</div>` : ''}`;
}
function money3(parent, target, cur){ const b = budget(costsOf(parent)), c = cur || Object.keys(b)[0] || 'EUR', x = b[c] || { total:0, paid:0, due:0 };
  const t = S.num(target);
  return `${S.money(x.paid, c)} spent` + (t != null ? ` of ${S.money(t, c)} · ${S.money(S.r2(t - x.total), c)} left` : x.due ? ` · ${S.money(x.due, c)} to pay` : ''); }
function screenProjects(){
  const ps = S.live('P').sort((a, b) => (+a.order||0) - (+b.order||0) || a.name.localeCompare(b.name));
  return `${preview}${ps.map((p) => { const l = listOf(S.parentOf('project', p.id)), pr = progress(l ? stepsOf(l.id) : []);
    return `<div class="card pcard"><h2><span class="ttl">${sdot(p.status)}&nbsp;${esc(p.name)}</span><span class="muted">${esc(p.status)}</span></h2>
      ${pr.n ? bar(pr) + `<div class="hint">${pr.d}/${pr.n} steps</div>` : ''}<div class="hint">${esc(money3(S.parentOf('project', p.id), p.target, p.cur))}</div></div>`; }).join('')
    || '<div class="card"><div class="empty">No project yet.</div></div>'}`;
}
function screenCare(){
  const cs = S.live('C').sort((a, b) => (+a.order||0) - (+b.order||0));
  return `${preview}<div class="card"><h2><span class="ttl">Care<span class="n">${cs.length}</span></span></h2><div class="cgrid">${cs.map((c) =>
    `<div class="ctile"><span class="cname">${esc(c.name)}</span><span class="muted cst">${esc(c.status)}</span></div>`).join('') || '<div class="empty">No item yet.</div>'}</div></div>`;
}
function screenSettings(){
  const b = store.backend, st = S.syncState, io = ui.io;
  return `
  <div class="card"><h2>Spreadsheet</h2>
    <div class="hint">Slate 2 has a sheet and script of its own: Slate 1 keeps working as it is.</div>
    <div class="field"><label>Script url</label><input id="bkUrl" value="${esc(b.url)}" placeholder="https://script.google.com/macros/s/…/exec" autocapitalize="off" autocorrect="off"></div>
    <div class="field"><label>Token</label><input id="bkTok" value="${esc(b.token)}" type="password" autocapitalize="off"></div>
    <div class="btnrow"><button class="btn" data-bktest="1">Test</button><button class="btn primary" data-bksync="1" ${S.connected()?'':'disabled'}>Sync</button></div>
    ${st.msg ? `<div class="status ${st.bad?'bad':'ok'}">${esc(st.msg)}</div>` : ''}
    ${store.dirty.length ? `<div class="status bad">${store.dirty.length} waiting</div>` : ''}
  </div>
  <div class="card"><h2>Your data</h2>
    <div class="hint">Export saves everything on this phone to a file (secrets too: keep it private; not the sheet's address or token).
      Import merges a Slate 2 file in (a migrated Slate 1 export too): what is missing is added, nothing here is removed.</div>
    <div class="btnrow" style="margin-top:10px"><button class="btn" data-export="1">Export</button><button class="btn" data-import="1">Import</button></div>
    <input type="file" id="impFile" accept="application/json,.json" style="display:none">
    ${io ? `<div class="status ${io.bad?'bad':'ok'}">${esc(io.msg)}</div>` : ''}
  </div>
  <div class="card"><h2>About</h2><div class="rows">
    <div class="row"><span class="k">App</span><span class="v">Slate 2 · v${S.APP_VERSION}</span></div>
    <div class="row"><span class="k">Backend</span><span class="v">${store.backendVersion ? 'v' + esc(store.backendVersion) : '—'}</span></div>
    <div class="row"><span class="k">Synced</span><span class="v">${store.syncedAt ? esc(S.dLabel(store.syncedAt)) + ' ' + new Date(store.syncedAt).toTimeString().slice(0, 5) : 'never'}</span></div></div>
    <div class="btnrow" style="margin-top:10px"><button class="btn" data-reload="1">Hard reload</button></div>
  </div>`;
}

/* ---------------------------------------------------------------- render
   A redraw changes the page in place: what is the same stays, node for node,
   so the field being typed in is never replaced (Slate 1's morph). */
const FORM = { INPUT:1, TEXTAREA:1, SELECT:1 };
function morph(a, b){
  if (a.nodeType !== b.nodeType || a.nodeName !== b.nodeName || (a.nodeType === 1 && (a.id||'') !== (b.id||''))) { a.replaceWith(b); return; }
  if (a.nodeType !== 1) { if (a.nodeValue !== b.nodeValue) a.nodeValue = b.nodeValue; return; }
  for (const at of Array.from(a.attributes)) if (!b.hasAttribute(at.name)) a.removeAttribute(at.name);
  for (const at of Array.from(b.attributes)) if (a.getAttribute(at.name) !== at.value) a.setAttribute(at.name, at.value);
  a.onclick = a.oninput = a.onkeydown = a.onchange = a.onpointerdown = null;
  if (FORM[a.nodeName]) {
    if (a.type === 'checkbox') { if (a.checked !== b.checked) a.checked = b.checked; }
    else if (a.value !== b.value) { const f = a === document.activeElement; a.value = b.value;
      if (f) try { a.setSelectionRange(a.value.length, a.value.length); } catch (e) { /* not a text field */ } }
    if (a.nodeName === 'TEXTAREA') return;
  }
  morphKids(a, b);
}
function morphKids(a, b){
  const an = Array.from(a.childNodes), bn = Array.from(b.childNodes);
  bn.forEach((n, i) => { if (i < an.length) morph(an[i], n); else a.appendChild(n); });
  for (let i = bn.length; i < an.length; i++) an[i].remove();
}
function paint(el, html){
  if (typeof el.firstElementChild === 'undefined' || !el.firstElementChild || typeof document.createElement !== 'function') { el.innerHTML = html; return; }
  const tmp = document.createElement('div'); tmp.innerHTML = html;
  morphKids(el, tmp);
}
function render(){
  const at = ui.tab === 'settings' ? ui.last || 'today' : ui.tab;
  document.getElementById('nav').innerHTML = BAR.map(([k, label]) => `<button class="${at===k?'active':''}" data-tab="${k}"><span class="ico"><svg viewBox="0 0 24 24">${ICONS[k]}</svg></span>${label}</button>`).join('');
  document.getElementById('appTitle').innerHTML = `<span data-tab="today">Slate<span class="dot">.</span></span>`;
  document.getElementById('setBtn').innerHTML = `<button class="hdrbtn${ui.tab==='settings'?' on':''}" data-tab="${ui.tab==='settings' ? at : 'settings'}" aria-label="Settings"><svg viewBox="0 0 24 24">${ICONS.gear}</svg></button>`;
  const sd = document.getElementById('syncDot');
  if (sd) sd.innerHTML = S.connected() && store.stale ? `<button class="chip sm on" data-reload="1" style="background:var(--bad);border-color:var(--bad)">Reload</button>` : S.connected() && store.dirty.length ? `<span class="syncdot">${store.dirty.length} waiting</span>` : '';
  const body = { today:screenToday, requests:screenRequests, projects:screenProjects, care:screenCare, settings:screenSettings }[ui.tab] || screenToday;
  paint(document.getElementById('tabs'), `<div class="tab">${body()}</div>`);
  wire();
}
S.render = render;

/* Throw away this app's service worker and caches, then reload from the network. */
async function hardReload(){
  try {
    if (navigator.serviceWorker) for (const r of await navigator.serviceWorker.getRegistrations()) if (r.scope === new URL('./', location.href).href) await r.unregister();
    if (typeof caches !== 'undefined') for (const k of await caches.keys()) if (k.startsWith('slate2-v')) await caches.delete(k);
  } catch (e) { /* nothing to clear */ }
  location.reload();
}
const on = (attr, f) => document.querySelectorAll('[data-'+attr+']').forEach((el)=>el.onclick=(e)=>{ if (e && e.stopPropagation) e.stopPropagation(); return f(el.dataset[attr], el, e); });
function wire(){
  on('tab', (v) => { if (v !== 'settings') { ui.last = v; store.ui.tab = v; S.save(); } ui.tab = v; ui.io = null; render(); });
  on('reload', hardReload);
  const u = document.getElementById('bkUrl'), k = document.getElementById('bkTok');
  if (u) u.oninput = () => { store.backend.url = u.value.trim(); S.save(); };
  if (k) k.oninput = () => { store.backend.token = k.value.trim(); S.save(); };
  on('bktest', async () => { Object.assign(S.syncState, { msg:'Testing…', bad:false }); render();
    try { const j = await S.BK.ping(store.backend); store.backendVersion = j.backend; S.save(); Object.assign(S.syncState, { msg:'Connected · backend v' + j.backend, bad:false }); }
    catch (e) { Object.assign(S.syncState, { msg:e.message, bad:true }); }
    render(); });
  on('bksync', () => S.syncNow(false));
  on('export', () => { try {
    const blob = new Blob([JSON.stringify(S.exportData(), null, 2)], { type:'application/json' }), a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = 'slate2-export-' + S.TODAY() + '.json'; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000); ui.io = { msg:'Exported' }; } catch (e) { ui.io = { msg:e.message, bad:true }; } render(); });
  const fi = document.getElementById('impFile');
  if (fi) fi.onchange = async () => { const f = fi.files && fi.files[0]; fi.value = ''; if (!f) return;
    try { const c = S.importData(await f.text()), got = Object.entries(c).filter(([, n]) => n.added + n.merged);
      ui.io = { msg:'Imported · ' + (got.map(([k, n]) => S.BY_STORE[k].tab + ' ' + (n.added + n.merged)).join(', ') || 'nothing new') }; }
    catch (e) { ui.io = { msg:e.message, bad:true }; }
    render(); };
  on('import', () => { if (fi) fi.click(); });
}

S.boot = function(){
  render();
  if (S.connected()) S.syncNow(true);
  if (typeof document.addEventListener === 'function') document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && S.connected()) S.syncNow(true); });
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
};
})(window.S2 = window.S2 || {});
