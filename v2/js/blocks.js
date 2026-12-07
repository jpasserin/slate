/* blocks.js — Slate 2: the parts every page is made of, written once.

   Checklist (steps), Budget (cost lines), Updates (dated notes), the filter
   with its saved views, and the repeat panel. Each is a pair: html(...) draws
   it, wire...(...) attaches what a tap or a key does. Rows are edited where
   they stand (every letter kept as it is typed), added in the empty line at
   the bottom, dragged by their handle, deleted with two taps (× asks first).

   P is the open page's own state (which repeat panel is open, which × is
   armed, what is half-typed in the empty lines); it lives in S.ui.page. */
(function (S) {
const { esc } = S;

/* --------------------------------------------------------------- kinds --
   Care items: an icon, and what a new one starts with. Nothing about the
   house is in the code: only the kinds. */
const CARE_KINDS = {
  pool:     { label:'Pool', icon:'<path d="M2 17c2 0 2.5-1.5 5-1.5s3 1.5 5 1.5 2.5-1.5 5-1.5 3 1.5 5 1.5M2 21c2 0 2.5-1.5 5-1.5s3 1.5 5 1.5 2.5-1.5 5-1.5 3 1.5 5 1.5"/><path d="M8 14V5a2 2 0 0 1 4 0M14 14V5a2 2 0 0 1 4 0M8 8h6M8 11.5h6"/>',
    readings:'pH | | 7.0-7.4\nChlorine | mg/L | 1-3\nSalt | g/L | 3-5\nStabilizer | mg/L | 20-30\nAlkalinity | mg/L | 80-120\nWater temp | °C |\nPressure | psi | -20' },
  ac:       { label:'AC units', icon:'<path d="M12 2v20M3.5 7l17 10M3.5 17l17-10M9.5 3.5L12 6l2.5-2.5M9.5 20.5L12 18l2.5 2.5"/>' },
  camera:   { label:'Cameras', icon:'<rect x="2" y="7" width="14" height="10" rx="2"/><path d="M16 10.5l6-3.5v10l-6-3.5"/><circle cx="9" cy="12" r="2.5"/>' },
  internet: { label:'Internet', icon:'<path d="M2 8.8a15 15 0 0 1 20 0M5 12.6a10 10 0 0 1 14 0M8.5 16.3a5 5 0 0 1 7 0"/><circle cx="12" cy="19.6" r="1"/>', secrets:'Wifi name:\nWifi password:' },
  alarm:    { label:'Alarm', icon:'<path d="M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6z"/><path d="M9 12l2 2 4-4"/>', secrets:'Code:' },
  softener: { label:'Water softener', icon:'<rect x="6" y="3" width="12" height="18" rx="4"/><path d="M12 8.5s2.5 2.6 2.5 4.4a2.5 2.5 0 0 1-5 0c0-1.8 2.5-4.4 2.5-4.4z"/>', readings:'Salt added | kg |\nHardness | °f |' },
  heater:   { label:'Water heater', icon:'<path d="M12 3c1 3.5 5 5.5 5 10a5 5 0 0 1-10 0c0-2.5 1.5-4 2.5-5 .3 2 1.2 3 2.2 3C11 9 11 6 12 3z"/>', readings:'Temperature | °C |' },
  energy:   { label:'Energy', icon:'<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>', readings:'Electricity | kWh | meter' },
  water:    { label:'Water', icon:'<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/>', readings:'Water | m³ | meter' },
  garden:   { label:'Garden', icon:'<path d="M5 20c0-8.5 6-15 15-15 0 9-6 15-14.5 15"/><path d="M5 20l8.5-8.5"/>' },
  car:      { label:'Car', icon:'<path d="M3 16v-4l2.5-5h13l2.5 5v4z"/><circle cx="7.5" cy="16.5" r="2"/><circle cx="16.5" cy="16.5" r="2"/>' },
  appliance:{ label:'Appliance', icon:'<rect x="4" y="2" width="16" height="20" rx="2"/><circle cx="12" cy="13" r="4.5"/><path d="M7 5.5h2"/>' },
  gate:     { label:'Gate', icon:'<path d="M3 21V6M21 21V6M3 9h18M3 15h18M8 9v6M13 9v6M18 9v6"/>' },
  other:    { label:'Other', icon:'<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.6 2.6-2.4-.6-.6-2.4z"/>' },
};
const kindOf = (c) => CARE_KINDS[c.kind] || CARE_KINDS.other;
const careIcon = (c) => `<svg viewBox="0 0 24 24">${kindOf(c).icon}</svg>`;

/* ------------------------------------------------------------- helpers */
const on = (attr, f) => document.querySelectorAll('[data-'+attr+']').forEach((el)=>el.onclick=(e)=>{ if (e && e.stopPropagation) e.stopPropagation(); return f(el.dataset[attr.replace(/-(.)/g, (m, c) => c.toUpperCase())], el, e); });
const field = (id, set) => { const el = document.getElementById(id); if (el) el.oninput = () => set(el.value); return el; };
const xBtn = (attr, id, armed) => `<span class="x${armed?' arm':''}" data-${attr}="${esc(id)}">${armed ? 'Delete?' : '×'}</span>`;
/* two taps: the first arms the line's ×, the second does it */
const twoTap = (P, key, act) => { if (P.delArm !== key) { P.delArm = key; S.render(); return; } P.delArm = null; act(); };
const byOrder = (a, b) => (+a.order||0) - (+b.order||0);
const nextOrder = (rows) => rows.reduce((m, r) => Math.max(m, +r.order||0), 0) + 1;
/* a list's rows in a new order: from at `from` goes to `to`; the orders are
   written back 1, 2, 3… and only the rows whose order changed go up */
function moveRow(k, rows, from, to){
  if (from === to || to < 0 || to >= rows.length || from < 0 || from >= rows.length) return false;
  const seq = rows.slice(); const [m] = seq.splice(from, 1); seq.splice(to, 0, m);
  seq.forEach((r, i) => { if (+r.order !== i + 1) { r.order = i + 1; S.touch(k, r, true); } });
  return true;
}
/* drag a row by its handle (pointer), the rows' order taken from where it lands */
function dragRows(P, handle, rowAttr, k, rowsNow){
  document.querySelectorAll('[data-' + handle + ']').forEach((el)=>{
    el.onpointerdown = (ev0) => {
      if (ev0 && ev0.preventDefault) ev0.preventDefault();
      if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
      let id = el.dataset[handle.replace(/-(.)/g, (m, c) => c.toUpperCase())]; P.drag = id; S.render();
      const mv = (ev) => { const rows = rowsNow(); let to = rows.findIndex((r) => r.id === id);
        document.querySelectorAll('[data-' + rowAttr + ']').forEach((r)=>{ const b = r.getBoundingClientRect(); if (ev.clientY > b.top && ev.clientY < b.bottom) to = rows.findIndex((x) => x.id === r.dataset[rowAttr.replace(/-(.)/g, (m, c) => c.toUpperCase())]); });
        if (moveRow(k, rows, rows.findIndex((r) => r.id === id), to)) S.render(); };
      const up = () => { document.removeEventListener('pointermove', mv); document.removeEventListener('pointerup', up); document.removeEventListener('pointercancel', up); P.drag = null; S.save(); S.render(); };
      document.addEventListener('pointermove', mv); document.addEventListener('pointerup', up); document.addEventListener('pointercancel', up);
    }; });
}

/* ------------------------------------------------------------ the repeat --
   A step can come back: every N days, weeks (on the weekdays picked), months
   (on its day, or its weekday), or years. Ticked, it moves on to its next date. */
function repeatPanel(st){
  const r = st.repeat; if (!r) return '';
  const d = S.dOf(st.due || S.TODAY()), dd = d.getDate(), lastWk = dd + 7 > S.lastDay(d.getFullYear(), d.getMonth());
  const unitChips = ['day','week','month','year'].map((u)=>`<button class="chip sm${r.unit===u?' on':''}" data-prunit="${u}">${u}${r.n>1?'s':''}</button>`).join('');
  let onTxt = '';
  if (r.unit==='week') onTxt = [1,2,3,4,5,6,0].map((w)=>`<button class="chip sm${r.days.includes(w)?' on':''}" data-prwd="${w}">${S.WD[w]}</button>`).join('');
  if (r.unit==='month') onTxt = [['date', 'the ' + S.ORD(dd)], ['weekday', 'the ' + S.ORD(Math.ceil(dd/7)) + ' ' + S.WD[d.getDay()]]]
      .concat(dd === S.lastDay(d.getFullYear(), d.getMonth()) ? [['lastday', 'the last day']] : [], lastWk ? [['lastwd', 'the last ' + S.WD[d.getDay()]]] : [])
      .map(([k, lab])=>{ const cur = r.by==='weekday' ? (r.nth===-1 ? 'lastwd' : 'weekday') : (r.day===-1 ? 'lastday' : 'date');
        return `<button class="chip sm${cur===k?' on':''}" data-prby="${k}">${esc(lab)}</button>`; }).join('');
  if (r.unit==='year') onTxt = `<span class="muted" style="font-size:12px">on ${dd} ${S.MON[d.getMonth()]}</span>`;
  return `
    <div class="reppanel">
      <div class="rrow"><span>Every</span><input id="tRn" inputmode="numeric" value="${r.n}">${unitChips}</div>
      ${onTxt ? `<div class="rrow"><span>on</span>${onTxt}</div>` : ''}
      <div class="rrow"><span class="muted" style="flex:1">${esc(S.repeatText(r))} · next ${esc(S.dLabel(st.due))}</span><button class="chip sm add" data-proff="1">No repeat</button></div>
    </div>`;
}

/* ------------------------------------------------------------ checklist */
const progressBar = (p) => `<div class="bbar"><i class="${p.pct===100?'full':''}" style="width:${p.pct}%"></i></div>`;
function checklistHtml(list, P){
  const steps = S.stepsOf(list.id), pr = S.progress(steps);
  return `
    ${pr.n ? progressBar(pr) : ''}
    ${steps.map((s) => `
    <div class="li${s.done?' done':''}${P.drag===s.id?' lift':''}" data-srow="${esc(s.id)}"><span class="drag l" data-sdrag="${esc(s.id)}">⠿</span><span class="ck${s.done?' on':''}" data-sck="${esc(s.id)}">${s.done?'✓':''}</span>
      <input class="t" id="st-${esc(s.id)}" value="${esc(s.text)}"><input class="d" type="date" id="sd-${esc(s.id)}" value="${esc(s.due)}"><button class="rp${s.repeat?' on':''}" data-srep="${esc(s.id)}" aria-label="Repeat">↻</button>${pinBtn('S:' + s.id)}${xBtn('sx', s.id, P.delArm==='S:'+s.id)}</div>
    ${s.repeat && P.rep!==s.id ? `<div class="rept ed" data-srep="${esc(s.id)}">↻ ${esc(S.repeatText(s.repeat))}${s.last ? ' · last ' + esc(S.dLabel(s.last)) : ''}</div>` : ''}${P.rep===s.id ? repeatPanel(s) : ''}`).join('')}
    <div class="li new"><span class="drag l" style="visibility:hidden">⠿</span><span class="ck" style="opacity:.35"></span><input id="stIn" value="${esc(P.pending.stIn||'')}" placeholder="Add a step" enterkeyhint="done"></div>`;
}
/* the guide pinned to a line (a step "S:id", a cost "K:id"), if any: a book that opens it */
const pinnedOf = (key) => S.live('G').find((g) => g.pinned === key) || null;
const pinBtn = (key) => { const g = pinnedOf(key); return g ? `<button class="pinb" data-gpin="${esc(g.id)}" aria-label="Guide: ${esc(g.title)}"><svg viewBox="0 0 24 24"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z"/><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5"/></svg></button>` : ''; };
const wirePins = (P) => on('gpin', (id) => { P.tab = 'guides'; P.section = null; P.gfocus = id; S.render(); });
function wireChecklist(list, P){
  const steps = S.stepsOf(list.id), byId = (id) => steps.find((s) => s.id === id);
  const done = () => { P.delArm = null; S.render(); };
  steps.forEach((s) => {
    field('st-' + s.id, (v) => { s.text = v; S.touch('S', s, true); });
    /* a new date re-sets what a repeat falls on (the 12th, the 2nd Tue, 12 Nov) */
    field('sd-' + s.id, (v) => { s.due = v; if (s.repeat && v) s.repeat = S.anchored(s.repeat, v); S.touch('S', s, true); });
  });
  const add = document.getElementById('stIn');
  if (add) { add.oninput = () => { P.pending.stIn = add.value; };
    add.onkeydown = (e) => { if (e.key !== 'Enter') return; if (e.preventDefault) e.preventDefault(); addStep(list, P); P.focus = 'stIn'; done(); }; }
  on('sck', (id) => { const s = byId(id); if (!s) return; S.tickStep(s); S.touch('S', s, true); done(); });
  on('sx', (id) => twoTap(P, 'S:' + id, () => { const s = byId(id); if (s) { S.remove('S', s, true); if (P.rep === id) P.rep = null; } done(); }));
  /* ↻ turns a repeat on (dated today if it had no date) and opens it; again, closes it */
  on('srep', (id) => { const s = byId(id); if (!s) return;
    if (!s.repeat) { if (!s.due) s.due = S.TODAY(); s.repeat = S.anchored({ n:1, unit:'week', days:[] }, s.due); s.done = false; P.rep = id; S.touch('S', s, true); }
    else P.rep = P.rep === id ? null : id;
    done(); });
  const R = P.rep ? byId(P.rep) : null;
  if (R && R.repeat) {
    const keep = () => { S.touch('S', R, true); done(); };
    const rn = document.getElementById('tRn');
    if (rn) { rn.oninput = () => { const v = parseInt(rn.value, 10); if (v > 0) { R.repeat.n = Math.min(v, 99); S.touch('S', R, true); } }; rn.onchange = () => S.render(); }
    on('prunit', (u) => { R.repeat = S.anchored({ ...R.repeat, unit:u, days:[], day: R.repeat.day===-1 && u==='month' ? -1 : 0 }, R.due); keep(); });
    on('prwd', (w) => { const x = +w, ds = R.repeat.days; R.repeat.days = ds.includes(x) ? (ds.length > 1 ? ds.filter((y) => y !== x) : ds) : ds.concat([x]); R.repeat = S.canon(R.repeat); keep(); });
    on('prby', (k) => { const dd = S.dOf(R.due), r = { ...R.repeat, by: k==='weekday' || k==='lastwd' ? 'weekday' : 'date', day: k==='lastday' ? -1 : dd.getDate(), nth: k==='lastwd' ? -1 : Math.ceil(dd.getDate()/7), wd: dd.getDay() }; R.repeat = S.canon(r); keep(); });
    on('proff', () => { R.repeat = null; R.last = ''; P.rep = null; keep(); });
  }
  dragRows(P, 'sdrag', 'srow', 'S', () => S.stepsOf(list.id));
  wirePins(P);
}
/* what is half-typed in the empty line becomes a step */
function addStep(list, P){ const v = String(P.pending.stIn||'').trim(); if (!v) return false;
  S.add('S', { list: list.id, order: nextOrder(S.stepsOf(list.id)), text: v }, true); P.pending.stIn = ''; return true; }

/* --------------------------------------------------------------- budget --
   Cost lines with a paid box; under them Total, Paid, To pay - and, with a
   target (projects), what is Left of it. */
function budgetHtml(parent, P, target, tcur){
  const ks = S.costsOf(parent).sort(byOrder), b = S.budget(ks), cur = newCur(ks, P, tcur), t = S.num(target);
  const cs = Object.keys(b).length ? Object.keys(b) : t != null ? [tcur || 'EUR'] : [], yr = yearly(ks);
  /* what each kind of cost adds up to */
  const byKind = {}; for (const c of ks) { const v = S.num(c.amount); if (v == null) continue; const k = String(c.category || '').trim(), cc = c.cur || 'EUR'; (byKind[k] = byKind[k] || {})[cc] = S.r2(((byKind[k] || {})[cc] || 0) + v); }
  const kinds = Object.keys(byKind).sort((a, b) => !a ? 1 : !b ? -1 : a.localeCompare(b)).map((k) => [k, Object.keys(byKind[k]).map((c) => S.money(byKind[k][c], c)).join(' · ')]);
  const row = (label, f, cls) => `<div class="brow ${cls}"><span>${label}</span><span>${cs.map((c) => esc(S.money(f(b[c] || { total:0, paid:0, due:0 }, c), c))).join(' · ')}</span></div>`;
  return `
    ${ks.map((c) => `
    <div class="li${c.paid?' paid':''}${P.drag===c.id?' lift':''}" data-krow="${esc(c.id)}"><span class="drag l" data-kdrag="${esc(c.id)}">⠿</span><span class="ck${c.paid?' on':''}" data-kpaid="${esc(c.id)}">${c.paid?'✓':''}</span>
      <input class="t" id="kn-${esc(c.id)}" value="${esc(c.name)}" placeholder="What"><input class="a" id="ka-${esc(c.id)}" value="${esc(c.amount)}" inputmode="decimal" placeholder="0.00">
      <button class="chip on sm" data-kcur="${esc(c.id)}">${S.SYM[c.cur||'EUR']}</button><button class="rp${P.kmore===c.id || c.every || c.category || c.link ? ' on' : ''}" data-kmore="${esc(c.id)}" aria-label="More">⋯</button>${pinBtn('K:' + c.id)}${xBtn('kx', c.id, P.delArm==='K:'+c.id)}</div>
    ${(c.category || c.every) && P.kmore !== c.id ? `<div class="rept ed" data-kmore="${esc(c.id)}">${esc([c.category, c.every ? '↻ ' + everyText(c.every) : ''].filter(Boolean).join(' · '))}</div>` : ''}${costMore(c, P)}`).join('')}
    <div class="li new"><span class="drag l" style="visibility:hidden">⠿</span><span class="ck" style="opacity:.35"></span><input class="t" id="knIn" value="${esc(P.pending.knIn||'')}" placeholder="Add a cost" enterkeyhint="next"><input class="a" id="kaIn" value="${esc(P.pending.kaIn||'')}" inputmode="decimal" placeholder="0.00" enterkeyhint="done"><button class="chip on sm" data-knewcur="1" aria-label="Currency">${S.SYM[cur]}</button><span class="x" style="visibility:hidden">×</span></div>
    <div class="hint" style="margin:2px 0 0 52px">Tick what is paid.</div>
    ${cs.length ? `<div class="btot">${t != null ? `<div class="brow"><span>Budget</span><span>${esc(S.money(t, tcur || 'EUR'))}</span></div>` : ''}
      ${row('Total', (x) => x.total, '')}${row('Paid', (x) => x.paid, 'paid')}${row('To pay', (x) => x.due, 'due')}
      ${t != null ? row('Left', (x, c) => c === (tcur || 'EUR') ? S.r2(t - x.total) : 0, (b[tcur || 'EUR'] || { total:0 }).total > t ? 'over' : 'left') : ''}
      ${Object.keys(yr).length ? `<div class="brow year"><span>Per year</span><span>${Object.keys(yr).map((c) => esc(S.money(yr[c], c))).join(' · ')}</span></div>` : ''}</div>
      ${kinds.length > 1 || (kinds.length === 1 && kinds[0][0]) ? `<div class="bkinds">${kinds.map(([k, v]) => `<span>${esc(k || 'Other')} <b>${esc(v)}</b></span>`).join('')}</div>` : ''}` : ''}`;
}
/* the currency the empty line adds in: the one picked there, else the last line's, else the target's */
const newCur = (ks, P, tcur) => P.pending.cur || (ks.length ? ks[ks.length-1].cur || 'EUR' : tcur || 'EUR');
function addCost(parent, P){ const n = String(P.pending.knIn||'').trim(), a = String(P.pending.kaIn||'').trim(); if (!n && !a) return false;
  const ks = S.costsOf(parent).sort(byOrder), last = ks[ks.length-1], v = S.num(a);
  S.add('K', { parent, order: nextOrder(ks), name: n, amount: v == null ? '' : S.r2(v), cur: newCur(ks, P, 'EUR'), paid:false }, true);
  P.pending.knIn = ''; P.pending.kaIn = ''; return true; }
function wireBudget(parent, P){
  const ks = S.costsOf(parent), byId = (id) => ks.find((c) => c.id === id), done = () => { P.delArm = null; S.render(); };
  ks.forEach((c) => { field('kn-' + c.id, (v) => { c.name = v; S.touch('K', c, true); });
    field('ka-' + c.id, (v) => { const n = S.num(v); c.amount = n == null ? '' : n; S.touch('K', c, true); }); });
  const n = document.getElementById('knIn'), a = document.getElementById('kaIn');
  if (n) { n.oninput = () => { P.pending.knIn = n.value; };
    n.onkeydown = (e) => { if (e.key !== 'Enter') return; if (e.preventDefault) e.preventDefault();
      if (!String(P.pending.kaIn||'').trim()) { P.focus = 'kaIn'; S.render(); return; } addCost(parent, P); P.focus = 'knIn'; done(); }; }
  if (a) { a.oninput = () => { P.pending.kaIn = a.value; };
    a.onkeydown = (e) => { if (e.key !== 'Enter') return; if (e.preventDefault) e.preventDefault(); addCost(parent, P); P.focus = 'knIn'; done(); }; }
  on('kpaid', (id) => { const c = byId(id); if (!c) return; c.paid = !c.paid; c.paidOn = c.paid ? S.TODAY() : ''; S.touch('K', c, true); done(); });
  on('knewcur', () => { P.pending.cur = newCur(S.costsOf(parent).sort(byOrder), P, 'EUR') === 'EUR' ? 'USD' : 'EUR'; S.render(); });
  on('kcur', (id) => { const c = byId(id); if (!c) return; c.cur = (c.cur || 'EUR') === 'EUR' ? 'USD' : 'EUR'; S.touch('K', c, true); done(); });
  on('kx', (id) => twoTap(P, 'K:' + id, () => { const c = byId(id); if (c) S.remove('K', c, true); done(); }));
  on('kmore', (id) => { P.kmore = P.kmore === id ? null : id; done(); });
  on('kevery', (v) => { const [id, u] = v.split('|'), c = byId(id); if (!c) return; c.every = u === 'none' ? null : everyRule(c.every ? c.every.n : 1, u); S.touch('K', c, true); done(); });
  wireCostMore(ks, P); wirePins(P);
  dragRows(P, 'kdrag', 'krow', 'K', () => S.costsOf(parent).sort(byOrder));
}

/* -------------------------------------------------------------- updates --
   Dated the day written, newest on top; edited in place; × asks first. */
/* newest first: by date, then by when it was written (the later one first, the last added when it is the same moment) */
const updatesOf = (parent) => S.all('U').map((u, i) => [u, i]).filter(([u]) => !u.deleted && u.parent === parent)
  .sort(([a, i], [b, j]) => String(b.date).localeCompare(String(a.date)) || String(b.updated).localeCompare(String(a.updated)) || j - i).map(([u]) => u);
function updatesHtml(parent, P){
  return `
    <div class="addupd"><textarea id="upIn" placeholder="What happened…">${esc(P.pending.upIn||'')}</textarea><div class="upbtns"><button class="btn primary" data-upadd="1">Add</button><button class="btn cam" data-upcam="1" aria-label="Add a photo"><svg viewBox="0 0 24 24"><path d="M4 8h3l2-3h6l2 3h3v12H4z"/><circle cx="12" cy="13" r="3.5"/></svg></button></div></div>
    <input type="file" id="upFile" accept="image/*" style="display:none">
    ${(P.pending.upPics || []).length || P.upMsg ? `<div class="thumbs">${(P.pending.upPics || []).map((id) => thumb(id)).join('')}${P.upMsg ? `<div class="status ${P.upMsg.bad ? 'bad' : 'ok'}">${esc(P.upMsg.msg)}</div>` : ''}</div>` : ''}
    ${updatesOf(parent).map((u) => `
    <div class="li upd2"><span class="when">${esc(u.date ? S.dLabel(u.date) : '')}</span><div class="upbody"><textarea id="up-${esc(u.id)}">${esc(u.text)}</textarea>${(u.pictures || []).length ? `<div class="thumbs">${u.pictures.map((id) => thumb(id)).join('')}</div>` : ''}</div>${xBtn('upx', u.id, P.delArm==='U:'+u.id)}</div>`).join('')
      || '<div class="empty">No update yet.</div>'}`;
}
function addUpdate(parent, P){ const v = String(P.pending.upIn||'').replace(/\s+$/, ''), pics = P.pending.upPics || []; if (!v.trim() && !pics.length) return false;
  S.add('U', { parent, date: S.TODAY(), text: v, pictures: pics.slice() }, true); P.pending.upIn = ''; P.pending.upPics = []; P.upMsg = null; return true; }
/* a picture as a small square (it opens the picture full size) */
const thumb = (id) => { const pic = S.byId('I', id); if (!pic || pic.deleted) return ''; return `<button class="thumb" data-picopen="${esc(id)}">${S.photoTag(pic.file, pic.caption || '')}</button>`; };
function wireUpdates(parent, P){
  const ups = updatesOf(parent), done = () => { P.delArm = null; S.render(); };
  ups.forEach((u) => field('up-' + u.id, (v) => { u.text = v; S.touch('U', u, true); }));
  field('upIn', (v) => { P.pending.upIn = v; });
  on('upadd', () => { if (addUpdate(parent, P)) done(); });
  on('upx', (id) => twoTap(P, 'U:' + id, () => { const u = ups.find((x) => x.id === id); if (u) S.remove('U', u, true); done(); }));
  /* a photo: picked or taken, made small, sent to Drive, waiting for Add */
  const f = document.getElementById('upFile');
  on('upcam', () => { if (!S.connected()) { P.upMsg = { msg: 'Connect the sheet to add photos.', bad: true }; S.render(); return; } if (f) f.click(); });
  if (f) f.onchange = async () => { const file = f.files && f.files[0]; f.value = ''; if (!file) return;
    P.upMsg = { msg: 'Sending the photo…' }; S.render();
    try { const it = S.pageItemName ? S.pageItemName() : 'Slate', pic = await uploadPicture(parent, it, stamp() + '.jpg', 'image/jpeg', await shrink(file));
      (P.pending.upPics = P.pending.upPics || []).push(pic.id); P.upMsg = null; }
    catch (e) { P.upMsg = { msg: e.message, bad: true }; }
    S.render(); };
}

/* --------------------------------------------------------------- filter --
   Bench's way: a search, + filters (keep what has one of them) and −
   filters (drop what has any), on the status, the tags and the people.
   Within one kind any will do; across kinds, all. A filter can be saved as a
   view (a chip along the top), per list. */
const KINDS = [['status', 'Status'], ['tag', 'Tag'], ['person', 'Person']];
const blankFilter = () => ({ q:'', inc:[], exc:[] });
const filterOn = (f) => !!(String(f.q||'').trim() || f.inc.length || f.exc.length);
const filterKey = (f) => JSON.stringify([String(f.q||'').trim().toLowerCase(), f.inc.map((e) => e.kind + ':' + e.name.toLowerCase()).sort(), f.exc.map((e) => e.kind + ':' + e.name.toLowerCase()).sort()]);
const valuesOf = (r, kind) => kind === 'status' ? [r.status] : kind === 'tag' ? r.tags || [] : r.people || [];
function matches(r, f){
  const q = String(f.q||'').toLowerCase().split(/\s+/).filter(Boolean);
  if (q.length) { const hay = [r.name, (r.tags||[]).join(' '), (r.people||[]).join(' ')].join(' ').toLowerCase(); if (!q.every((w) => hay.includes(w))) return false; }
  const has = (e) => valuesOf(r, e.kind).some((x) => S.same(x, e.name));
  for (const [kind] of KINDS) { const inc = f.inc.filter((e) => e.kind === kind); if (inc.length && !inc.some(has)) return false; }
  return !f.exc.some(has);
}
/* the values to pick from: every status, and the tags and people used in this list, most used first */
function choices(rows){ const count = (k) => { const n = {}; for (const r of rows) for (const x of valuesOf(r, k)) n[x] = (n[x]||0) + 1; return Object.keys(n).sort((a, b) => n[b] - n[a] || a.localeCompare(b)); };
  return { status: S.STATUS_PC, tag: count('tag'), person: count('person') }; }
function filterMenu(f, L, rows){
  const ch = choices(rows);
  const pick = () => `<div class="fpick">${KINDS.map(([k, lab]) => ch[k].length ? `<div class="grp">${lab}</div>` + ch[k].map((n) => `<button data-fadd="${L.fpick}|${k}|${esc(n)}">${esc(n)}</button>`).join('') : '').join('')}</div>`;
  return `
  <div class="fscrim" data-fopen="0"></div>
  <div class="fmenu">
    <div class="fsearch"><input id="fq" placeholder="Search a name, a tag, a person…" value="${esc(f.q)}" autocapitalize="off"><span class="fx" data-fclear="q">×</span></div>
    <button class="ovf-addf" data-fpick="inc">+ Filter</button>
    <button class="ovf-exclf" data-fpick="exc">− Filter</button>
    ${L.fpick ? pick() : ''}
    <button class="ovf-exclf" style="margin-top:4px;border-top:1px solid var(--line);border-radius:0 0 7px 7px" data-freset="1" ${filterOn(f)?'':'disabled'}>Clear filter</button>
  </div>`;
}
function filterChips(f){
  const chips = [];
  if (String(f.q||'').trim()) chips.push(['plain', 'q', '“' + esc(f.q.trim()) + '”']);
  f.inc.forEach((e, i) => chips.push(['', 'inc|' + i, esc(e.name)]));
  f.exc.forEach((e, i) => chips.push(['exc', 'exc|' + i, '− ' + esc(e.name)]));
  return chips.length ? `<div class="fchips">${chips.map(([c, k, l]) => `<span class="fchip ${c}">${l}<b data-funf="${k}">×</b></span>`).join('')}</div>` : '';
}
/* the saved views of a list (scope: "requests", "projects") */
const viewsOf = (scope) => S.live('V').filter((v) => v.filter && v.filter.scope === scope).sort((a, b) => a.name.localeCompare(b.name));
function viewsBar(scope, L){
  const vs = viewsOf(scope), cur = vs.find((v) => v.id === L.view), base = cur ? cur.filter : blankFilter(), changed = filterKey(L.filter) !== filterKey(base);
  /* no All chip: a tap on the view showing goes back to everything */
  return `<div class="bmbar">${vs.map((v) => `<button class="chip sm${cur===v?' on':''}" data-lview="${esc(v.id)}">${esc(v.name)}</button>`).join('')}
    ${changed && filterOn(L.filter) ? `<button class="chip sm add" data-lvnew="1">+ Save</button>` : ''}${cur && !changed ? `<button class="chip sm add${L.delArm==='V:'+cur.id?' arm':''}" data-lvdel="${esc(cur.id)}">${L.delArm==='V:'+cur.id ? 'Delete ' + esc(cur.name) + '?' : '×'}</button>` : ''}</div>
    ${L.naming ? `<div class="vname"><input id="vName" placeholder="Name this view" value="${esc(L.naming.name)}"><button class="btn primary" data-lvsave="1">Save</button><button class="btn" data-lvcancel="1">Cancel</button></div>` : ''}`;
}
function wireFilter(scope, L){
  const f = L.filter, keep = () => { S.store.ui.lists = S.store.ui.lists || {}; S.store.ui.lists[scope] = { sub: L.sub, filter: L.filter, view: L.view, sort: L.sort }; S.save(); S.render(); };
  on('fopen', (v) => { L.fopen = v === '1'; L.fpick = null; if (L.fopen) S.ui.focus = 'fq'; S.render(); });
  on('fpick', (v) => { L.fpick = L.fpick === v ? null : v; S.render(); });
  on('fadd', (v) => { const [which, kind, ...rest] = v.split('|'), name = rest.join('|'), other = which === 'inc' ? 'exc' : 'inc';
    f[other] = f[other].filter((e) => !(e.kind === kind && S.same(e.name, name)));
    if (!f[which].some((e) => e.kind === kind && S.same(e.name, name))) f[which].push({ kind, name });
    L.fpick = null; keep(); });
  on('funf', (v) => { if (v === 'q') f.q = ''; else { const [w, i] = v.split('|'); f[w].splice(+i, 1); } keep(); });
  on('fclear', () => { f.q = ''; keep(); });
  on('freset', () => { L.filter = blankFilter(); L.view = 'all'; L.fopen = false; keep(); });
  const q = document.getElementById('fq'); if (q) q.oninput = () => { f.q = q.value; keep(); };
  on('lview', (id) => { const v = L.view === id ? null : viewsOf(scope).find((x) => x.id === id); L.view = v ? v.id : 'all';
    L.filter = v ? { q: v.filter.q || '', inc: (v.filter.inc || []).slice(), exc: (v.filter.exc || []).slice() } : blankFilter();
    if (v && v.sort) L.sort = v.sort; L.delArm = null; L.naming = null; keep(); });
  on('lvnew', () => { L.naming = { name:'' }; S.ui.focus = 'vName'; S.render(); });
  on('lvcancel', () => { L.naming = null; S.render(); });
  const vn = document.getElementById('vName'); if (vn) { vn.oninput = () => { L.naming.name = vn.value; }; vn.onkeydown = (e) => { if (e.key === 'Enter') { if (e.preventDefault) e.preventDefault(); save(); } }; }
  const save = () => { const name = String(L.naming && L.naming.name || '').trim(); if (!name) return;
    const v = S.add('V', { name, filter: Object.assign({ scope }, JSON.parse(JSON.stringify(L.filter))), sort: L.sort }, true); L.view = v.id; L.naming = null; keep(); };
  on('lvsave', save);
  on('lvdel', (id) => { if (L.delArm !== 'V:' + id) { L.delArm = 'V:' + id; S.render(); return; }
    const v = S.byId('V', id); if (v) S.remove('V', v, true); L.delArm = null; L.view = 'all'; L.filter = blankFilter(); keep(); });
}


/* ---------------------------------------------------------------- links --
   A link is a web address, or a file in your Drive given by its path
   ("Maison/Factures/Lit.pdf", or "drive:..." to be sure): the script finds it
   and keeps its Drive address; a tap opens it (signed in to Drive). */
const LINK_STATE = {};           /* id -> { busy, err } while a Drive path is looked up */
const isDrivePath = (v) => { v = String(v || '').trim(); if (/^drive:/i.test(v)) return true;
  if (/^[a-z][a-z0-9+.-]*:/i.test(v) || /^www\./i.test(v) || /^[^/\s]+\.[a-z]{2,}(\/|$)/i.test(v)) return false;
  return v.includes('/') || /\.[a-z0-9]{2,5}$/i.test(v); };
const linksOf = (parent) => S.live('N').filter((l) => l.parent === parent).sort(byOrder);
const linkHref = (l) => /^https?:\/\//i.test(l.url || '') ? l.url : '';
const linkLabel = (l) => l.label || (l.path ? l.path.split('/').pop() : S.siteOf(l.url) || l.url);
const DRIVE_ICON = '<svg viewBox="0 0 24 24"><path d="M8 3h8l6 10-4 7H6l-4-7z"/><path d="M8 3l8 17M16 3L6 20M2 13h20"/></svg>';
const WEB_ICON = '<svg viewBox="0 0 24 24"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></svg>';
/* a Drive path not yet looked up: the script turns it into the file's address */
async function resolveLink(l){
  const st = LINK_STATE[l.id] || (LINK_STATE[l.id] = {});
  if (!l.path || l.url || st.busy || st.err || !S.connected() || !S.BK || !S.BK.resolve) return;
  st.busy = true;
  try { const j = await S.BK.resolve(S.store.backend, l.path); Object.assign(l, { url: j.url, driveId: j.id, type: j.type }); if (!l.label) l.label = j.name; S.touch('N', l, true); }
  catch (e) { st.err = e.message; }
  st.busy = false; S.render();
}
function addLink(parent, v){
  v = String(v || '').trim(); if (!v) return null;
  const order = nextOrder(linksOf(parent));
  if (isDrivePath(v)) { const path = v.replace(/^drive:\s*/i, '').replace(/^\/+/, ''); const l = S.add('N', { parent, order, path, type: 'drive', label: path.split('/').pop() }, true); resolveLink(l); return l; }
  const url = S.linkUrl(v); return S.add('N', { parent, order, url, type: 'web', label: S.siteOf(url) }, true);
}
function linkRow(l){
  const st = LINK_STATE[l.id] || {}, href = linkHref(l);
  if (l.path && !l.url) resolveLink(l);
  const note = l.path && !l.url ? (st.err ? st.err : S.connected() ? 'Looking it up in your Drive…' : 'Found in your Drive once the sheet is connected.') : '';
  return { href, note, icon: l.path ? DRIVE_ICON : WEB_ICON };
}
function linksHtml(parent, P){
  return `<div class="sec">Links</div>
    ${linksOf(parent).map((l) => { const r = linkRow(l);
      return `<div class="li lrow"><span class="lic">${r.icon}</span><input class="t" id="lk-${esc(l.id)}" value="${esc(l.label)}" placeholder="${esc(l.path || l.url)}">${
        r.href ? `<a class="go" href="${esc(r.href)}" target="_blank" rel="noopener noreferrer" aria-label="Open">↗</a>` : ''}${xBtn('lx', l.id, P.delArm === 'N:' + l.id)}</div>${r.note ? `<div class="lnote">${esc(r.note)}</div>` : ''}`; }).join('')}
    <div class="li new"><input id="lkIn" value="${esc(P.pending.lkIn || '')}" placeholder="Paste a link, or a Drive path: Maison/Factures/Lit.pdf" autocapitalize="off" autocorrect="off" enterkeyhint="done"></div>`;
}
function wireLinks(parent, P){
  const ls = linksOf(parent), done = () => { P.delArm = null; S.render(); };
  ls.forEach((l) => field('lk-' + l.id, (v) => { l.label = v; S.touch('N', l, true); }));
  const a = document.getElementById('lkIn');
  if (a) { a.oninput = () => { P.pending.lkIn = a.value; };
    a.onkeydown = (e) => { if (e.key !== 'Enter') return; if (e.preventDefault) e.preventDefault(); addLink(parent, P.pending.lkIn); P.pending.lkIn = ''; P.focus = 'lkIn'; done(); }; }
  on('lx', (id) => twoTap(P, 'N:' + id, () => { const l = ls.find((x) => x.id === id); if (l) S.remove('N', l, true); done(); }));
}
/* the links as chips that open (the summary) */
const linkChips = (parent) => linksOf(parent).map((l) => { const r = linkRow(l);
  return r.href ? `<a class="lchip" href="${esc(r.href)}" target="_blank" rel="noopener noreferrer">${r.icon}${esc(linkLabel(l))}</a>` : `<span class="lchip off">${r.icon}${esc(linkLabel(l))}</span>`; }).join('');

/* ------------------------------------------------------- budget extras --
   A line can say what kind of cost it is (a category), where to buy it (a
   link) and that it comes back (every N weeks, months, years): those add up to
   what it costs a year. */
const PER_YEAR = { day: 365, week: 52, month: 12, year: 1 };
const perYear = (c) => c.every && PER_YEAR[c.every.unit] ? PER_YEAR[c.every.unit] / Math.max(1, +c.every.n || 1) : 0;
/* a cost's rule in words: "every 2 months" (the day it falls on means nothing for a cost) */
const everyText = (e) => e ? 'every ' + (e.n > 1 ? e.n + ' ' : '') + e.unit + (e.n > 1 ? 's' : '') : '';
const everyRule = (n, unit) => S.canon({ n: n, unit, days: [], by: 'date', day: 1, nth: 1, wd: 0, month: 1 });
function yearly(costs){ const out = {}; for (const c of costs) { const v = S.num(c.amount), k = perYear(c); if (v == null || !k) continue; const cur = c.cur || 'EUR'; out[cur] = S.r2((out[cur] || 0) + v * k); } return out; }
function costMore(c, P){
  if (P.kmore !== c.id) return '';
  const e = c.every;
  return `<div class="reppanel">
    <div class="rrow"><span>Kind</span><input id="kc-${esc(c.id)}" value="${esc(c.category)}" class="wide" placeholder="Maintenance, Furniture…"></div>
    <div class="rrow"><span>Link</span><input id="kl-${esc(c.id)}" value="${esc(c.link)}" class="wide" placeholder="the shop's page" inputmode="url" autocapitalize="off">${linkHref({ url: S.linkUrl(c.link) }) ? `<a class="go" href="${esc(S.linkUrl(c.link))}" target="_blank" rel="noopener noreferrer">↗</a>` : ''}</div>
    <div class="rrow"><span>Every</span>${e ? `<input id="kn-${esc(c.id)}" inputmode="numeric" value="${e.n}">` : ''}${['none', 'week', 'month', 'year'].map((u) => `<button class="chip sm${(e ? e.unit : 'none') === u ? ' on' : ''}" data-kevery="${esc(c.id)}|${u}">${u === 'none' ? 'once' : u + (e && e.n > 1 ? 's' : '')}</button>`).join('')}</div>
    ${e ? `<div class="rrow"><span class="muted">${esc(everyText(e))} · ${esc(S.money(S.r2((S.num(c.amount) || 0) * perYear(c)), c.cur || 'EUR'))} a year</span></div>` : ''}
  </div>`;
}
function wireCostMore(ks, P){
  const c = ks.find((x) => x.id === P.kmore); if (!c) return;
  field('kc-' + c.id, (v) => { c.category = v; S.touch('K', c, true); });
  field('kl-' + c.id, (v) => { c.link = v.trim(); S.touch('K', c, true); });
  field('kn-' + c.id, (v) => { const n = parseInt(v, 10); if (n > 0 && c.every) { c.every = everyRule(Math.min(n, 99), c.every.unit); S.touch('K', c, true); S.render(); } });
}

/* ------------------------------------------------------ photos, uploaded --
   A photo taken or picked on the phone: made smaller (1600 px, JPEG), sent
   to the Drive photo folder through the script (a sub-folder per item), and
   kept as a Picture of the item. */
const folderName = (s) => String(s || 'Slate').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w .()'-]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'Slate';
async function uploadPicture(parent, folder, name, type, base64, more){
  if (!S.connected()) throw new Error('Connect the sheet to add photos.');
  const j = await S.BK.addPhoto(S.store.backend, folderName(folder), name, type, base64);
  return S.add('I', Object.assign({ parent, file: j.file, tag: 'Photo', taken: S.TODAY(), order: nextOrder(S.live('I').filter((p) => p.parent === parent)) }, more || {}), true);
}
/* a File from an <input type=file> to a small JPEG, base64 */
function shrink(file, max){
  max = max || 1600;
  return new Promise((res, rej) => { const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => { const k = Math.min(1, max / Math.max(img.width, img.height)), cv = document.createElement('canvas');
      cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k); cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height); URL.revokeObjectURL(url);
      res(cv.toDataURL('image/jpeg', .85).split(',')[1]); };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('Not a picture.')); }; img.src = url; });
}
const stamp = () => { const d = new Date(); return S.ymd(d) + ' ' + String(d.getHours()).padStart(2, '0') + String(d.getMinutes()).padStart(2, '0') + String(d.getSeconds()).padStart(2, '0'); };

Object.assign(S, { stampName: stamp, shrinkPhoto: shrink });
Object.assign(S, { isDrivePath, linksOf, linkHref, linkLabel, addLink, linksHtml, wireLinks, linkChips, resolveLink, perYear, yearly, everyRule, uploadPicture, folderName, pinnedOf, thumb });
Object.assign(S, { CARE_KINDS, kindOf, careIcon, on, field, xBtn, twoTap, byOrder, nextOrder, moveRow, progressBar,
  checklistHtml, wireChecklist, addStep, budgetHtml, wireBudget, addCost, updatesOf, updatesHtml, wireUpdates, addUpdate,
  KINDS, blankFilter, filterOn, filterKey, matches, filterMenu, filterChips, viewsOf, viewsBar, wireFilter });
})(window.S2 = window.S2 || {});
