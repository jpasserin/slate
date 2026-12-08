/* model.js — Slate 2: what is kept, as sheet tabs.

   Everything is a row with an Id, an Updated and a Deleted column. A step, a
   cost line, an update, a picture, a link are rows of their own with a parent,
   so two phones editing the same project rarely touch the same row.

   A parent is written "project:ID", "care:ID" or "request:ID" (or a bare id
   where the column says what it points to: a step's Checklist, a reading's
   Care). Every checklist belongs to one of the three: there are no loose ones.

   Projects are what you plan and build; Care items, what you keep up; Requests,
   what you have to deal with (a claim, a bank to change, a form to send). Each
   has one checklist, and Projects and Requests a budget and updates too.

   Each table: a one-letter key (used in the sync's "waiting" list), the tab's
   name, the store's key, and its columns: [Header, field, type]. Types:
     text   as typed            num    a number ('' when none)
     bool   'x' or ''           list   comma-separated (tags, people)
     lines  one item a line, merged line by line when two phones change it
     rule   a repeat rule, written in words ("every month on the 1st")
     json   an object, as JSON text */
(function (S) {
const STATUS_PC = ['To Do', 'In Progress', 'Waiting', 'Completed', 'Archived'];          /* projects, care items, requests */
const OWNERS = ['project', 'care', 'request'];
const STATUS_TASK = ['Backlog', 'Todo', 'In progress', 'Blocked', 'Waiting', 'Done'];   /* checklists */
const TAGS = ['Before', 'Render', 'Final', 'Plan', 'Receipt', 'Photo'];      /* pictures */

const base = [['Updated', 'updated', 'text'], ['Deleted', 'deleted', 'text']];
const T = (key, tab, store, cols) => ({ key, tab, store, cols: [['Id', 'id', 'text']].concat(cols, base) });
const TABLES = [
  T('P', 'Projects', 'projects', [['Name', 'name', 'text'], ['Status', 'status', 'text'], ['Description', 'description', 'text'], ['Kind', 'kind', 'text'], ['Cover', 'cover', 'text'],
    ['Target', 'target', 'num'], ['Currency', 'cur', 'text'], ['Room', 'room', 'text'], ['Order', 'order', 'num'], ['Tags', 'tags', 'list'], ['Created', 'created', 'text']]),
  T('C', 'Care', 'care', [['Name', 'name', 'text'], ['Status', 'status', 'text'], ['Description', 'description', 'text'], ['Kind', 'kind', 'text'], ['Info', 'info', 'lines'],
    ['Secrets', 'secrets', 'lines'], ['Readings', 'readings', 'lines'], ['Order', 'order', 'num'], ['Created', 'created', 'text']]),
  T('Q', 'Requests', 'requests', [['Name', 'name', 'text'], ['Status', 'status', 'text'], ['Description', 'description', 'text'], ['Order', 'order', 'num'], ['Tags', 'tags', 'list'],
    ['People', 'people', 'list'], ['Created', 'created', 'text']]),
  T('L', 'Checklists', 'lists', [['Title', 'title', 'text'], ['Parent', 'parent', 'text'], ['Status', 'status', 'text'], ['Tags', 'tags', 'list'],
    ['People', 'people', 'list'], ['Created', 'created', 'text'], ['Done on', 'doneOn', 'text']]),
  T('S', 'Steps', 'steps', [['Checklist', 'list', 'text'], ['Order', 'order', 'num'], ['Text', 'text', 'text'], ['Due', 'due', 'text'],
    ['Repeat', 'repeat', 'rule'], ['Done', 'done', 'bool'], ['Last', 'last', 'text'], ['Assignee', 'assignee', 'text']]),
  T('K', 'Costs', 'costs', [['Parent', 'parent', 'text'], ['Order', 'order', 'num'], ['Name', 'name', 'text'], ['Amount', 'amount', 'num'],
    ['Currency', 'cur', 'text'], ['Paid', 'paid', 'bool'], ['Paid on', 'paidOn', 'text'], ['Category', 'category', 'text'], ['Every', 'every', 'rule'], ['Link', 'link', 'text']]),
  T('U', 'Updates', 'updates', [['Parent', 'parent', 'text'], ['Date', 'date', 'text'], ['Text', 'text', 'text'], ['Pictures', 'pictures', 'list']]),
  T('N', 'Links', 'links', [['Parent', 'parent', 'text'], ['Order', 'order', 'num'], ['Label', 'label', 'text'], ['Url', 'url', 'text'],
    ['Path', 'path', 'text'], ['Drive id', 'driveId', 'text'], ['Type', 'type', 'text']]),
  T('I', 'Pictures', 'pictures', [['Parent', 'parent', 'text'], ['File', 'file', 'text'], ['Tag', 'tag', 'text'], ['Group', 'group', 'text'],
    ['Caption', 'caption', 'text'], ['Taken', 'taken', 'text'], ['Order', 'order', 'num']]),
  T('G', 'Guides', 'guides', [['Parent', 'parent', 'text'], ['Pinned', 'pinned', 'text'], ['Title', 'title', 'text'], ['Order', 'order', 'num']]),
  T('H', 'Guide sections', 'sections', [['Guide', 'guide', 'text'], ['Order', 'order', 'num'], ['Title', 'title', 'text'], ['Text', 'text', 'text']]),
  T('R', 'Readings', 'readings', [['Care', 'care', 'text'], ['Date', 'date', 'text'], ['Values', 'values', 'lines'], ['Note', 'note', 'text']]),
  T('O', 'Rooms', 'rooms', [['Name', 'name', 'text'], ['Json', 'json', 'json']]),
  T('Y', 'Layouts', 'layouts', [['Room', 'room', 'text'], ['Name', 'name', 'text'], ['Json', 'json', 'json'], ['Saved', 'saved', 'text']]),
  T('V', 'Views', 'views', [['Name', 'name', 'text'], ['Filter', 'filter', 'json'], ['Sort', 'sort', 'text'], ['Order', 'order', 'list']]),
];
const BY_KEY = Object.fromEntries(TABLES.map((t) => [t.key, t]));
const BY_STORE = Object.fromEntries(TABLES.map((t) => [t.store, t]));

/* a value as it goes into a cell, and back */
function toCell(type, v){
  if (v == null) return '';
  if (type === 'bool') return v ? 'x' : '';
  if (type === 'num') return v === '' ? '' : v;
  if (type === 'list') return (Array.isArray(v) ? v : S.list(v)).join(', ');
  if (type === 'rule') return v ? S.repeatText(v) : '';
  if (type === 'json') return v === '' ? '' : JSON.stringify(v);
  return String(v);
}
function fromCell(type, c){
  const s = c == null ? '' : String(c);
  if (type === 'bool') return S.bool(c);
  if (type === 'num') { const n = S.num(s); return n == null ? '' : n; }
  if (type === 'list') return S.list(s);
  if (type === 'lines') return S.lines(s).join('\n');
  if (type === 'rule') return s.trim() ? S.readRepeat(s) : null;
  if (type === 'json') { if (!s.trim()) return ''; try { return JSON.parse(s); } catch (e) { return ''; } }
  return s;
}
const headers = (t) => t.cols.map(([h]) => h);
const toRow = (t, rec) => t.cols.map(([, f, type]) => toCell(type, rec[f]));
/* a record from a row given as { header: value } */
function fromObj(t, o){ const r = {}; for (const [h, f, type] of t.cols) r[f] = fromCell(type, o[h]); return r; }
const fromRow = (t, row) => { const o = {}; headers(t).forEach((h, i) => { o[h] = row[i]; }); return fromObj(t, o); };
function blank(t, more){ const r = {}; for (const [, f, type] of t.cols) r[f] = type === 'bool' ? false : type === 'list' ? [] : type === 'rule' ? null : ''; return Object.assign(r, more || {}); }
/* the same record (apart from when it last changed)? */
const sameRec = (t, a, b) => { const u = headers(t).indexOf('Updated'), ra = toRow(t, a), rb = toRow(t, b); return ra.every((c, i) => i === u || String(c) === String(rb[i])); };

/* parents: "project:ID", "care:ID", "list:ID" */
const parentOf = (kind, id) => kind + ':' + id;
/* the project, care item or request a parent names (null when it is none of them) */
const OWNER_KEY = { project:'P', care:'C', request:'Q' };
const splitParent = (p) => { const i = String(p || '').indexOf(':'); return i < 0 ? { kind:'', id:'' } : { kind:p.slice(0, i), id:p.slice(i + 1) }; };

/* Status of a checklist made from a project's or care item's, and back. */
const pcStatus = (taskStatus) => ({ Done:'Completed', Waiting:'Waiting', 'In progress':'In Progress', Blocked:'In Progress' })[taskStatus] || 'To Do';

Object.assign(S, { OWNERS, OWNER_KEY, STATUS_PC, STATUS_TASK, TAGS, TABLES, BY_KEY, BY_STORE, toCell, fromCell, headers, toRow, fromObj, fromRow, blank, sameRec,
  parentOf, splitParent, pcStatus });
})(window.S2 = window.S2 || {});
