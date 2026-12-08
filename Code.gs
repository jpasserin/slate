/**
 * Code.gs — the spreadsheet backend for Slate 2 (a sheet of its own: Slate 1
 * keeps its own sheet and script).
 *
 * DEPLOY: Apps Script > paste Code.local.gs (made by `node v2/make-local.js`,
 * it carries the real token and sheet id) > Deploy > New deployment > Web app
 * > execute as ME > access ANYONE. Paste the /exec url and the token into the
 * app under Settings > Spreadsheet, press Test.
 *
 * It runs as YOU, so it opens the spreadsheet with your own permission and
 * the app never sees a Google credential. The token is the only thing
 * standing between the url and your sheet — make it long and random.
 *
 * SEVERAL PHONES, ONE SHEET. Every tab the app keeps is a list of records,
 * one per row, each with an Id and an Updated column. A phone sends only the
 * records it changed, each with the row as the phone last saw it (its base);
 * this merges them in, record by record, under a lock:
 *   - a row whose base is still what the sheet holds is taken;
 *   - a row the sheet has changed since (another phone, or a hand edit) is
 *     not: its id goes back as a conflict, and the phone merges the two and
 *     sends the result;
 *   - a row with no base (a phone from before v11) is taken when its Updated
 *     is the same or later.
 * No row is ever removed. A deleted record stays as a row with Deleted
 * filled, so a phone that had it cannot bring it back.
 *
 * SAFE WRITES. A tab is written over in place, never cleared first, so a run
 * stopped half way leaves the old rows, not an empty tab. Once a day, before
 * its first write, each tab is copied to "<tab> backup" - unless the tab has
 * shrunk to under half the backup, which then stays as it was.
 *
 * STALE PHONES. A phone says which version of the app it is. The newest one
 * seen is kept in the Config tab (row "app"); a phone older than that is
 * refused, and told to reload, so an out-of-date copy never writes.
 *
 * PHOTOS. Pictures are kept in a Drive folder of yours: the one
 * PHOTO_FOLDER_ID names, else "Slate photos", made the first time it is
 * asked for. A picture is named "Folder/file.jpg" (one sub-folder, e.g. one
 * per project) or just "file.jpg". `photo` hands one over; `addPhoto` keeps
 * one sent from a phone (a new name if it is taken).
 *
 * DRIVE LINKS. `resolve` turns a path in your Drive ("Maison/Factures/Lit.pdf",
 * from My Drive) into that file's Drive address, name and type. Only the
 * address is handed back, never the file: opening it needs you signed in. The app asks for
 * one by its file name, behind the same token; nothing in that folder is
 * ever shared. Only names of letters, digits, - _ . and spaces are read.
 *
 * DELIBERATELY GENERIC: the app sends tab names, headers and rows; a column
 * this does not know is written all the same, and a column the sheet has but
 * the app did not send is kept. Adding a field never requires a redeploy.
 */

var BACKEND_VERSION = 1;

/* ── configure ─────────────────────────────────────────────────────────── */
var SHEET_ID = 'PUT_YOUR_SPREADSHEET_ID_HERE';
var TOKEN    = 'PUT_A_LONG_RANDOM_STRING_HERE';
/* The Drive folder of the guide photos: its id, the end of its url
   (drive.google.com/drive/folders/<id>). Left as it is, a folder named
   "Slate photos" is used, made the first time. */
var PHOTO_FOLDER_ID = 'PUT_YOUR_PHOTO_FOLDER_ID_HERE';
/* ──────────────────────────────────────────────────────────────────────── */

/* RUN THIS ONCE from the editor (pick "authorize" in the dropdown, press Run)
   so the web app has its permissions. */
function authorize() {
  SpreadsheetApp.openById(SHEET_ID).getName();
  photoFolder().getName();
  return 'ok';
}

function doGet(e)  { return handle(e, null); }
function doPost(e) {
  var body = null;
  try { body = JSON.parse(e.postData.contents); } catch (err) { body = null; }
  return handle(e, body);
}

function handle(e, body) {
  var p = (e && e.parameter) || {};
  var token = (body && body.token) || p.token;
  if (token !== TOKEN) return json({ ok: false, error: 'bad token' });

  var action = (body && body.action) || p.action || 'ping';
  try {
    if (action === 'ping') return json({ ok: true, backend: BACKEND_VERSION });
    if (action === 'pull') return json({ ok: true, backend: BACKEND_VERSION, tabs: pull() });
    if (action === 'sync') return json(Object.assign({ ok: true, backend: BACKEND_VERSION }, sync(body)));
    if (action === 'photo') return json(Object.assign({ ok: true, backend: BACKEND_VERSION }, photo((body && body.name) || p.name)));
    if (action === 'addPhoto') return json(Object.assign({ ok: true, backend: BACKEND_VERSION }, addPhoto(body || {})));
    if (action === 'resolve') return json(Object.assign({ ok: true, backend: BACKEND_VERSION }, resolve((body && body.path) || p.path)));
    return json({ ok: false, error: 'unknown action: ' + action });
  } catch (err) {
    return json({ ok: false, error: String(err && err.message || err) });
  }
}

var PHOTO_FOLDER = 'Slate photos';
function photoFolder() {
  if (PHOTO_FOLDER_ID && !/^PUT_/.test(PHOTO_FOLDER_ID)) return DriveApp.getFolderById(PHOTO_FOLDER_ID);
  var it = DriveApp.getFoldersByName(PHOTO_FOLDER);
  return it.hasNext() ? it.next() : DriveApp.createFolder(PHOTO_FOLDER);
}
/* A picture's name: "file.jpg" or "Folder/file.jpg" - letters, digits,
   - _ . and spaces in each part, no part starting with a dot. */
var PART = /^(?!\.)[\w .()'-]{1,120}$/;
function splitName(name) {
  var parts = String(name || '').split('/');
  if (parts.length > 2 || !parts.every(function (x) { return PART.test(x); })) throw new Error('bad photo name');
  return parts.length === 2 ? { folder: parts[0], file: parts[1] } : { folder: '', file: parts[0] };
}
function subFolder(name, make) {
  if (!name) return photoFolder();
  var it = photoFolder().getFoldersByName(name);
  if (it.hasNext()) return it.next();
  if (!make) throw new Error('no folder "' + name + '" in the photo folder on Drive');
  return photoFolder().createFolder(name);
}
/* One picture, by its name: its type and its bytes, base64. */
function photo(name) {
  var n = splitName(name);
  var it = subFolder(n.folder, false).getFilesByName(n.file);
  if (!it.hasNext()) throw new Error('not in the photo folder on Drive');
  var b = it.next().getBlob();
  return { name: String(name), type: b.getContentType(), data: Utilities.base64Encode(b.getBytes()) };
}
/* A picture sent from a phone: { folder, name, type, data (base64) }. Kept in
   that sub-folder (made if need be) under a name not yet taken there. */
function addPhoto(o) {
  var n = splitName((o.folder ? o.folder + '/' : '') + o.name);
  if (!/^image\//.test(String(o.type || ''))) throw new Error('not a picture');
  var f = subFolder(n.folder, true), file = n.file, dot = file.lastIndexOf('.'), stem = dot > 0 ? file.slice(0, dot) : file, ext = dot > 0 ? file.slice(dot) : '';
  for (var k = 2; f.getFilesByName(file).hasNext(); k++) file = stem + ' ' + k + ext;
  var blob = Utilities.newBlob(Utilities.base64Decode(String(o.data || '')), o.type, file);
  var made = f.createFile(blob);
  return { file: (n.folder ? n.folder + '/' : '') + file, id: made.getId() };
}
/* A path in My Drive ("Maison/Factures/Lit.pdf") to that file's address. */
function resolve(path) {
  var parts = String(path || '').split('/').map(function (x) { return x.trim(); }).filter(String);
  if (!parts.length) throw new Error('no path');
  var dir = DriveApp.getRootFolder();
  for (var i = 0; i < parts.length - 1; i++) {
    var d = dir.getFoldersByName(parts[i]);
    if (!d.hasNext()) throw new Error('no folder "' + parts.slice(0, i + 1).join('/') + '" in your Drive');
    dir = d.next();
  }
  var it = dir.getFilesByName(parts[parts.length - 1]);
  if (!it.hasNext()) throw new Error('no file "' + parts.join('/') + '" in your Drive');
  var f = it.next();
  return { id: f.getId(), name: f.getName(), type: f.getMimeType(), url: f.getUrl() };
}

function json(o) {
  return ContentService.createTextOutput(JSON.stringify(o))
    .setMimeType(ContentService.MimeType.JSON);
}

function book() { return SpreadsheetApp.openById(SHEET_ID); }

/* A cell as text: a date someone typed into the sheet by hand comes back as
   a Date, and the app wants YYYY-MM-DD. */
function cell(v, tz) {
  if (v instanceof Date) return Utilities.formatDate(v, tz || 'UTC', 'yyyy-MM-dd');
  return v;
}

/* A sheet's values, or nothing for a tab that was never written. */
function values(sh) {
  var v = sh.getDataRange().getValues();
  if (!v.length || !v[0].join('')) return [];
  return v;
}

/* Every tab, as { name, headers, rows } - the backups stay in the sheet. */
function pull() {
  var ss = book(), tz = ss.getSpreadsheetTimeZone();
  return ss.getSheets().filter(function (sh) { return !/ backup$/.test(sh.getName()); }).map(function (sh) {
    var v = values(sh).map(function (r) { return r.map(function (x) { return cell(x, tz); }); });
    return { name: sh.getName(), headers: v.length ? v[0] : [], rows: v.slice(1) };
  });
}

/* Merge what a phone sent, then hand every tab back, all under one lock so
   two phones syncing at once take turns. */
function sync(body) {
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    var ss = book(), wrote = {}, conflicts = {};
    /* an out-of-date phone writes nothing */
    var app = Number(body && body.app) || 0, newest = Number(config(ss, 'app')) || 0;
    if (app < newest) throw new Error('Slate v' + newest + ' is out - reload the app (About, Hard reload) to sync.');
    if (app > newest) setConfig(ss, 'app', String(app));
    ((body && body.tabs) || []).forEach(function (t) {
      backup(ss, t.name);
      var r = mergeTab(ss, t);
      wrote[t.name] = r.took;
      if (r.conflicts.length) conflicts[t.name] = r.conflicts;
    });
    SpreadsheetApp.flush();
    return { wrote: wrote, conflicts: conflicts, tabs: pull() };
  } finally {
    lock.releaseLock();
  }
}

/* ── Config: one value a row (Id, Value, Updated) ─────────────────────── */
function configRows(ss) {
  var sh = ss.getSheetByName('Config');
  return sh ? values(sh) : [];
}
function config(ss, id) {
  var v = configRows(ss);
  if (!v.length) return '';
  var h = v[0].map(String), I = h.indexOf('Id'), V = h.indexOf('Value');
  for (var i = 1; i < v.length; i++) if (String(v[i][I]) === id) return v[i][V];
  return '';
}
function setConfig(ss, id, value) {
  mergeTab(ss, { name: 'Config', headers: ['Id', 'Value', 'Updated'], rows: [[id, value, new Date().toISOString()]] });
}

/* ── the daily backup ─────────────────────────────────────────────────── */
function today(ss) { return Utilities.formatDate(new Date(), ss.getSpreadsheetTimeZone() || 'UTC', 'yyyy-MM-dd'); }
function backup(ss, name) {
  var day = today(ss), key = 'backup ' + name;
  if (String(config(ss, key)) === day) return;
  var sh = ss.getSheetByName(name);
  var v = sh ? values(sh) : [];
  if (v.length < 2) return;                    /* nothing to copy yet: try again at the next write */
  var bname = name + ' backup', bk = ss.getSheetByName(bname);
  var had = bk ? values(bk).length : 0;
  /* a tab emptied (or mostly) does not overwrite the copy taken before */
  if (v.length * 2 >= had) {
    bk = bk || ss.insertSheet(bname);
    bk.clearContents();
    var range = bk.getRange(1, 1, v.length, v[0].length);
    range.setNumberFormat('@');
    range.setValues(v);
  }
  setConfig(ss, key, day);
}

/* t: { name, headers, rows, bases }. Rows are keyed by the Id column. An
   incoming row with a base (bases[i]: the row as that phone last saw it,
   header to value) is taken when the sheet's row still matches the base on
   every column the phone sent, else its id is a conflict. With no base, it is
   taken when its Updated is the same or later. Rows keep their place; new
   ones go at the bottom. Returns { took, conflicts }. */
function mergeTab(ss, t) {
  var sh = ss.getSheetByName(t.name) || ss.insertSheet(t.name);
  var tz = ss.getSpreadsheetTimeZone();
  var v = values(sh);
  var have = v.length ? v[0].map(String) : [];
  var heads = (t.headers || []).map(String);
  have.forEach(function (h) { if (h && heads.indexOf(h) < 0) heads.push(h); });
  var ID = heads.indexOf('Id'), UP = heads.indexOf('Updated');
  if (ID < 0) throw new Error(t.name + ': no Id column');

  /* the sheet's rows, laid out on the merged headers */
  /* a row typed by hand with no Id gets one, so it is never written away */
  var rows = [], at = {}, stamp = new Date().getTime().toString(36);
  v.slice(1).forEach(function (r, n) {
    var o = heads.map(function (h) { var i = have.indexOf(h); return i < 0 ? '' : cell(r[i], tz); });
    if (!o.join('')) return;
    if (!String(o[ID] || '')) o[ID] = 'h' + stamp + n;
    var id = String(o[ID]);
    at[id] = rows.length; rows.push(o);
  });

  var took = 0, conflicts = [], sent = (t.headers || []).map(String);
  var str = function (x) { return x == null ? '' : String(x); };
  (t.rows || []).forEach(function (r, k) {
    var o = heads.map(function (h) { var i = (t.headers || []).indexOf(h); return i < 0 ? null : r[i]; });
    var id = String(o[ID] || '');
    if (!id) return;
    if (at[id] == null) {
      at[id] = rows.length; rows.push(o.map(function (x) { return x == null ? '' : x; })); took++;
      return;
    }
    var cur = rows[at[id]], base = t.bases && t.bases[k];
    if (base) {
      for (var j = 0; j < sent.length; j++) {
        var hi = heads.indexOf(sent[j]);
        if (str(cur[hi]) !== str(base[sent[j]])) { conflicts.push(id); return; }
      }
    } else if (UP >= 0 && String(o[UP] || '') < String(cur[UP] || '')) return;
    rows[at[id]] = o.map(function (x, i) { return x == null ? cur[i] : x; }); took++;
  });

  var out = [heads].concat(rows).map(function (r) {
    return r.map(function (x) { var s = x == null ? '' : x; return typeof s === 'string' && /^=/.test(s) ? "'" + s : s; });
  });
  /* written over in place: a stop half way leaves rows, never an empty tab;
     what lay beyond the new rows (rows removed by hand) is cleared after */
  var range = sh.getRange(1, 1, out.length, heads.length);
  range.setNumberFormat('@');
  range.setValues(out);
  if (v.length > out.length) sh.getRange(out.length + 1, 1, v.length - out.length, Math.max(heads.length, have.length)).clearContent();
  sh.setFrozenRows(1);
  return { took: took, conflicts: conflicts };
}
