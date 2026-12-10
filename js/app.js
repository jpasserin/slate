/* app.js — Slate 2: the screens.

   Today: every step not done, late or due up to the end of next week, in
   sections (Today, Tomorrow, This week, Next week); a tap opens its checklist.
   Requests and Projects: a list each, Current and Archived, with a filter, saved
   views and a sort; Care: a grid of tiles. A tap opens the item's page: a
   header (name, status, tags, people, ✏️ to change them), then tabs made of
   the blocks (Checklist, Budget, Updates, Info). */
(function (S) {
const { esc, store } = S;
S.APP_VERSION = 17;
const ui = S.ui = { tab: ['today', 'requests', 'projects', 'care'].includes(store.ui.tab) ? store.ui.tab : 'today', page:null, io:null, focus:null };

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
const KIND_OF_KEY = { P:'project', C:'care', Q:'request' }, KEY_OF_KIND = { project:'P', care:'C', request:'Q' };
const LABEL = { project:'Project', care:'Care', request:'Request' };
function owner(l){ const p = S.splitParent(l.parent), k = S.OWNER_KEY[p.kind], r = k ? S.byId(k, p.id) : null; return r && !r.deleted ? r : null; }
const ownerName = (l) => (owner(l) || {}).name || '';
const loose = () => S.live('L').filter((l) => !owner(l));
/* an item's checklist, made the first time it is needed */
function listFor(kind, item){ const par = S.parentOf(kind, item.id); return listOf(par) || S.add('L', { title: item.name, parent: par, status: 'Todo', created: S.NOW() }, true); }
/* the next date a checklist has a step due (not done) */
const nextDue = (l) => { let d = ''; if (l) for (const s of stepsOf(l.id)) if (!s.done && s.due && (!d || s.due < d)) d = s.due; return d; };
Object.assign(S, { stepsOf, listOf, progress, costsOf, budget, owner, ownerName, loose, listFor, nextDue });

/* --------------------------------------------------------------- shared */
const ICONS = {
  today:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  requests:'<path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z"/><path d="M14 3v5h5"/><path d="M9 13l2 2 4-4"/>',
  projects:'<path d="M3 21V9l9-6 9 6v12"/><path d="M9 21v-6h6v6"/><path d="M3 13h4M17 13h4"/>',
  care:'<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M12 18.5l-2.6-2.5a1.7 1.7 0 0 1 2.6-2.2 1.7 1.7 0 0 1 2.6 2.2z"/>',
  gear:'<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
};
const BAR = [['today', 'Today'], ['requests', 'Requests'], ['projects', 'Projects'], ['care', 'Care']];
const STATUS_COLOR = { 'To Do':'#8a92a6', 'In Progress':'#3b82f6', 'Waiting':'#fbbf24', 'Completed':'#4ade80', 'Archived':'#4b5263' };
const sdot = (s) => `<span class="sdot" style="background:${STATUS_COLOR[s]||'#8a92a6'}"></span>`;
const capOf = (name) => `<span class="cap"><span class="dot" style="background:${S.colorOf(name)}"></span>${esc(name)}</span>`;
const dayName = (d) => { const td = S.TODAY(), tm = S.ymd(new Date(Date.now() + 864e5)); return d === td ? 'Today' : d === tm ? 'Tomorrow' : S.WD[S.dOf(d).getDay()] + ' ' + S.dLabel(d); };

/* ----------------------------------------------------------------- Today --
   Every step not done, of an item not archived, late or due up to the end of
   next week: Today (the late ones too, in red), Tomorrow, This week (to
   Sunday), Next week. A row: the day and the step; under it what it belongs
   to (Request, Project or Care, and its name). A tap opens its checklist. */
function screenToday(){
  const td = S.TODAY(), tm = S.ymd(new Date(Date.now() + 864e5)), we = S.weekEnd(), nwe = S.nextWeekEnd();
  const rows = [];
  for (const l of S.live('L')) { const o = owner(l); if (!o || o.status === 'Archived') continue;
    for (const s of stepsOf(l.id)) if (!s.done && s.due && s.due <= nwe) rows.push({ s, l, o, kind: S.splitParent(l.parent).kind }); }
  rows.sort((a, b) => a.s.due.localeCompare(b.s.due) || a.o.name.localeCompare(b.o.name));
  const sections = [['Today', (d) => d <= td], ['Tomorrow', (d) => d === tm], ['This week', (d) => d > tm && d <= we], ['Next week', (d) => d > we && d <= nwe]];
  const row = ({ s, o, kind }) => `<div class="srow" data-topen="${kind}|${esc(o.id)}"><span class="st"><span class="stx"><span class="when ${s.due < td ? 'late' : ''}">${esc(s.due < td ? S.dLabel(s.due) : s.due === td ? 'Today' : dayName(s.due))}</span> ${esc(s.text || '(no text)')}${s.repeat ? ' <span class="rp1">↻</span>' : ''}</span><span class="stk">${esc(LABEL[kind])} · ${esc(o.name)}</span></span><span class="chev">›</span></div>`;
  const lz = loose();
  return sections.map(([title, f]) => { const rs = rows.filter((r) => f(r.s.due));
      return `<div class="card"><h2><span class="ttl">${title}<span class="n">${rs.length}</span></span></h2>${rs.map(row).join('') || `<div class="empty">${title === 'Today' ? 'Nothing due today.' : 'Nothing.'}</div>`}</div>`; }).join('')
    + (lz.length ? `<div class="card"><h2><span class="ttl">Checklists with no owner<span class="n">${lz.length}</span></span></h2><div class="hint">Every checklist belongs to a project, a care item or a request: these need one.</div>${lz.map((l) => `<div class="trow"><span class="tn">${esc(l.title)}</span></div>`).join('')}</div>` : '');
}

/* ---------------------------------------------------- Requests, Projects --
   Two tabs: Current (all but the archived) and Archived. A filter (search,
   + / − on status, tag, person), saved views along the top, a sort (by the
   next date a step is due, or by name). Each row: its status, its name, its
   next date; its progress under it (and, for a project, its money). */
const listState = (scope) => { const L = ui.lists = ui.lists || {};
  if (!L[scope]) { const k = (store.ui.lists || {})[scope] || {}; L[scope] = { sub: k.sub || 'current', filter: k.filter || S.blankFilter(), view: k.view || 'all', sort: k.sort || 'date', fopen:false, fpick:null }; }
  return L[scope]; };
/* a row's next date: Past Due (red), Today, Tomorrow (blue), else 26/12/28 (year/month/day, grey) */
function listDate(d){
  const td = S.TODAY(), tm = S.ymd(new Date(Date.now() + 864e5));
  const [t, c] = d < td ? ['Past Due', 'past'] : d === td ? ['Today', 'soon'] : d === tm ? ['Tomorrow', 'soon'] : [d.slice(2).replace(/-/g, '/'), ''];
  return `<span class="when ${c}">${t}</span>`;
}
const SCOPE = { requests:{ kind:'request', key:'Q', title:'Requests', one:'request' }, projects:{ kind:'project', key:'P', title:'Projects', one:'project' } };
function screenList(scope){
  const D = SCOPE[scope], L = listState(scope), all = S.live(D.key), f = L.filter;
  const inSub = all.filter((r) => (r.status === 'Archived') === (L.sub === 'archived'));
  const rows = inSub.filter((r) => S.matches(r, f)).map((r) => { const l = listOf(S.parentOf(D.kind, r.id)); return { r, l, due: nextDue(l), p: progress(l ? stepsOf(l.id) : []) }; });
  rows.sort(L.sort === 'name' ? (a, b) => a.r.name.localeCompare(b.r.name)
    : (a, b) => (!a.due && !b.due ? 0 : !a.due ? 1 : !b.due ? -1 : a.due.localeCompare(b.due)) || a.r.name.localeCompare(b.r.name));
  const row = ({ r, due, p }) => `<div class="irow" data-iopen="${D.kind}|${esc(r.id)}">
      <div class="itop">${sdot(r.status)}<span class="tn">${esc(r.name || 'Untitled')}</span>${due ? listDate(due) : ''}<span class="sbar" title="${p.n ? p.d + '/' + p.n : ''}">${p.n ? S.progressBar(p) : ''}</span></div>
      </div>`;
  const nArch = all.filter((r) => r.status === 'Archived').length;
  return `
  <div class="subnav2">${[['current', 'Current'], ['archived', 'Archived']].map(([k, lab]) => `<button class="chip sm${L.sub===k?' on':''}" data-lsub="${k}">${lab}${k === 'archived' && nArch ? ' ' + nArch : ''}</button>`).join('')}</div>
  ${S.viewsBar(scope, L)}
  <div class="card">
    <h2><span class="ttl">${L.sub === 'archived' ? 'Archived' : D.title}<span class="n">${rows.length}</span></span>
      <span class="hbtns"><button class="chip on sm" data-lsort="${L.sort === 'date' ? 'name' : 'date'}">${L.sort === 'date' ? 'Date' : 'Name'}</button>
        <span class="fdrop"><button class="fbtn ${S.filterOn(f)?'act':''}" data-fopen="${L.fopen?0:1}">🔍</button>${L.fopen ? S.filterMenu(f, L, all) : ''}</span>
        ${L.sub === 'current' ? `<button class="gbtn" data-inew="${D.kind}" aria-label="New ${D.one}">+</button>` : ''}</span></h2>
    ${S.filterChips(f)}
    ${rows.map(row).join('') || `<div class="empty">${S.filterOn(f) ? 'Nothing matches the filter.' : L.sub === 'archived' ? 'Nothing archived.' : 'Nothing yet: + adds one.'}</div>`}
  </div>`;
}

/* ------------------------------------------------------------------ Care */
/* the care items shown, in their order */
const careShown = () => S.live('C').filter((c) => c.status !== 'Archived').sort((a, b) => (+a.order||0) - (+b.order||0) || a.name.localeCompare(b.name));
/* a red dot on a tile: a step late, or the last value of a reading out of its range */
const careAlert = (c) => { const l = listOf(S.parentOf('care', c.id)); return (l && stepsOf(l.id).some((s) => !s.done && s.due && s.due < S.TODAY())) || S.outOfRange(c).length > 0; };
function screenCare(){
  const ord = ui.careOrder, cs = ord ? ord.seq.map((id) => S.byId('C', id)).filter(Boolean) : careShown();
  return `<div class="card"><h2><span class="ttl">Care<span class="n">${cs.length}</span></span><span class="hbtns"><button class="chip sm${ord?' on':''}" data-corder="${ord?0:1}">${ord?'Done':'Reorder'}</button>${ord ? '' : '<button class="gbtn" data-inew="care" aria-label="New care item">+</button>'}</span></h2>
    ${ord ? '<div class="hint" style="margin-bottom:8px">Drag a tile to its place, then Done.</div>' : ''}
    <div class="cgrid${ord?' order':''}">${cs.map((c, i) => `<div class="ctile${ord && ord.drag===i?' lift':''}" ${ord ? `data-cdrag="${i}"` : `data-iopen="care|${esc(c.id)}"`} data-ctile="${i}"><span class="cic">${S.careIcon(c)}${careAlert(c) ? '<span class="calert"></span>' : ''}</span><span class="cname">${esc(c.name)}</span></div>`).join('')
      || '<div class="empty">Nothing yet: + adds a thing to look after.</div>'}</div></div>`;
}
function wireCareGrid(){
  const ord = ui.careOrder;
  S.on('corder', (v) => { if (v === '1') { ui.careOrder = { seq: careShown().map((c) => c.id), drag:null }; render(); return; }
    (ord.seq || []).forEach((id, i) => { const c = S.byId('C', id); if (c && +c.order !== i + 1) { c.order = i + 1; S.touch('C', c, true); } });
    ui.careOrder = null; S.save(); render(); });
  if (ord) document.querySelectorAll('[data-cdrag]').forEach((el) => {
    el.onpointerdown = (e) => { if (e && e.preventDefault) e.preventDefault(); ord.drag = +el.dataset.cdrag; render();
      const mv = (ev) => { let to = ord.drag;
        document.querySelectorAll('[data-ctile]').forEach((r) => { const b = r.getBoundingClientRect(); if (ev.clientX > b.left && ev.clientX < b.right && ev.clientY > b.top && ev.clientY < b.bottom) to = +r.dataset.ctile; });
        if (to !== ord.drag) { const [x] = ord.seq.splice(ord.drag, 1); ord.seq.splice(to, 0, x); ord.drag = to; render(); } };
      const up = () => { document.removeEventListener('pointermove', mv); document.removeEventListener('pointerup', up); document.removeEventListener('pointercancel', up); ord.drag = null; render(); };
      document.addEventListener('pointermove', mv); document.addEventListener('pointerup', up); document.addEventListener('pointercancel', up); }; });
}

/* -------------------------------------------------------- an item's page --
   The header: what it is, its name with ✏️, then its status (a tap shows the
   others), tags and people in a row. ✏️ opens the name, status, tags, people
   (a project: its budget target; a care item: its kind, info and secrets) and
   Delete. Then the tabs: Summary, and as icons Checklist, Budget, Updates,
   Guides. An item opens on its Summary (from Today: on its Checklist). */
const TAB_ICON = {
  check:'<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M7.5 12.5l3 3 6-6.5"/>',
  budget:'<path d="M12 2v20"/><path d="M17 6H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>',
  updates:'<circle cx="12" cy="12" r="10"/><path d="M12 7v6.5"/><path d="M12 17h.01"/>',
  guides:'<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z"/><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5"/>',
};
const TABS_ALL = [['summary', 'Summary'], ['check', 'Checklist'], ['data', 'Data'], ['budget', 'Budget'], ['updates', 'Updates'], ['pictures', 'Pictures'], ['plan', 'Plan'], ['guides', 'Guides']];
/* Data only on a care item that measures something (or has checks); Pictures and Plan on a project */
const tabsOf = (kind, it) => TABS_ALL.filter(([k]) => k === 'data' ? kind === 'care' && (S.readDefs(it.readings).length || S.checksOf(it.id).length) : k === 'pictures' || k === 'plan' ? kind === 'project' : true);
TAB_ICON.pictures = '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-8 8"/>';
TAB_ICON.plan = '<path d="M3 3h18v18H3z"/><path d="M3 12h7v9M14 3v8h7"/>';
TAB_ICON.data = '<path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 6-7"/>';
const guidesOf = (parent) => S.live('G').filter((g) => g.parent === parent).sort((a, b) => (+a.order||0) - (+b.order||0) || a.title.localeCompare(b.title));
const sectionsOf = (gid) => S.live('H').filter((h) => h.guide === gid).sort((a, b) => (+a.order||0) - (+b.order||0));
/* the step that comes next: the earliest due, else the first not done */
const nextStep = (steps) => { const open = steps.filter((s) => !s.done); return open.filter((s) => s.due).sort((a, b) => a.due.localeCompare(b.due))[0] || open[0] || null; };
function openPage(kind, id, tab){ ui.page = { kind, id, tab: tab || 'summary', section:null, meta:false, rep:null, delArm:null, statPick:false, drag:null, pending:{}, shown:{} }; ui.focus = null; if (typeof scrollTo === 'function') scrollTo(0, 0); render(); }
function newItem(kind){
  const key = KEY_OF_KIND[kind], rows = S.live(key), it = S.add(key, { name:'', status:'To Do', order: S.nextOrder(rows), created: S.NOW(), kind: kind === 'care' ? 'other' : kind === 'project' ? 'room' : undefined }, true);
  openPage(kind, it.id); ui.page.meta = true; ui.page.fresh = true; ui.focus = 'mName'; render();
}
/* Close: an item never named is not kept */
function closePage(){ const P = ui.page; if (!P) return;
  const it = S.byId(KEY_OF_KIND[P.kind], P.id), par = S.parentOf(P.kind, P.id);
  if (it && !String(it.name).trim()) { const l = listOf(par); if (l) S.remove('L', l, true); S.remove(KEY_OF_KIND[P.kind], it, true); }
  ui.page = null; render(); }
function pageItem(){ const P = ui.page; if (!P) return null; const it = S.byId(KEY_OF_KIND[P.kind], P.id); return it && !it.deleted ? it : null; }
function screenPage(){
  const P = ui.page, it = pageItem(); if (!it) { ui.page = null; return BODY[ui.tab](); }
  const par = S.parentOf(P.kind, it.id), l = listOf(par), steps = l ? stepsOf(l.id) : [], pr = progress(steps), armed = (k) => P.delArm === k;
  const upList = S.updatesOf(par), ups = upList.length, nk = costsOf(par).length, gs = guidesOf(par);
  const outN = P.kind === 'care' ? S.outOfRange(it).length : 0;
  const nPics = P.kind === 'project' ? S.picsOf(par).length : 0;
  const count = { pictures: nPics ? String(nPics) : '', data: outN ? String(outN) : '', check: pr.n ? pr.d + '/' + pr.n : '', budget: nk ? String(nk) : '', updates: ups ? String(ups) : '', guides: gs.length ? String(gs.length) : '' };
  const meta = P.meta ? `
    <div class="metabox">
      <div class="field"><label>Name</label><input id="mName" value="${esc(it.name)}" placeholder="${P.kind === 'request' ? 'What is to be dealt with' : P.kind === 'project' ? 'The project' : 'What to look after'}"></div>
      <div class="field"><label>Status</label><div class="chips">${S.STATUS_PC.map((s) => `<button class="chip sm${it.status===s?' on':''}" data-mstat="${esc(s)}">${sdot(s)}${esc(s)}</button>`).join('')}</div></div>
      <div class="field"><label>Description</label><textarea id="mDesc" placeholder="In a few words">${esc(it.description)}</textarea></div>
      ${P.kind !== 'care' ? `<div class="field"><label>Tags <span class="muted">comma-separated</span></label><input id="mTags" value="${esc((it.tags||[]).join(', '))}" autocapitalize="off"></div>
      <div class="field"><label>People <span class="muted">comma-separated</span></label><input id="mPeople" value="${esc((it.people||[]).join(', '))}"></div>` : ''}
      ${P.kind === 'project' ? `<div class="field"><label>Budget target</label><div class="li"><input class="a" id="mTarget" value="${esc(it.target)}" inputmode="decimal" placeholder="none"><button class="chip on sm" data-mcur="1">${S.SYM[it.cur || 'EUR']}</button></div></div>` : ''}
      ${P.kind === 'care' ? `<div class="field"><label>Kind</label><div class="kinds">${Object.keys(S.CARE_KINDS).map((k) => `<button class="kind${it.kind===k?' on':''}" data-mkind="${k}"><svg viewBox="0 0 24 24">${S.CARE_KINDS[k].icon}</svg>${esc(S.CARE_KINDS[k].label)}</button>`).join('')}</div></div>
      <div class="field"><label>Info <span class="muted">Label: value, one a line</span></label><textarea id="mInfo">${esc(it.info)}</textarea></div>
      <div class="field"><label>Secrets <span class="muted">hidden until shown</span></label><textarea id="mSecrets">${esc(it.secrets)}</textarea></div>
      <div class="field"><label>Readings <span class="muted">name | unit | range, one a line</span></label><textarea id="mReadings" placeholder="pH | | 7.0-7.4&#10;Electricity | kWh | meter">${esc(it.readings)}</textarea>
        <div class="hint">A range is low-high, -high or low-; "meter" is a counter: Data then shows the use per day.</div></div>` : ''}
      <div class="btnrow" style="margin-top:6px">${P.fresh ? '' : `<button class="btn danger${armed('item')?' arm':''}" data-mdel="1">${armed('item') ? 'Delete it?' : 'Delete'}</button>`}<button class="btn" data-mdone="1">Done</button></div>
    </div>` : `
    <div class="pkind">${P.kind === 'care' ? `<span class="cic sm">${S.careIcon(it)}</span>` : ''}${esc(LABEL[P.kind])}</div>
    <div class="ptitle"><h2>${esc(it.name)}</h2><button class="gbtn" data-mopen="1" aria-label="Edit">✏️</button></div>
    <div class="metarow"><button class="chip sm" data-mpick="1">${sdot(it.status)}${esc(it.status)}</button>${(it.tags||[]).map((g) => `<span class="cap">${esc(g)}</span>`).join('')}${(it.people||[]).map(capOf).join('')}</div>
    ${P.statPick ? `<div class="spick">${S.STATUS_PC.filter((s) => s !== it.status).map((s) => `<button class="chip sm" data-mstat="${esc(s)}">${sdot(s)}${esc(s)}</button>`).join('')}</div>` : ''}`;
  let body = '';
  if (P.tab === 'summary') body = summaryHtml(P, it, par, steps, pr, upList);
  if (P.tab === 'guides') body = guidesHtml(P, gs, it, par);
  if (P.tab === 'check') body = l ? S.checklistHtml(l, P) : S.checklistHtml({ id:'' }, P);
  if (P.tab === 'budget') body = S.budgetHtml(par, P, P.kind === 'project' ? it.target : null, it.cur);
  if (P.tab === 'updates') body = S.updatesHtml(par, P) + S.linksHtml(par, P);
  if (P.tab === 'data') body = S.dataHtml(it, P);
  if (P.tab === 'pictures') body = S.picturesHtml(par, P);
  if (P.tab === 'plan') body = S.planHtml(it, P);
  return `
  <div class="page item">
    ${P.check && P.tab === 'data' ? S.checkSheet(it, P) : ''}
    ${meta}
    <div class="ctabs itabs">${tabsOf(P.kind, it).map(([k, lab]) => `<button class="${P.tab===k?'on':''}${k==='summary'?' txt':''}" data-ptab="${k}" aria-label="${lab}">${k === 'summary' ? lab : `<svg viewBox="0 0 24 24">${TAB_ICON[k]}</svg>`}${count[k] ? `<span class="tn2">${esc(count[k])}</span>` : ''}</button>`).join('')}</div>
    ${body}
    <div class="stamp">${esc(LABEL[P.kind])}${it.created ? ' · Created ' + esc(S.dLabel(it.created)) : ''}${it.updated ? ' · Updated ' + esc(S.dLabel(it.updated)) : ''}</div>
    <div class="closebar"><button class="btn close" data-pclose="1">Close</button></div>
  </div>`;
}
/* Summary: status, tags, people; the description; the checklist's progress
   and its next step; the budget's progress; the last update. Each part opens
   its tab; a part with nothing in it is not shown. A care item's details and
   secrets are here too. */
function summaryHtml(P, it, par, steps, pr, ups){
  const nx = nextStep(steps), b = budget(costsOf(par)), t = P.kind === 'project' ? S.num(it.target) : null;
  const cur = it.cur || Object.keys(b)[0] || 'EUR', x = b[cur] || { total:0, paid:0, due:0 };
  /* the budget's bar: what is paid, of the target (a project with one), else of all the lines */
  const of = t != null ? t : x.total, bpct = of > 0 ? Math.min(100, Math.round(x.paid * 100 / of)) : 0;
  const kv = S.kvLines(it.info).filter(({ k }) => !(k && S.isOffPeak(k) && P.kind === 'care')), sec = S.kvLines(it.secrets), last = ups[0];
  const part = (k, title, inner) => `<div class="sumpart" data-sgo="${k}"><div class="sec"><span>${title}</span><span class="chev">›</span></div>${inner}</div>`;
  const cover = P.kind === 'project' ? S.coverOf(par) : null;
  return `
    ${cover ? `<button class="cover" data-sgo="pictures">${S.photoTag(cover.file, cover.caption)}</button>` : ''}
    ${String(it.description||'').trim() ? `<div class="desc">${esc(it.description)}</div>` : ''}
    ${pr.n ? part('check', 'Checklist', `<div class="ibar">${S.progressBar(pr)}<span class="pn">${pr.d}/${pr.n}</span></div>` + (nx ? `<div class="next"><span class="muted">Next:</span> ${esc(nx.text || '(no text)')}${nx.due ? ` <span class="when ${S.dueClass(nx.due)}">${esc(S.dLabel(nx.due))}</span>` : ''}</div>` : '<div class="next muted">All done.</div>')) : ''}
    ${x.total || t != null ? part('budget', 'Budget', `<div class="ibar">${S.progressBar({ pct: bpct })}<span class="pn">${bpct}%</span></div><div class="next">${esc(S.money(x.paid, cur))} paid${t != null ? ' of ' + esc(S.money(t, cur)) : ' of ' + esc(S.money(x.total, cur))}${x.due ? ' · ' + esc(S.money(x.due, cur)) + ' to pay' : ''}</div>`) : ''}
    ${S.linksOf(par).length ? `<div class="sec">Links</div><div class="lchips">${S.linkChips(par)}</div>` : ''}
    ${last ? part('updates', 'Last update', `<div class="next"><span class="when">${esc(S.dLabel(last.date))}</span> ${esc(last.text.length > 220 ? last.text.slice(0, 220) + '…' : last.text)}</div>`) : ''}
    ${P.kind === 'care' ? lastCheck(it) : ''}
    ${P.kind === 'care' ? S.wifiHtml(it, P) : ''}
    ${P.kind === 'care' ? S.offPeakHtml(it) : ''}
    ${P.kind === 'care' ? (kv.length ? `<div class="sec">Details</div>${kv.map(({ k, v }) => `<div class="kv">${k ? `<span class="k">${esc(k)}</span>` : ''}<span class="v">${esc(v)}</span></div>`).join('')}` : '')
      + (sec.length ? `<div class="sec">Secrets</div>${sec.map(({ k, v }, i) => `<div class="kv">${k ? `<span class="k">${esc(k)}</span>` : ''}<span class="v sv">${P.shown[i] ? esc(v) || '—' : v ? '••••••' : '—'}${v ? `<button class="chip sm" data-msec="${i}">${P.shown[i] ? 'Hide' : 'Show'}</button><button class="chip sm${P.copied === i ? ' on' : ''}" data-mcopy="${i}">${P.copied === i ? 'Copied' : 'Copy'}</button>` : ''}</span></div>`).join('')}` : '') : ''}`;
}
/* a care item's last check, on its summary: its values, out of range in red */
function lastCheck(c){
  const l = S.checksOf(c.id)[0]; if (!l) return '';
  const defs = S.readDefs(c.readings);
  return `<div class="sumpart" data-sgo="data"><div class="sec"><span>Last check</span><span class="chev">›</span></div><div class="next"><span class="when">${esc(S.dLabel(l.date))}</span> ${S.kvLines(l.values).map(({ k, v }) => { const x = defs.find((y) => S.same(y.name, k)), ok = x ? S.inRange(x, S.num(v)) : null;
    return `<span class="lv ${ok === false ? 'bad' : ''}">${esc(k)} <b>${esc(v)}</b>${x && x.unit ? ' ' + esc(x.unit) : ''}</span>`; }).join(' ')}</div></div>`;
}
/* Guides: each guide and its sections; a section opens to read, with the one before and after */
/* Guides: each guide, its sections and links. A guide can be pinned to a step
   or a cost line (a book shows on that line). ✏️ on a guide: its title, what it
   is pinned to, its links, Delete. A section opens to read, with the one before
   and after; Edit there: its title and its text (Markdown). */
function guidesHtml(P, gs, it, par){
  const armed = (k) => P.delArm === k;
  const h = P.section ? S.byId('H', P.section) : null;
  if (h && !h.deleted) { const all = sectionsOf(h.guide), i = all.findIndex((x) => x.id === h.id), g = S.byId('G', h.guide), prev = all[i-1], next = all[i+1];
    if (P.sedit) return `<div class="guide"><button class="chip sm" data-gsback="1">‹ ${esc(g ? g.title : 'Guide')}</button>
      <div class="field"><label>Title</label><input id="hTitle" value="${esc(h.title)}"></div>
      <div class="field"><label>Text <span class="muted">Markdown: - lists, **bold**, > a note, | a | b | tables, ![caption](photo.jpg)</span></label><textarea id="hText" class="tall">${esc(h.text)}</textarea></div>
      <div class="btnrow"><button class="btn danger${armed('H:'+h.id)?' arm':''}" data-hdel="${esc(h.id)}">${armed('H:'+h.id) ? 'Delete it?' : 'Delete'}</button><button class="btn" data-hdone="1">Done</button></div></div>`;
    return `<div class="guide"><div class="gbar"><button class="chip sm" data-gsback="1">‹ ${esc(g ? g.title : 'Guide')}</button><button class="chip sm" data-hedit="1">Edit</button></div>
      <h3 class="gtitle">${esc(h.order ? h.order + '. ' : '')}${esc(h.title)}</h3>${S.md(h.text) || '<div class="empty">Nothing written yet: Edit.</div>'}
      <div class="btnrow" style="margin-top:14px">${prev ? `<button class="btn" data-gsopen="${esc(prev.id)}">‹ ${esc(prev.title)}</button>` : ''}${next ? `<button class="btn" data-gsopen="${esc(next.id)}">${esc(next.title)} ›</button>` : ''}</div></div>`; }
  const steps = (listOf(par) ? stepsOf(listOf(par).id) : []), costs = costsOf(par).sort(S.byOrder);
  const pinLabel = (k) => { const [t, id] = String(k || '').split(':'), r = t === 'S' ? steps.find((x) => x.id === id) : t === 'K' ? costs.find((x) => x.id === id) : null; return r ? (t === 'S' ? 'Step: ' + r.text : 'Cost: ' + r.name) : ''; };
  const one = (g) => {
    const head = P.gedit === g.id ? `
      <div class="metabox">
        <div class="field"><label>Title</label><input id="gTitle" value="${esc(g.title)}"></div>
        <div class="field"><label>Pinned to <span class="muted">a book shows on that line</span></label><select id="gPin"><option value="">Nothing</option>${
          steps.map((x) => `<option value="S:${esc(x.id)}"${g.pinned === 'S:' + x.id ? ' selected' : ''}>Step: ${esc(x.text)}</option>`).join('')}${
          costs.map((x) => `<option value="K:${esc(x.id)}"${g.pinned === 'K:' + x.id ? ' selected' : ''}>Cost: ${esc(x.name)}</option>`).join('')}</select></div>
        ${S.linksHtml('guide:' + g.id, P)}
        <div class="btnrow" style="margin-top:8px"><button class="btn danger${armed('G:'+g.id)?' arm':''}" data-gdel="${esc(g.id)}">${armed('G:'+g.id) ? 'Delete the guide?' : 'Delete'}</button><button class="btn" data-gdone="1">Done</button></div>
      </div>` : `<div class="sec gsec${P.gfocus === g.id ? ' focus' : ''}"><span>${esc(g.title)}${g.pinned && pinLabel(g.pinned) ? ` <span class="muted pinl">· ${esc(pinLabel(g.pinned))}</span>` : ''}</span><button class="chip sm" data-gedit="${esc(g.id)}">✏️</button></div>
      ${S.linksOf('guide:' + g.id).length ? `<div class="lchips">${S.linkChips('guide:' + g.id)}</div>` : ''}`;
    return head + sectionsOf(g.id).map((x) => `<div class="trow" data-gsopen="${esc(x.id)}"><span class="gnum">${esc(x.order)}</span><span class="tn">${esc(x.title || 'Untitled')}</span><span class="chev">›</span></div>`).join('')
      + `<button class="chip sm add gadd" data-hadd="${esc(g.id)}">+ Section</button>`;
  };
  return (gs.map(one).join('') || '<div class="empty">No guide yet.</div>')
    + `<div class="li new gnew"><input id="gIn" value="${esc(P.pending.gIn || '')}" placeholder="A new guide: its title, then Enter" enterkeyhint="done"></div>`;
}
S.pageItemName = () => (pageItem() || {}).name || 'Slate';
/* a picture full screen: its caption, tag and day; ‹ › to the others of the same list */
function viewerHtml(){
  const V = ui.viewer, pic = V && S.byId('I', V.ids[V.i]); if (!pic) return '';
  return `<div class="viewer"><div class="vtop"><span>${esc([pic.caption, pic.tag, pic.group, pic.taken ? S.dLabel(pic.taken) : ''].filter(Boolean).join(' · '))}</span><button class="vclose" data-vwclose="1" aria-label="Close">×</button></div>
    <div class="vimg">${S.photoTag(pic.file, pic.caption)}</div>
    ${V.ids.length > 1 ? `<div class="vnav"><button class="btn" data-vwgo="-1" ${V.i ? '' : 'disabled'}>‹</button><span class="muted">${V.i + 1} / ${V.ids.length}</span><button class="btn" data-vwgo="1" ${V.i < V.ids.length - 1 ? '' : 'disabled'}>›</button></div>` : ''}</div>`;
}
S.openViewer = (ids, id) => { ui.viewer = { ids, i: Math.max(0, ids.indexOf(id)) }; render(); };
function wirePage(){
  const P = ui.page, it = pageItem(); if (!it) return;
  const key = KEY_OF_KIND[P.kind], par = S.parentOf(P.kind, it.id), keep = () => { S.touch(key, it, true); };
  const done = () => { P.delArm = null; render(); };
  S.on('pclose', () => { settle(); closePage(); });
  S.on('picopen', (id) => { const u = S.live('U').find((x) => (x.pictures || []).includes(id)); S.openViewer(u ? u.pictures : [id], id); });
  S.on('ptab', (k) => { settle(); P.tab = k; P.rep = null; done(); });
  S.on('mopen', () => { P.meta = true; P.statPick = false; ui.focus = 'mName'; done(); });
  S.on('mdone', () => { P.meta = false; P.fresh = false; done(); });
  S.on('mpick', () => { P.statPick = !P.statPick; done(); });
  S.on('mstat', (s) => { it.status = s; P.statPick = false; keep(); done(); });
  S.field('mName', (v) => { it.name = v; const l = listOf(par); if (l) { l.title = v; S.touch('L', l, true); } keep(); });
  S.field('mTags', (v) => { it.tags = S.list(v); keep(); });
  S.field('mPeople', (v) => { it.people = S.list(v); keep(); });
  S.field('mTarget', (v) => { const n = S.num(v); it.target = n == null ? '' : n; keep(); });
  S.on('mcur', () => { it.cur = (it.cur || 'EUR') === 'EUR' ? 'USD' : 'EUR'; keep(); done(); });
  S.on('mkind', (k) => { it.kind = k; if (!String(it.secrets||'').trim() && S.CARE_KINDS[k].secrets) it.secrets = S.CARE_KINDS[k].secrets; if (!String(it.readings||'').trim() && S.CARE_KINDS[k].readings) it.readings = S.CARE_KINDS[k].readings; keep(); done(); });
  S.field('mInfo', (v) => { it.info = v; keep(); });
  S.field('mDesc', (v) => { it.description = v; keep(); });
  /* the summary's parts open their tab; a guide's section opens to read */
  S.on('sgo', (k) => { P.tab = k; done(); });
  S.on('gsopen', (id) => { P.section = id; P.sedit = false; if (typeof scrollTo === 'function') scrollTo(0, 0); done(); });
  S.on('gsback', () => { P.section = null; P.sedit = false; done(); });
  /* writing guides */
  if (P.tab === 'guides') {
    const gi = document.getElementById('gIn');
    if (gi) { gi.oninput = () => { P.pending.gIn = gi.value; };
      gi.onkeydown = (e) => { if (e.key !== 'Enter') return; if (e.preventDefault) e.preventDefault(); const t = String(P.pending.gIn || '').trim(); if (!t) return;
        const g = S.add('G', { parent: par, title: t, order: S.nextOrder(guidesOf(par)) }, true); P.pending.gIn = ''; P.gedit = g.id; done(); }; }
    S.on('gedit', (id) => { P.gedit = P.gedit === id ? null : id; done(); });
    S.on('gdone', () => { P.gedit = null; done(); });
    const g = P.gedit ? S.byId('G', P.gedit) : null;
    if (g) { S.field('gTitle', (v) => { g.title = v; S.touch('G', g, true); });
      const pin = document.getElementById('gPin'); if (pin) pin.onchange = () => { g.pinned = pin.value; S.touch('G', g, true); render(); };
      S.wireLinks('guide:' + g.id, P);
      S.on('gdel', (id) => S.twoTap(P, 'G:' + id, () => { for (const x of sectionsOf(id)) S.remove('H', x, true); S.remove('G', g, true); P.gedit = null; done(); })); }
    S.on('hadd', (gid) => { const h = S.add('H', { guide: gid, title: '', text: '', order: S.nextOrder(sectionsOf(gid)) }, true); P.section = h.id; P.sedit = true; ui.focus = 'hTitle'; done(); });
    const h = P.section ? S.byId('H', P.section) : null;
    if (h) { S.on('hedit', () => { P.sedit = true; done(); });
      S.on('hdone', () => { P.sedit = false; done(); });
      S.field('hTitle', (v) => { h.title = v; S.touch('H', h, true); });
      S.field('hText', (v) => { h.text = v; S.touch('H', h, true); });
      S.on('hdel', (id) => S.twoTap(P, 'H:' + id, () => { S.remove('H', h, true); P.section = null; P.sedit = false; done(); })); }
  }
  S.on('gsec', (n) => { const h = S.byId('H', P.section), sec = h && sectionsOf(h.guide).find((x) => String(x.order) === String(n)); if (sec) { P.section = sec.id; if (typeof scrollTo === 'function') scrollTo(0, 0); } done(); });
  S.field('mSecrets', (v) => { it.secrets = v; keep(); });
  S.field('mReadings', (v) => { it.readings = v; keep(); });
  S.on('wqr', () => { P.qr = !P.qr; render(); });
  S.on('msec', (i) => { P.shown[i] = !P.shown[i]; render(); });
  /* a secret to the clipboard without showing it; "Copied" for a moment */
  S.on('mcopy', (i) => { const s = S.kvLines(it.secrets)[+i]; if (!s) return;
    if (typeof navigator !== 'undefined' && navigator.clipboard) navigator.clipboard.writeText(s.v).catch(() => {});
    P.copied = +i; render(); setTimeout(() => { if (P.copied === +i) { P.copied = null; render(); } }, 1500); });
  S.on('mdel', () => S.twoTap(P, 'item', () => { const l = listOf(par); if (l) S.remove('L', l, true); S.remove(key, it, true); ui.page = null; render(); }));
  if (P.tab === 'check') { const l = listFor(P.kind, it); S.wireChecklist(l, P); }
  if (P.tab === 'budget') S.wireBudget(par, P);
  if (P.tab === 'updates') { S.wireUpdates(par, P); S.wireLinks(par, P); }
  if (P.tab === 'data') S.wireData(it, P);
  if (P.tab === 'pictures') S.wirePictures(par, P);
  if (P.tab === 'plan') S.wirePlan(it);
  /* what is half-typed counts, on a tab change and on Close */
  function settle(){ if (P.pending.stIn) S.addStep(listFor(P.kind, it), P); if (P.pending.knIn || P.pending.kaIn) S.addCost(par, P); if (P.pending.upIn) S.addUpdate(par, P); }
}

/* Install on this phone: the browser's own prompt when it offers one (Android
   Chrome), else where to find it (Safari: Share › Add to Home Screen). Hidden
   once Slate runs from the home screen. */
const standalone = () => (typeof matchMedia === 'function' && matchMedia('(display-mode: standalone)').matches) || (typeof navigator !== 'undefined' && navigator.standalone === true);
let INSTALL_EVT = null;
if (typeof window.addEventListener === 'function') window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); INSTALL_EVT = e; });
function screenSettings(){
  const b = store.backend, st = S.syncState, io = ui.io;
  return `
  ${standalone() ? '' : `<div class="card"><h2>This phone</h2><div class="hint">Slate opens like an app from the home screen, full screen and offline.</div>
    <button class="btn primary" style="width:100%;margin-top:10px" data-install="1">Install on this phone</button>${ui.installHint ? `<div class="status ok">${esc(ui.installHint)}</div>` : ''}</div>`}
  <div class="card"><h2>Spreadsheet</h2>
    <div class="hint">Slate 2 has a sheet and script of its own. Slate 1 is still at /slate/v1/, with its own.</div>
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

const BODY = { today:screenToday, requests:() => screenList('requests'), projects:() => screenList('projects'), care:screenCare, settings:screenSettings };
function render(){
  const at = ui.tab === 'settings' ? ui.last || 'today' : ui.tab;
  document.getElementById('nav').innerHTML = BAR.map(([k, label]) => `<button class="${at===k?'active':''}" data-tab="${k}"><span class="ico"><svg viewBox="0 0 24 24">${ICONS[k]}</svg></span>${label}</button>`).join('');
  document.getElementById('appTitle').innerHTML = `<span data-about="1">Slate<span class="dot">.</span></span>`;
  document.getElementById('setBtn').innerHTML = `<button class="hdrbtn${ui.tab==='settings'?' on':''}" data-tab="${ui.tab==='settings' ? at : 'settings'}" aria-label="Settings"><svg viewBox="0 0 24 24">${ICONS.gear}</svg></button>`;
  const sd = document.getElementById('syncDot');
  if (sd) sd.innerHTML = S.connected() && store.stale ? `<button class="chip sm on" data-reload="1" style="background:var(--bad);border-color:var(--bad)">Reload</button>` : S.connected() && store.dirty.length ? `<span class="syncdot">${store.dirty.length} waiting</span>` : '';
  const body = ui.page && ui.tab !== 'settings' ? screenPage() : (BODY[ui.tab] || screenToday)();
  paint(document.getElementById('tabs'), `<div class="tab">${ui.about ? aboutSheet() : ''}${ui.viewer ? viewerHtml() : ''}${S.compareHtml()}${S.floorHtml()}${body}</div>`);
  if (ui.about) ui.about.fresh = false;
  wire();
  S.loadWanted();
  /* an update's box is as tall as its text */
  const tabsEl = document.getElementById('tabs');
  if (tabsEl && typeof tabsEl.querySelectorAll === 'function') tabsEl.querySelectorAll('.upd2 textarea, .metabox textarea').forEach((ta) => {
    const fit = () => { ta.style.height = 'auto'; ta.style.height = (ta.scrollHeight + 2) + 'px'; }; fit(); if (!ta._fit) { ta._fit = true; ta.addEventListener('input', fit); } });
  const fo = ui.focus || (ui.page && ui.page.focus);
  if (fo) { ui.focus = null; if (ui.page) ui.page.focus = null; const f = document.getElementById(fo);
    if (f && f.focus && (typeof document.activeElement === 'undefined' || document.activeElement !== f)) { f.focus(); try { const n = String(f.value||'').length; if (f.setSelectionRange) f.setSelectionRange(n, n); } catch (e) {} } }
}
S.render = render;

/* About, from the name: which version runs, which one the sheet answers with,
   when it last synced; a hard reload and a sync. */
function aboutSheet(){
  const st = S.syncState;
  return `
  <div class="sheetwrap">
    <div class="scrim" data-aboutclose="1"></div>
    <div class="sheet${ui.about.fresh?' enter':''}">
      <h3>Slate<span style="color:var(--accent)">.</span></h3>
      <div class="rows">
        <div class="row"><span class="k">App</span><span class="v">Slate 2 · v${S.APP_VERSION}</span></div>
        <div class="row"><span class="k">Backend</span><span class="v">${store.backendVersion ? 'v' + esc(store.backendVersion) : '—'}</span></div>
        <div class="row"><span class="k">Synced</span><span class="v">${store.syncedAt ? esc(S.dLabel(store.syncedAt)) + ' ' + new Date(store.syncedAt).toTimeString().slice(0, 5) : 'never'}</span></div>
      </div>
      <div class="btnrow" style="margin-top:10px"><button class="btn" data-reload="1">Hard reload</button><button class="btn primary" data-bksync="1" ${S.connected()?'':'disabled'}>Sync</button></div>
      ${st.msg ? `<div class="status ${st.bad?'bad':'ok'}">${esc(st.msg)}</div>` : ''}
      <div class="foot"><button class="btn close" style="flex:1" data-aboutclose="1">Close</button></div>
    </div>
  </div>`;
}

async function hardReload(){
  try {
    if (navigator.serviceWorker) for (const r of await navigator.serviceWorker.getRegistrations()) if (r.scope === new URL('./', location.href).href) await r.unregister();
    if (typeof caches !== 'undefined') for (const k of await caches.keys()) if (k.startsWith('slate2-v')) await caches.delete(k);
  } catch (e) { /* nothing to clear */ }
  location.reload();
}
const on = (attr, f) => document.querySelectorAll('[data-'+attr+']').forEach((el)=>el.onclick=(e)=>{ if (e && e.stopPropagation) e.stopPropagation(); return f(el.dataset[attr], el, e); });
function wire(){
  const on = S.on;
  on('tab', (v) => { if (ui.page) { const P = ui.page; if (P.pending.stIn || P.pending.knIn || P.pending.kaIn || P.pending.upIn) { /* kept on the page: Close settles it */ } }
    if (v !== 'settings') { ui.last = v; store.ui.tab = v; S.save(); if (v !== ui.tab || !ui.page) ui.page = null; else ui.page = null; }
    ui.tab = v; ui.io = null; render(); });
  on('reload', hardReload);
  on('about', () => { ui.about = { fresh:true }; render(); });
  on('vwclose', () => { ui.viewer = null; render(); });
  S.wireOverlays();
  if (ui.floor) S.pushFloor();
  on('vwgo', (d) => { const V = ui.viewer; if (V) { V.i = Math.max(0, Math.min(V.ids.length - 1, V.i + +d)); render(); } });
  on('aboutclose', () => { ui.about = null; render(); });
  /* Today's rows: the item's checklist; a list's rows and a care tile: the item's page */
  on('topen', (v) => { const [kind, id] = v.split('|'); ui.tab = kind === 'request' ? 'requests' : kind === 'project' ? 'projects' : 'care'; store.ui.tab = ui.tab; S.save(); openPage(kind, id, 'check'); });
  on('iopen', (v) => { const [kind, id] = v.split('|'); openPage(kind, id, 'summary'); });
  on('inew', (kind) => newItem(kind));
  if (ui.tab === 'care' && !ui.page) wireCareGrid();
  for (const scope of ['requests', 'projects']) if (ui.tab === scope && !ui.page) {
    const L = listState(scope);
    S.wireFilter(scope, L);
    on('lsub', (k) => { L.sub = k; L.fopen = false; store.ui.lists = store.ui.lists || {}; store.ui.lists[scope] = { sub: L.sub, filter: L.filter, view: L.view, sort: L.sort }; S.save(); render(); });
    on('lsort', (k) => { L.sort = k; store.ui.lists = store.ui.lists || {}; store.ui.lists[scope] = { sub: L.sub, filter: L.filter, view: L.view, sort: L.sort }; S.save(); render(); });
  }
  if (ui.page && ui.tab !== 'settings') wirePage();
  /* settings */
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
  on('install', async () => {
    if (INSTALL_EVT) { const e = INSTALL_EVT; INSTALL_EVT = null; e.prompt(); try { await e.userChoice; } catch (x) {} render(); return; }
    ui.installHint = /iphone|ipad/i.test((typeof navigator !== 'undefined' && navigator.userAgent) || '') ? 'In Safari: Share › Add to Home Screen.' : 'Browser menu (⋮) › Install app, or Add to Home Screen.'; render(); });
}

S.boot = function(){
  S.dropStrays();
  render();
  if (S.connected()) S.syncNow(true);
  if (typeof document.addEventListener === 'function') document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && S.connected()) S.syncNow(true); });
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
};
})(window.S2 = window.S2 || {});
