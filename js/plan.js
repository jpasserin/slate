/* plan.js — Slate 2: a project's Plan (Floor) and Pictures.

   Plan: the project's room in Floor (a room is a row of Rooms: Floor's project
   JSON) and its saved layouts (rows of Layouts). "Open Floor" opens Floor over
   the page (floor.html, a copy of Floor made by sync-floor.js); Floor keeps its
   rooms and layouts through its storage interface, which floor.html's shim
   hands to this page: answered here from those two tables, so they sync like
   the rest.

   Pictures: the project's photos, renders, plans and receipts (rows of
   Pictures, the files in the Drive photo folder), by tag and by group (Option
   A, Option B…), a tap opens one full size; Before / after compares two;
   + Photo adds one from the phone (sent to Drive), or one already in the photo
   folder by its name. */
(function (S) {
const { esc } = S;

/* ------------------------------------------------------------- Floor bridge */
const layoutDoc = (y) => ({ id: y.id, data: Object.assign({}, y.json || {}, { name: y.name, project: y.room, savedAt: y.saved }) });
const roomDoc = (o) => ({ id: o.id, data: Object.assign({}, o.json || {}, { id: o.id, name: (o.json && o.json.name) || o.name }) });
const docsOf = (name) => name === 'layouts' ? S.live('Y').map(layoutDoc) : name === 'projects' ? S.live('O').map(roomDoc) : [];
const frame = () => document.getElementById('floorFrame');
const watching = new Set();
function push(name){ const f = frame(); if (f && f.contentWindow) f.contentWindow.postMessage({ slateFloor: 1, snapshot: name, docs: docsOf(name) }, location.origin); }
function pushAll(){ for (const n of watching) push(n); }
function write(m){
  const id = m.docId, b = m.body || {};
  if (m.name === 'layouts') {
    const y = S.byId('Y', id);
    if (m.op === 'delete') { if (y) S.remove('Y', y, true); return; }
    if (m.op === 'update' && y) { const j = Object.assign({}, y.json || {}, b); if (b.name) y.name = b.name; y.json = j; S.touch('Y', y, true); return; }
    const json = Object.assign({}, b); delete json.savedAt;
    if (y && !y.deleted) { Object.assign(y, { room: b.project || y.room, name: b.name || y.name, json, saved: b.savedAt || S.NOW() }); S.touch('Y', y, true); }
    else S.add('Y', { id, room: b.project || '', name: b.name || id, json, saved: b.savedAt || S.NOW() }, true);
    return;
  }
  if (m.name === 'projects') {
    const o = S.byId('O', id);
    if (m.op === 'delete') { if (o) S.remove('O', o, true); return; }
    if (o && !o.deleted) { Object.assign(o, { name: b.name || o.name, json: b }); S.touch('O', o, true); }
    else S.add('O', { id, name: b.name || id, json: b }, true);
    return;
  }
  throw new Error('unknown');
}
/* what Floor asks for, answered */
function onFloor(e){
  if (e.origin !== location.origin || !e.data || !e.data.slateFloor || e.data.snapshot) return;
  const m = e.data, reply = (o) => { const f = frame(); if (f && f.contentWindow) f.contentWindow.postMessage(Object.assign({ slateFloor: 1, id: m.id }, o), location.origin); };
  try {
    if (m.op === 'watch') { watching.add(m.name); reply({ result: true }); push(m.name); return; }
    write(m); S.save(); reply({ result: true }); push(m.name);
  } catch (err) { reply({ error: err.message || 'error' }); }
}
if (typeof window.addEventListener === 'function') window.addEventListener('message', onFloor);
S.floorHandle = (m) => { write(m); };       /* for the tests: what a message from Floor does */
S.floorDocs = docsOf;

/* ------------------------------------------------------------------ Plan */
const layoutsOf = (room) => S.live('Y').filter((y) => y.room === room).sort((a, b) => String(b.saved).localeCompare(String(a.saved)));
function planHtml(p, P){
  const room = p.room ? S.byId('O', p.room) : null, ys = p.room ? layoutsOf(p.room) : [];
  const rooms = S.live('O').sort((a, b) => a.name.localeCompare(b.name));
  return `
    ${room ? `<div class="sec"><span>${esc(room.name)}</span><span class="muted">Floor</span></div>` : ''}
    <div class="field"><label>Room in Floor</label><select id="plRoom"><option value="">None</option>${rooms.map((o) => `<option value="${esc(o.id)}"${p.room === o.id ? ' selected' : ''}>${esc(o.name)}</option>`).join('')}</select></div>
    <button class="btn primary newcheck" data-plopen="1" ${p.room ? '' : 'disabled'}>Open Floor</button>
    ${p.room ? `<div class="sec">Layouts</div>${ys.map((y) => `<div class="trow" data-plopen="${esc(y.id)}"><span class="tn">${esc(y.name)}</span><span class="when">${esc(y.saved ? S.dLabel(y.saved) : '')}</span><span class="chev">›</span></div>`).join('')
      || '<div class="empty">No layout saved yet: open Floor, arrange the room, Save.</div>'}` : '<div class="hint">Pick the room this project is about; Floor then opens on it, with its saved layouts.</div>'}`;
}
function wirePlan(p){
  const sel = document.getElementById('plRoom'); if (sel) sel.onchange = () => { p.room = sel.value; S.touch('P', p, true); S.render(); };
  S.on('plopen', () => { if (!p.room) return; S.ui.floor = { room: p.room }; S.render(); });
}
function floorHtml(){
  const F = S.ui.floor; if (!F) return '';
  return `<div class="floorwrap"><div class="fbar"><b>Floor</b><span class="muted">saved to your sheet</span><button class="btn" data-flclose="1">Close</button></div>
    <iframe id="floorFrame" src="floor.html?project=${encodeURIComponent(F.room)}" title="Floor"></iframe></div>`;
}

/* -------------------------------------------------------------- Pictures */
const picsOf = (parent) => S.live('I').filter((x) => x.parent === parent).sort((a, b) => (+a.order||0) - (+b.order||0) || String(a.file).localeCompare(String(b.file)));
/* the first render or final photo: the project's cover */
const coverOf = (parent) => { const ps = picsOf(parent); return ps.find((x) => x.tag === 'Final') || ps.find((x) => x.tag === 'Render') || ps[0] || null; };
function picturesHtml(parent, P){
  const all = picsOf(parent), tags = S.TAGS.filter((t) => all.some((x) => x.tag === t)), tag = P.ptag && tags.includes(P.ptag) ? P.ptag : '';
  const shown = all.filter((x) => !tag || x.tag === tag), groups = [];
  for (const x of shown) { const g = x.group || ''; let e = groups.find((y) => y[0] === g); if (!e) groups.push(e = [g, []]); e[1].push(x); }
  /* before / after: a Before and a Final (or a Render) in the same group */
  const pair = (g) => { const xs = all.filter((x) => (x.group || '') === g), b = xs.find((x) => x.tag === 'Before'), a = xs.find((x) => x.tag === 'Final') || xs.find((x) => x.tag === 'Render'); return b && a ? [b, a] : null; };
  const A = P.padd || {};
  return `
    ${tags.length > 1 ? `<div class="cpick"><button class="chip sm${!tag ? ' on' : ''}" data-ptagf="">All ${all.length}</button>${tags.map((t) => `<button class="chip sm${tag === t ? ' on' : ''}" data-ptagf="${t}">${t} ${all.filter((x) => x.tag === t).length}</button>`).join('')}</div>` : ''}
    ${groups.map(([g, xs]) => `${g || groups.length > 1 ? `<div class="sec"><span>${esc(g || 'Other')}</span>${pair(g) ? `<button class="chip sm" data-pcompare="${esc(g)}">Before / after</button>` : ''}</div>` : ''}
      <div class="pgrid">${xs.map((x) => `<button class="pcell" data-picshow="${esc(x.id)}">${S.photoTag(x.file, x.caption)}<span class="ptag">${esc(x.tag)}</span></button>`).join('')}</div>`).join('')
      || '<div class="empty">No picture yet.</div>'}
    <div class="sec">Add</div>
    <div class="cpick">${S.TAGS.map((t) => `<button class="chip sm${(A.tag || 'Before') === t ? ' on' : ''}" data-padtag="${t}">${t}</button>`).join('')}</div>
    <div class="li"><input class="t" id="paGroup" value="${esc(A.group || '')}" placeholder="Group (Option A…), optional"></div>
    <div class="btnrow"><button class="btn primary" data-pacam="1">+ Photo</button></div>
    <input type="file" id="paFile" accept="image/*" style="display:none">
    <div class="li new" style="margin-top:8px"><input id="paName" value="${esc(A.name || '')}" placeholder="Or one already in the photo folder: Workout Room/cam1.jpg" autocapitalize="off" enterkeyhint="done"></div>
    ${P.upMsg ? `<div class="status ${P.upMsg.bad ? 'bad' : 'ok'}">${esc(P.upMsg.msg)}</div>` : ''}`;
}
function wirePictures(parent, P){
  const A = P.padd = P.padd || {};
  S.on('ptagf', (t) => { P.ptag = t; S.render(); });
  S.on('picshow', (id) => { const all = picsOf(parent), tag = P.ptag || ''; S.openViewer(all.filter((x) => !tag || x.tag === tag).map((x) => x.id), id); });
  S.on('padtag', (t) => { A.tag = t; S.render(); });
  S.field('paGroup', (v) => { A.group = v; });
  const nm = document.getElementById('paName');
  if (nm) { nm.oninput = () => { A.name = nm.value; };
    nm.onkeydown = (e) => { if (e.key !== 'Enter') return; if (e.preventDefault) e.preventDefault(); const f = String(A.name || '').trim(); if (!f) return;
      S.add('I', { parent, file: f, tag: A.tag || 'Before', group: String(A.group || '').trim(), caption: '', taken: S.TODAY(), order: S.nextOrder(picsOf(parent)) }, true); A.name = ''; S.render(); }; }
  const fi = document.getElementById('paFile');
  S.on('pacam', () => { if (!S.connected()) { P.upMsg = { msg: 'Connect the sheet to add photos.', bad: true }; S.render(); return; } if (fi) fi.click(); });
  if (fi) fi.onchange = async () => { const file = fi.files && fi.files[0]; fi.value = ''; if (!file) return;
    P.upMsg = { msg: 'Sending the photo…' }; S.render();
    try { await S.uploadPicture(parent, S.pageItemName(), S.stampName() + '.jpg', 'image/jpeg', await S.shrinkPhoto(file), { tag: A.tag || 'Before', group: String(A.group || '').trim() }); P.upMsg = null; }
    catch (e) { P.upMsg = { msg: e.message, bad: true }; }
    S.render(); };
  S.on('pcompare', (g) => { const xs = picsOf(parent).filter((x) => (x.group || '') === g), b = xs.find((x) => x.tag === 'Before'), a = xs.find((x) => x.tag === 'Final') || xs.find((x) => x.tag === 'Render');
    if (b && a) { S.ui.compare = { before: b.id, after: a.id, pct: 50 }; S.render(); } });
}
/* Before / after: the after picture over the before one, a slider to show more or less of it */
function compareHtml(){
  const C = S.ui.compare; if (!C) return '';
  const b = S.byId('I', C.before), a = S.byId('I', C.after); if (!b || !a) return '';
  return `<div class="viewer"><div class="vtop"><span>${esc(b.group || '')} · Before / ${esc(a.tag)}</span><button class="vclose" data-cmpclose="1" aria-label="Close">×</button></div>
    <div class="vimg cmp"><div class="cmpbox">${S.photoTag(b.file, 'Before')}<div class="cmpa" style="clip-path:inset(0 ${100 - C.pct}% 0 0)">${S.photoTag(a.file, a.tag)}</div></div></div>
    <input type="range" id="cmpPct" min="0" max="100" value="${C.pct}"></div>`;
}
function wireOverlays(){
  S.on('flclose', () => { S.ui.floor = null; watching.clear(); S.render(); });
  S.on('cmpclose', () => { S.ui.compare = null; S.render(); });
  const r = document.getElementById('cmpPct'); if (r) r.oninput = () => { S.ui.compare.pct = +r.value; S.render(); };
}

Object.assign(S, { layoutsOf, planHtml, wirePlan, floorHtml, picsOf, coverOf, picturesHtml, wirePictures, compareHtml, wireOverlays, pushFloor: pushAll });
})(window.S2 = window.S2 || {});
