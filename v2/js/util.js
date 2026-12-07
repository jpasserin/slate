/* util.js — Slate 2: the small helpers every part uses. Dates, money, text
   lists, escaping, and the repeating-step rules (carried over unchanged from
   Slate 1, so a rule means the same thing in both). */
(function (S) {
const SYM = { EUR:'€', USD:'$' };
const NOW = () => new Date().toISOString();
const ymd = (d) => d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const TODAY = () => ymd(new Date());
/* Sunday of this week: a reminder up to it is due. */
const weekEnd = () => { const d = new Date(); d.setDate(d.getDate() + (7 - (d.getDay() || 7))); return ymd(d); };
/* Sunday of next week: Monday to it is next week. */
const nextWeekEnd = () => { const d = new Date(); d.setDate(d.getDate() + (7 - (d.getDay() || 7)) + 7); return ymd(d); };
const uid = (p) => (p||'t') + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const linkUrl = (u) => { const v = String(u||'').trim(); if (!v) return ''; return /^[a-z][a-z0-9+.-]*:/i.test(v) ? v : 'https://' + v.replace(/^\/+/, ''); };
const safeUrl = (u) => /^https?:\/\//i.test(u) ? u : '';
/* what a link shows when it has no label: the site and the path, short */
/* The site a link is on, its name and extension: http://www.hello.com/test is
   hello.com, docs.google.com is google.com, www.bbc.co.uk/news is bbc.co.uk. */
function siteOf(u){
  if (/^[a-z][a-z0-9+.-]*:/i.test(String(u||'').trim()) && !/^https?:\/\//i.test(String(u).trim())) return '';   // not a web address
  const m =/^(?:[a-z][a-z0-9+.-]*:\/\/)?([^/?#:@]+)/i.exec(String(u||'').trim());
  if (!m) return '';
  const parts = m[1].toLowerCase().split('.').filter(Boolean);
  if (parts.length <= 2 || /^\d+$/.test(parts[parts.length-1])) return parts.join('.');
  /* a two-part ending (co.uk, com.au, gouv.fr) keeps one more */
  const two = parts[parts.length-1].length===2 && /^(co|com|net|org|gov|gouv|ac|edu|ne|or)$/.test(parts[parts.length-2]);
  return parts.slice(two ? -3 : -2).join('.');
}
/* what a link shows: its label, else its site */
const linkText = (l) => l.label || siteOf(l.url) || l.url;
/* This week: a step not done, due by Sunday - the late ones too. */
const dueThisWeek = (t) => { const d = nextDue(t); return !!d && d <= weekEnd(); };
/* ------------------------------------------------------ repeating steps --
   A step can come back: every N days; every N weeks, on the weekdays picked;
   every N months, on a day of the month (or the last day), or on a weekday
   of it (the 2nd Tuesday, the last Friday); every N years, on a day. Ticked,
   it is not done: the day goes into "last" and the step moves on to its next
   date - from the date it was due, so one paid late is still owed next time.
   rule: { n, unit:'day'|'week'|'month'|'year', days:[0-6], by:'date'|'weekday',
           day:1-31|-1 (last), nth:1-5|-1 (last), wd:0-6, month:1-12 } */
const WD = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const ORD = (n) => n===-1 ? 'last' : n + (n===1 ? 'st' : n===2 ? 'nd' : n===3 ? 'rd' : 'th');
const dOf = (s) => { const [y,m,d] = String(s).split('-').map(Number); return new Date(y, m-1, d); };
const lastDay = (y, m0) => new Date(y, m0+1, 0).getDate();
/* a rule as kept: only what its unit uses, the rest at rest */
function canon(r){
  const c = { n:Math.max(1, Math.min(99, +r.n||1)), unit:r.unit, days:[], by:'date', day:1, nth:1, wd:0, month:1 };
  if (r.unit==='week') c.days = (r.days||[]).slice().sort((a,b)=>((a+6)%7)-((b+6)%7));
  if (r.unit==='month') { if (r.by==='weekday') { c.by = 'weekday'; c.nth = r.nth; c.wd = r.wd; } else c.day = r.day; }
  if (r.unit==='year') { c.day = r.day; c.month = r.month; }
  return c;
}
/* a rule made, or kept, around a date: what it falls on comes from the date */
function anchored(r, due){
  const d = dOf(due), dd = d.getDate(), out = { n:Math.max(1, +r.n||1), unit:r.unit, days:(r.days||[]).slice(), by:r.by||'date', day:r.day, nth:r.nth, wd:d.getDay(), month:d.getMonth()+1 };
  if (out.unit==='week' && !out.days.length) out.days = [d.getDay()];
  if (out.day!==-1) out.day = dd;
  if (out.nth!==-1) out.nth = Math.ceil(dd/7);
  if (out.unit==='year') { out.day = dd; out.by = 'date'; }
  return canon(out);
}
/* the day of the nth weekday (or the last) of a month */
function nthWeekday(y, m0, nth, wd){
  if (nth===-1) { const L = lastDay(y, m0); const back = (new Date(y, m0, L).getDay() - wd + 7) % 7; return L - back; }
  const first = (wd - new Date(y, m0, 1).getDay() + 7) % 7 + 1, day = first + (nth-1)*7;
  return day <= lastDay(y, m0) ? day : day - 7;      /* a 5th that is not there: the last */
}
/* the next date the rule falls on, after `from` */
function nextOcc(from, r){
  const f = dOf(from), n = Math.max(1, +r.n||1);
  if (r.unit==='day') { f.setDate(f.getDate() + n); return ymd(f); }
  if (r.unit==='week') {
    const days = (r.days && r.days.length) ? r.days : [f.getDay()];
    const mon = (d) => { const x = new Date(d); x.setDate(x.getDate() - (x.getDay()+6)%7); x.setHours(12); return x; };
    const m0 = mon(f);
    for (let i = 1; i <= 7*n + 7; i++) { const d = new Date(f); d.setDate(d.getDate()+i);
      const wk = Math.round((mon(d) - m0) / 864e5 / 7);
      if (wk % n === 0 && days.includes(d.getDay())) return ymd(d); }
    f.setDate(f.getDate() + 7*n); return ymd(f);
  }
  const step = r.unit==='year' ? 12*n : n;
  for (let k = 0; k <= 12*5*n + 12; k += step) {
    const t = new Date(f.getFullYear(), (r.unit==='year' ? (+r.month||f.getMonth()+1)-1 : f.getMonth()) + k, 1);
    const y = t.getFullYear(), m0 = t.getMonth(), L = lastDay(y, m0);
    const day = r.unit==='month' && r.by==='weekday' ? nthWeekday(y, m0, r.nth||1, r.wd||0) : r.day===-1 ? L : Math.min(+r.day||1, L);
    const c = new Date(y, m0, day);
    if (c > f) return ymd(c);
  }
  return from;
}
/* the rule in words: "every 2 weeks on Mon, Thu", "every month on the 2nd Tue" */
function repeatText(r){
  if (!r) return '';
  const unit = r.unit + (r.n>1 ? 's' : ''), head = 'every ' + (r.n>1 ? r.n + ' ' : '') + unit;
  if (r.unit==='week') return head + (r.days.length ? ' on ' + r.days.slice().sort((a,b)=>((a+6)%7)-((b+6)%7)).map((d)=>WD[d]).join(', ') : '');
  if (r.unit==='month') return head + (r.by==='weekday' ? ' on the ' + ORD(r.nth) + ' ' + WD[r.wd] : r.day===-1 ? ' on the last day' : ' on the ' + ORD(r.day));
  if (r.unit==='year') return head + ' on ' + r.day + ' ' + MON[(r.month||1)-1];
  return head;
}
function readRepeat(txt){
  const m = /^every\s+(?:(\d+)\s+)?(day|week|month|year)s?(?:\s+on\s+(?:the\s+)?(.+))?$/i.exec(String(txt||'').trim());
  if (!m) return null;
  const r = { n:+(m[1]||1), unit:m[2].toLowerCase(), days:[], by:'date', day:1, nth:1, wd:0, month:1 }, on = (m[3]||'').trim();
  const wdOf = (w) => WD.findIndex((x)=>same(x, String(w).slice(0,3)));
  if (r.unit==='week') r.days = on.split(/[\s,]+/).map(wdOf).filter((x)=>x>=0);
  else if (r.unit==='month') { let k;
    if (/^last day$/i.test(on)) r.day = -1;
    else if ((k = /^(\d+)(?:st|nd|rd|th)?$/i.exec(on))) r.day = +k[1];
    else if ((k = /^(\d)(?:st|nd|rd|th)|^(last)/i.exec(on))) { const w = wdOf(on.split(/\s+/)[1]||''); if (w>=0) { r.by = 'weekday'; r.nth = k[2] ? -1 : +k[1]; r.wd = w; } } }
  else if (r.unit==='year') { const k = /^(\d+)\s+(\w{3})/.exec(on); if (k) { r.day = +k[1]; r.month = Math.max(1, MON.findIndex((x)=>same(x, k[2]))+1); } }
  return canon(r);
}
/* a step ticked: a repeating one moves on, a plain one is done (or not) */
function tickStep(st){
  if (st.repeat && !st.done) { st.last = TODAY(); st.due = nextOcc(st.due || TODAY(), st.repeat); return; }
  st.done = !st.done;
}
const dueClass = (d) => !d ? '' : d < TODAY() ? 'late' : d <= weekEnd() ? 'due' : '';
const r2 = (x) => Math.round(x*100)/100;
/* an amount as typed: a comma is a decimal point too */
const num = (a) => { const s = String(a==null?'':a).replace(',', '.').trim(); return s==='' || !isFinite(+s) ? null : +s; };
const money = (v, cur) => (v<0?'-':'') + SYM[cur] + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits:2, maximumFractionDigits:2 });
const MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const dLabel = (d) => { if (!d) return ''; const s = String(d).slice(0,10); const [y,m,dd] = s.split('-');
  return (+dd) + ' ' + MON[+m-1] + (y===TODAY().slice(0,4) ? '' : ' ' + y); };
/* Known tags and people: everything any task carries, most used first. */
const known = (field) => { const n = {}; for (const t of live()) for (const x of t[field]) n[x] = (n[x]||0) + 1;
  return Object.keys(n).sort((a,b)=>n[b]-n[a] || a.localeCompare(b)); };
const same = (a, b) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase();
/* One colour per name, the same on every phone. */
const PALETTE = ['#3b82f6','#4ade80','#fbbf24','#f87171','#a78bfa','#22d3ee','#fb923c','#f472b6'];
const colorOf = (s) => { let h = 0; for (const c of String(s).toLowerCase()) h = (h*31 + c.charCodeAt(0)) >>> 0; return PALETTE[h % PALETTE.length]; };
const lines = (s) => String(s==null?'':s).split(/\r?\n/).map((x)=>x.trim()).filter(Boolean);
const list = (s) => String(s==null?'':s).split(',').map((x)=>x.trim()).filter(Boolean);
const esc = (s) => String(s==null?'':s).replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const kvLines = (s) => lines(s).map((l)=>{ const i = l.indexOf(':'); return i<0 ? { k:'', v:l } : { k:l.slice(0,i).trim(), v:l.slice(i+1).trim() }; });
const kvText = (kv) => kv.map(({ k, v }) => (k ? k + ': ' : '') + v).join('\n');
const MON_ = MON;
/* a boolean from a cell: x, true, yes, 1 */
const bool = (v) => v === true || /^(x|true|yes|1|✓)$/i.test(String(v == null ? '' : v).trim());

Object.assign(S, { SYM, NOW, ymd, TODAY, weekEnd, nextWeekEnd, uid, linkUrl, safeUrl, siteOf, WD, ORD, dOf, lastDay, canon, anchored,
  nthWeekday, nextOcc, repeatText, readRepeat, tickStep, dueClass, r2, num, money, MON: MON_, dLabel, same, PALETTE, colorOf,
  lines, list, esc, kvLines, kvText, bool });
})(window.S2 = window.S2 || {});
