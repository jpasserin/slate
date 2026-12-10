/* store.js — Slate 2: what this phone keeps, the sync with the sheet, and
   export / import.

   Everything lives in one localStorage key, "slate2". Every edit marks its
   row ("S:<id>": the table's key and the row's id); shortly after, the marked
   rows go to the sheet, each with the row as this phone last saw it there (its
   base). The sheet takes a row whose cells have not changed since; one changed
   in the meantime (another phone, a hand edit) comes back as a conflict and
   the two are merged here, cell by cell, then sent again. The answer is every
   row of every tab, which replaces what is here - except a row still waiting
   to go up, and a row the sheet lacks: that one is never dropped, it goes back
   up (a tab emptied by accident fills again from the phones). */
(function (S) {
const KEY = 'slate2';
function load(){ try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } }
const store = Object.assign({ backend:{ url:'', token:'' }, backendVersion:null, syncedAt:null, dirty:[], base:{}, stale:false, ui:{} }, load());
for (const t of S.TABLES) if (!Array.isArray(store[t.store])) store[t.store] = [];
if (!store.base || typeof store.base !== 'object') store.base = {};
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) { /* private mode, or full */ } };

/* rows */
const all = (k) => store[S.BY_KEY[k].store];
const live = (k) => all(k).filter((r) => !r.deleted);
const byId = (k, id) => all(k).find((r) => r.id === id) || null;
const markDirty = (key) => { if (!store.dirty.includes(key)) store.dirty.push(key); };
/* A change: keep it, show it, send it. */
function touch(k, rec, quiet){ rec.updated = S.NOW(); markDirty(k + ':' + rec.id); save(); if (!quiet && S.render) S.render(); syncSoon(); }
function add(k, rec, quiet){ const t = S.BY_KEY[k]; const r = S.blank(t, rec); if (!r.id) r.id = S.uid(k.toLowerCase()); all(k).push(r); touch(k, r, quiet); return r; }
/* a deletion keeps the row, Deleted filled, so a phone that still has it cannot bring it back */
function remove(k, rec, quiet){ rec.deleted = S.NOW(); touch(k, rec, quiet); }

/* A guide belongs to a project or a care item. One with no parent is Slate 1's
   pool guide (its own "Guides" tab: sections, keyed by Item) taken in while a
   phone was connected to Slate 1's sheet: removed, and the removal synced. */
function dropStrays(){
  let n = 0;
  for (const g of live('G')) if (!g.parent) { g.deleted = g.updated = S.NOW(); markDirty('G:' + g.id); n++; }
  if (n) { save(); syncSoon(); }
  return n;
}

/* ------------------------------------------------------------------ sync */
const connected = () => !!(store.backend.url && store.backend.token);
let timer = null, syncing = null, again = false;
const state = { msg:'', bad:false };
function syncSoon(){ if (!connected()) return; clearTimeout(timer); timer = setTimeout(() => syncNow(true), 600); }
async function syncNow(quiet){
  if (!connected()) { Object.assign(state, { msg:'Not connected.', bad:true }); if (S.render) S.render(); return; }
  if (syncing) { again = true; return syncing; }
  const sent = {};
  for (const k of store.dirty) { const r = byId(k[0], k.slice(2)); if (r) sent[k] = r.updated; }
  const keys = Object.keys(sent);
  const tabs = S.TABLES.map((t) => { const ids = keys.filter((k) => k[0] === t.key).map((k) => k.slice(2));
    if (!ids.length) return null;
    const recs = store[t.store].filter((r) => ids.includes(r.id));
    return { name:t.tab, headers:S.headers(t), rows:recs.map((r) => S.toRow(t, r)), bases:recs.map((r) => store.base[t.key + ':' + r.id] || null) }; }).filter(Boolean);
  if (!quiet) { Object.assign(state, { msg:'Syncing…', bad:false }); if (S.render) S.render(); }
  syncing = (async () => {
    try {
      const j = await S.BK.sync(store.backend, tabs, S.APP_VERSION);
      const conflicted = new Set();
      for (const t of S.TABLES) for (const id of ((j.conflicts || {})[t.tab] || [])) conflicted.add(t.key + ':' + id);
      /* what went up and was taken is no longer waiting - unless it changed again since */
      store.dirty = store.dirty.filter((k) => !(k in sent) || conflicted.has(k) || (byId(k[0], k.slice(2)) || {}).updated !== sent[k]);
      for (const t of S.TABLES) absorb(t, j.tabs || [], conflicted, new Set(keys));
      dropStrays();
      Object.assign(store, { backendVersion:j.backend, syncedAt:S.NOW(), stale:false }); save();
      Object.assign(state, { msg:'Synced ' + new Date().toTimeString().slice(0, 5) + (keys.length ? ' · ' + (keys.length - conflicted.size) + ' sent' : '')
        + (conflicted.size ? ' · ' + conflicted.size + ' merged with another phone' : ''), bad:false });
    } catch (e) {
      if (/ is out /.test(e.message)) store.stale = true;
      Object.assign(state, { msg:e.message, bad:true });
    }
  })();
  await syncing; syncing = null;
  if (S.render) S.render();
  if (again) { again = false; if (store.dirty.length) return syncNow(true); }
}
const records = (tab) => { const h = ((tab && tab.headers) || []).map((x) => String(x).trim());
  return ((tab && tab.rows) || []).map((r) => { const o = {}; h.forEach((k, i) => { o[k] = r[i]; }); return o; }).filter((o) => o.Id); };
/* the sheet's row differs from the base this phone kept for it */
const moved = (t, base, o) => !base || S.headers(t).some((h) => h !== 'Updated' && cellOf(base[h]) !== cellOf(o[h]));
function absorb(t, tabs, conflicted, sent){
  const tab = tabs.find((x) => x.name === t.tab);
  /* no such tab in the sheet: everything here goes up to make it */
  if (!tab) { if (store[t.store].length) { for (const r of store[t.store]) { markDirty(t.key + ':' + r.id); delete store.base[t.key + ':' + r.id]; } syncSoon(); } return; }
  let more = 0;
  const waiting = new Set(store.dirty.filter((k) => k[0] === t.key).map((k) => k.slice(2)));
  const here = new Map(store[t.store].map((r) => [r.id, r]));
  const out = [];
  for (const o of records(tab)) {
    const r = S.fromObj(t, o), mine = here.get(r.id), key = t.key + ':' + r.id;
    if (mine && waiting.has(r.id)) {
      /* changed here and in the sheet: a conflict the sheet saw, or an edit made
         here while this sync was on its way (not sent yet) - both kept */
      if (conflicted.has(key) || (sent && !sent.has(key) && store.base[key] && moved(t, store.base[key], o))) { out.push(mergeRec(t, store.base[key] || {}, mine, o)); more++; }
      else out.push(mine);
    } else out.push(r);
    store.base[key] = o;
    here.delete(r.id);
  }
  /* not in the sheet: never dropped here - back up it goes */
  for (const r of here.values()) { out.push(r); markDirty(t.key + ':' + r.id); delete store.base[t.key + ':' + r.id]; more++; }
  store[t.store] = out;
  if (more) syncSoon();
}

/* -------------------------------------------------------------- merging --
   Three rows: the base (the sheet's row when this phone last saw it), mine
   and theirs. Cell by cell: what only one side changed, that side's; what
   both changed, merged where it is a list (lines, comma lists: both sides'
   additions, without what either removed) - else mine. */
const cellOf = (x) => x == null ? '' : String(x);
function lines3(b, m, t, split, join){
  const B = split(b), M = split(m), T = split(t);
  const gone = B.filter((x) => !T.includes(x));
  return join(M.filter((x) => !gone.includes(x)).concat(T.filter((x) => !B.includes(x) && !M.includes(x))));
}
const MERGERS = { lines:(b, m, t) => lines3(b, m, t, S.lines, (a) => a.join('\n')), list:(b, m, t) => lines3(b, m, t, S.list, (a) => a.join(', ')) };
function mergeRec(t, base, mine, theirs){
  const row = S.toRow(t, mine), out = {};
  t.cols.forEach(([h, , type], i) => { const b = cellOf(base[h]), m = cellOf(row[i]), th = cellOf(theirs[h]);
    out[h] = m === b ? th : th === b ? m : MERGERS[type] ? MERGERS[type](b, m, th) : m; });
  const rec = S.fromObj(t, out); rec.updated = S.NOW();
  return rec;
}

/* ------------------------------------------------------ export, import --
   Export: every table, the deleted rows too (so an import cannot bring them
   back); the sheet's address and token stay out. Import: a file merged into
   what is here - what this phone lacks is added; a row on both sides keeps the
   newer one's cells, the list cells of both. Nothing here is removed. */
function exportData(){
  const tables = {}; for (const t of S.TABLES) tables[t.store] = JSON.parse(JSON.stringify(store[t.store]));
  return { app:'Slate', format:2, version:S.APP_VERSION, exported:S.NOW(), tables };
}
function mergeIn(t, rec, n){
  const list_ = store[t.store], i = list_.findIndex((x) => x.id === rec.id);
  if (i < 0) { list_.push(rec); markDirty(t.key + ':' + rec.id); n.added++; return; }
  const here = list_[i];
  if (S.sameRec(t, here, rec)) { n.same++; return; }
  const newer = String(rec.updated || '') > String(here.updated || '') ? rec : here, older = newer === rec ? here : rec;
  const m = S.toRow(t, newer), o = S.toRow(t, older), out = {};
  t.cols.forEach(([h, , type], j) => { out[h] = MERGERS[type] ? MERGERS[type]('', cellOf(m[j]), cellOf(o[j])) : m[j]; });
  const got = S.fromObj(t, out);
  if (S.sameRec(t, here, got)) { n.same++; return; }
  got.updated = S.NOW(); list_[i] = got; markDirty(t.key + ':' + got.id); n.merged++;
}
/* a file's text in; per table, how many rows were added, merged, already here */
function importData(text){
  let d;
  try { d = JSON.parse(text); } catch (e) { throw new Error('Not a Slate file (not JSON).'); }
  if (!d || d.format !== 2 || !d.tables || typeof d.tables !== 'object') throw new Error('Not a Slate 2 file' + (d && d.tasks ? ' (a Slate 1 export: migrate it first).' : '.'));
  const counts = {};
  for (const t of S.TABLES) { const n = { added:0, merged:0, same:0 };
    for (const x of (Array.isArray(d.tables[t.store]) ? d.tables[t.store] : [])) {
      if (!x || typeof x !== 'object' || !x.id) continue;
      /* each cell as text and back: the file's records take this app's shape */
      const row = S.toRow(t, Object.assign(S.blank(t), x)), o = {}; S.headers(t).forEach((h, i) => { o[h] = row[i]; });
      mergeIn(t, S.fromObj(t, o), n); }
    if (n.added || n.merged || n.same) counts[t.store] = n; }
  save(); syncSoon();
  return counts;
}

Object.assign(S, { store, save, all, live, byId, markDirty, dropStrays, touch, add, remove, connected, syncSoon, syncNow, syncState:state,
  mergeRec, exportData, importData });
})(window.S2 = window.S2 || {});
