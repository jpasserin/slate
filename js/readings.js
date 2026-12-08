/* readings.js — Slate 2: what a care item measures (the pool's pH, the
   meters), its checks over time, the chart, and the Wi-Fi QR code. Slate 1's,
   on Slate 2's tables: a care item's Readings cell says what can be recorded,
   one a line ("pH | | 7.0-7.4", "Salt | g/L | 3-5", "Pressure | psi | -20",
   "Electricity | kWh | meter", "Cost | € | total -220"); each check is a row of Readings (its values
   "pH: 7.4" one a line, and a note).
   A meter is read as it stands (what was used is the difference); a total is
   what a period used or cost (a bill: "Consumption | kWh | total"), drawn as a
   bar per period, a limit after "total" (the monthly payment) as a line. */
(function (S) {
const { esc } = S;

function readDefs(s){
  return S.lines(s).map((l) => { let [name, unit, range] = l.split('|').map((x) => (x || '').trim());
    const tm = /^total\b\s*(.*)$/i.exec(range || ''); if (tm) range = tm[1];
    const d = { name, unit: unit || '', lo: null, hi: null, meter: /^meter$/i.test(range || ''), total: !!tm };
    const m = /^([\d.,]*)\s*[-–]\s*([\d.,]*)$/.exec(range || '');
    if (m) { d.lo = S.num(m[1]); d.hi = S.num(m[2]); }
    return d; }).filter((d) => d.name);
}
const valMap = (s) => { const o = {}; for (const { k, v } of S.kvLines(s)) if (k) o[k.toLowerCase()] = v; return o; };
/* a care item's checks, newest first */
const checksOf = (careId) => S.all('R').map((r, i) => [r, i]).filter(([r]) => !r.deleted && r.care === careId)
  .sort(([a, i], [b, j]) => String(b.date).localeCompare(String(a.date)) || String(b.updated).localeCompare(String(a.updated)) || j - i).map(([r]) => r);
/* the readings of one kind, oldest first, each a number on a day */
const series = (careId, d) => checksOf(careId).map((l) => ({ date: String(l.date).slice(0, 10), v: S.num(valMap(l.values)[d.name.toLowerCase()]) })).filter((p) => p.v != null && p.date).reverse();
const inRange = (d, v) => v == null || d.meter || (d.lo == null && d.hi == null) ? null : !((d.lo != null && v < d.lo) || (d.hi != null && v > d.hi));
const rangeText = (d) => d.meter ? 'meter' : d.total ? (d.hi != null ? '≤ ' + d.hi + ' a period' : 'a period') : d.lo != null && d.hi != null ? d.lo + '–' + d.hi : d.lo != null ? '≥ ' + d.lo : d.hi != null ? '≤ ' + d.hi : '';
/* a meter: what was used per day between two readings */
const perDay = (pts) => pts.slice(1).map((p, i) => { const q = pts[i], days = (S.dOf(p.date) - S.dOf(q.date)) / 864e5;
  return days > 0 ? { date: p.date, v: S.r2((p.v - q.v) / days), from: q.date } : null; }).filter(Boolean);
const ago = (d) => { const n = Math.round((S.dOf(S.TODAY()) - S.dOf(String(d).slice(0, 10))) / 864e5);
  return n <= 0 ? 'today' : n === 1 ? 'yesterday' : n < 14 ? n + ' days ago' : n < 60 ? Math.round(n / 7) + ' weeks ago' : Math.round(n / 30) + ' months ago'; };
const fmtV = (v) => String(v).replace(/\.0+$/, '');
/* the readings whose last value is out of its range */
const outOfRange = (c) => readDefs(c.readings).filter((d) => { const s = series(c.id, d); return s.length && inRange(d, s[s.length - 1].v) === false; });

/* A total's period: the month it mostly covers (half-way from the reading
   before; the first, the two weeks before it). */
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const periodOf = (pts, i) => { const t = S.dOf(pts[i].date).getTime(), t0 = i ? S.dOf(pts[i - 1].date).getTime() : t - 30 * 864e5;
  return new Date(t - Math.min(45 * 864e5, (t - t0) / 2)); };
const monthText = (d, year) => MON[d.getMonth()] + (year ? ' ' + d.getFullYear() : '');
const isMoney = (u) => /^(€|\$|eur|usd)$/i.test(u || '');
/* The off-peak share (a % reading named so: "Off-peak share | % |") is not a
   chart of its own: it is the bottom of the bars of the total it splits (the
   first total that is not money, the consumption). */
const shareOf = (defs) => defs.find((x) => !x.total && !x.meter && /%/.test(x.unit) && isOffPeak(x.name));
const splitOf = (defs) => shareOf(defs) && defs.find((x) => x.total && !isMoney(x.unit));
const sharesOn = (c, defs) => { const sh = shareOf(defs), o = {}; if (sh) series(c.id, sh).forEach((p) => { o[p.date] = Math.max(0, Math.min(100, p.v)); }); return o; };
/* A total's bars, one a period (the last 12), its value on top; over the limit in red, the limit dashed;
   split, its off-peak part at the bottom in green. */
function barChart(all, d, shares){
  const pts = all.slice(-12), off = all.length - pts.length, W = 320, H = 150, L = 8, R = 8, T = 16, B = 18;
  const top = Math.max(...pts.map((p) => p.v), d.hi != null ? d.hi : 0) * 1.08 || 1;
  const slot = (W - L - R) / Math.max(pts.length, 6), bw = Math.min(26, slot * .62), y = (v) => T + (H - T - B) * (1 - v / top);
  const nf = (v) => fmtV(v >= 100 ? Math.round(v) : Math.round(v * 10) / 10);
  return `<svg class="bigchart bars" viewBox="0 0 ${W} ${H}">
    <line x1="${L}" x2="${W - R}" y1="${H - B}" y2="${H - B}" stroke="var(--line)"/>
    ${pts.map((p, i) => { const x = L + slot * i + (slot - bw) / 2, over = inRange(d, p.v) === false;
      const hc = shares && shares[p.date] != null ? p.v * shares[p.date] / 100 : null;
      return `<rect x="${x}" y="${y(p.v)}" width="${bw}" height="${H - B - y(p.v)}" rx="4" fill="${over ? 'var(--bad)' : 'var(--accent2)'}"/>${hc ? `<rect class="hc" x="${x}" y="${y(hc)}" width="${bw}" height="${H - B - y(hc)}" rx="2" fill="var(--good)"/>` : ''}
      <text x="${x + bw / 2}" y="${y(p.v) - 4}" text-anchor="middle">${esc(nf(p.v))}</text>
      <text x="${x + bw / 2}" y="${H - 5}" text-anchor="middle">${esc(monthText(periodOf(all, off + i)))}</text>`; }).join('')}
    ${d.hi != null ? `<line x1="${L}" x2="${W - R}" y1="${y(d.hi)}" y2="${y(d.hi)}" stroke="var(--muted)" stroke-dasharray="4 4"/><text x="${W - R}" y="${y(d.hi) - 4}" text-anchor="end" class="u">${esc(fmtV(d.hi) + ' ' + d.unit)}</text>` : ''}
  </svg>`;
}
/* A total's card: the last period, against the one before; the last 12
   months added up; the price of a unit when a money total sits beside it. */
function totalCard(c, d, defs){
  const s = series(c.id, d), last = s[s.length - 1], prev = s[s.length - 2], ok = last ? inRange(d, last.v) : null;
  if (!last) return `<div class="cbig"><div class="rd"><span class="k">${esc(d.name)}</span><span class="v">—</span></div><div class="empty">No period recorded yet.</div></div>`;
  const per = (i) => monthText(periodOf(s, i), true), u = (v) => fmtV(S.r2(v)) + ' ' + d.unit;
  const year = s.filter((p) => S.dOf(last.date) - S.dOf(p.date) < 360 * 864e5), sum = year.reduce((n, p) => n + p.v, 0);
  const money = !isMoney(d.unit) && defs.find((x) => x.total && isMoney(x.unit)), lv = valMap((checksOf(c.id).find((l) => String(l.date).slice(0, 10) === last.date) || {}).values);
  const paid = money ? S.num(lv[money.name.toLowerCase()]) : null;
  const bits = [prev ? (last.v >= prev.v ? '+' : '−') + u(Math.abs(last.v - prev.v)) + ' on ' + per(s.length - 2) : '', year.length > 1 ? u(sum) + ' in ' + year.length + ' periods' : '',
    paid != null && last.v ? fmtV(Math.round(paid / last.v * 1000) / 1000) + ' ' + money.unit + '/' + d.unit : '', ok === false ? 'over ' + u(d.hi) : ''].filter(Boolean);
  const shares = splitOf(defs) === d ? sharesOn(c, defs) : null, sh = shares && shares[last.date];
  const legend = shares && Object.keys(shares).length ? `<div class="tleg"><span><i class="hc"></i>Off-peak${sh != null ? ' ' + fmtV(sh) + ' % · ' + esc(u(last.v * sh / 100)) : ''}</span><span><i></i>Peak${sh != null ? ' ' + esc(u(last.v * (100 - sh) / 100)) : ''}</span></div>` : '';
  return `<div class="cbig"><div class="rd"><span class="k">${esc(d.name)} · ${esc(per(s.length - 1))}</span><span class="v ${ok === false ? 'bad' : ''}">${esc(u(last.v))}</span></div>
    ${bits.length ? `<div class="tsub">${esc(bits.join(' · '))}</div>` : ''}${barChart(s, d, shares)}${legend}</div>`;
}

/* ---------------------------------------------------------- off-peak --
   Off-peak hours (heures creuses), from an item's info: a line whose label
   says so, the months it holds for in the label, the hours in the value:
     "Heures creuses nov.-mars: 0h26-6h26 et 12h56-14h56"
     "Off-peak: 22:00-6:00"   (all year)
   The season of today, whether it is off-peak now, until when, or when next. */
const MONTH_WORDS = [['jan'], ['feb', 'fev'], ['mar'], ['apr', 'avr'], ['may', 'mai'], ['jun', 'juin'], ['jul', 'juil'], ['aug', 'aou'], ['sep'], ['oct'], ['nov'], ['dec']];
const plain = (s) => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const monthOf = (w) => MONTH_WORDS.findIndex((alts) => alts.some((a) => w.startsWith(a)));
const isOffPeak = (k) => /creuses?|off.?peak|^hc\b/i.test(plain(k));
const hm = (m) => Math.floor(m / 60) % 24 + 'h' + String(m % 60).padStart(2, '0');
function offPeakOf(c){
  return S.kvLines(c.info).filter(({ k }) => k && isOffPeak(k)).map(({ k, v }) => {
    const ms = (plain(k).match(/[a-z]{3,}/g) || []).map(monthOf).filter((m) => m >= 0);
    const ranges = [...String(v).matchAll(/(\d{1,2})\s*[h:]\s*(\d{2})?\s*(?:-|–|à|a|to)\s*(\d{1,2})\s*[h:]\s*(\d{2})?/g)].map((m) => [+m[1] * 60 + +(m[2] || 0), +m[3] * 60 + +(m[4] || 0)]);
    return { label: k, months: ms.length >= 2 ? [ms[0], ms[ms.length - 1]] : null, ranges };
  }).filter((x) => x.ranges.length);
}
const inSeason = (x, m) => !x.months || (x.months[0] <= x.months[1] ? m >= x.months[0] && m <= x.months[1] : m >= x.months[0] || m <= x.months[1]);
function offPeakNow(c, now){
  now = now || new Date();
  const ss = offPeakOf(c), cur = ss.find((x) => inSeason(x, now.getMonth())); if (!cur) return null;
  const t = now.getHours() * 60 + now.getMinutes(), inR = ([a, b]) => a < b ? t >= a && t < b : t >= a || t < b;
  const r = cur.ranges.find(inR);
  if (r) return { cur, on: true, until: r[1], left: (r[1] - t + 1440) % 1440 };
  const next = cur.ranges.map(([a]) => ({ at: a, wait: (a - t + 1440) % 1440 })).sort((x, y) => x.wait - y.wait)[0];
  return { cur, on: false, at: next.at, left: next.wait };
}
const waitText = (m) => m < 60 ? m + ' min' : Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + String(m % 60).padStart(2, '0') : '');
const seasonText = (x) => x.months ? MON[x.months[0]] + ' – ' + MON[x.months[1]] : 'All year';
function offPeakHtml(c){
  const ss = offPeakOf(c); if (!ss.length) return '';
  const n = offPeakNow(c);
  return `<div class="sec">Off-peak hours</div>
    ${n ? `<div class="hcnow${n.on ? ' on' : ''}">${n.on ? `Off-peak now · until ${hm(n.until)} <span class="muted">(${waitText(n.left)})</span>` : `Peak now · off-peak at ${hm(n.at)} <span class="muted">(in ${waitText(n.left)})</span>`}</div>` : ''}
    ${ss.map((x) => `<div class="kv${n && n.cur === x ? ' cur' : ''}"><span class="k">${esc(seasonText(x))}</span><span class="v">${esc(x.ranges.map(([a, b]) => hm(a) + '–' + hm(b)).join(' · '))}</span></div>`).join('')}`;
}

/* The chart of one reading: its values over time, its range as a green band,
   out of range in red, the lowest and highest on the left, first and last day. */
function bigChart(pts, d, unit){
  const W = 320, H = 150, L = 34, R = 8, T = 10, B = 20, t0 = S.dOf(pts[0].date).getTime(), t1 = S.dOf(pts[pts.length - 1].date).getTime();
  let lo = Math.min(...pts.map((p) => p.v)), hi = Math.max(...pts.map((p) => p.v));
  if (d && d.lo != null) lo = Math.min(lo, d.lo); if (d && d.hi != null) hi = Math.max(hi, d.hi);
  if (hi === lo) { hi += 1; lo -= 1; }
  const pad = (hi - lo) * .08; lo -= pad; hi += pad;
  const x = (t) => L + (W - L - R) * (t1 === t0 ? 1 : (t - t0) / (t1 - t0)), y = (v) => T + (H - T - B) * (hi - v) / (hi - lo);
  const nf = (v) => fmtV(Math.round(v * 100) / 100);
  const band = d && (d.lo != null || d.hi != null) ? `<rect x="${L}" width="${W - L - R}" y="${y(d.hi != null ? d.hi : hi)}" height="${Math.max(0, y(d.lo != null ? d.lo : lo) - y(d.hi != null ? d.hi : hi))}" fill="var(--good)" opacity=".13"/>` : '';
  const ticks = [hi - pad, lo + pad].concat(d && d.lo != null ? [d.lo] : [], d && d.hi != null ? [d.hi] : []).filter((v, i, a) => a.findIndex((u) => Math.abs(u - v) < (hi - lo) * .06) === i);
  const xy = pts.map((p) => [x(S.dOf(p.date).getTime()), y(p.v)]);
  return `<svg class="bigchart" viewBox="0 0 ${W} ${H}">${band}
    ${ticks.map((v) => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)" stroke-width="1"/><text x="${L - 5}" y="${y(v) + 3}" text-anchor="end">${esc(nf(v))}</text>`).join('')}
    <polyline points="${xy.map((q) => q.join(',')).join(' ')}" fill="none" stroke="var(--accent2)" stroke-width="2"/>
    ${xy.map((q, i) => `<circle cx="${q[0]}" cy="${q[1]}" r="3.2" fill="${d && inRange(d, pts[i].v) === false ? 'var(--bad)' : 'var(--accent2)'}"/>`).join('')}
    <text x="${L}" y="${H - 5}">${esc(S.dLabel(pts[0].date))}</text><text x="${W - R}" y="${H - 5}" text-anchor="end">${esc(S.dLabel(pts[pts.length - 1].date))}</text>
    ${unit ? `<text x="${W - R}" y="${T + 2}" text-anchor="end" class="u">${esc(unit)}</text>` : ''}</svg>`;
}

/* Data: + New check; a chip per reading picks the chart; every reading's last
   value (a tap picks its chart); then every check, newest first. A chip is
   left out for a reading never recorded (when others are) and for the
   off-peak share (it is in the consumption's bars). An item of bills only
   (every chart a total) shows its charts alone. */
function dataHtml(c, P){
  const defs = readDefs(c.readings), logs = checksOf(c.id), share = splitOf(defs) ? shareOf(defs) : null;
  const withData = defs.filter((d) => d !== share && series(c.id, d).length);
  const shown = defs.filter((x) => x !== share && (!withData.length || withData.includes(x)));
  const d = shown.find((x) => S.same(x.name, P.chart || '')) || withData[0] || shown[0];
  const bills = shown.length && shown.every((x) => x.total);
  const add = '<button class="cadd" data-rnew="1" aria-label="New check">+</button>';
  const pick = `<div class="cpick">${shown.length > 1 ? shown.map((x) => `<button class="chip sm${d === x ? ' on' : ''}${series(c.id, x).length ? '' : ' none'}" data-rchart="${esc(x.name)}">${esc(x.name)}</button>`).join('') : ''}${add}</div>`;
  let main = '';
  if (d) { const s = series(c.id, d), last = s[s.length - 1];
    if (d.total) main = totalCard(c, d, defs);
    else if (d.meter) { const pd = perDay(s), r = pd[pd.length - 1];
      main = `<div class="cbig"><div class="rd"><span class="k">${esc(d.name)} per day</span><span class="v">${r ? esc(fmtV(r.v) + ' ' + d.unit) : '—'}</span><span class="when">${last ? esc('meter ' + fmtV(last.v) + ' ' + d.unit + ' · ' + ago(last.date)) : ''}</span></div>
        ${pd.length >= 2 ? bigChart(pd, null, d.unit + '/day') : `<div class="empty">${s.length ? 'One more reading and the use per day shows here.' : 'No reading yet.'}</div>`}</div>`; }
    else { const ok = last ? inRange(d, last.v) : null;
      main = `<div class="cbig"><div class="rd"><span class="k">${esc(d.name)}</span><span class="v ${ok === false ? 'bad' : ok ? 'good' : ''}">${last ? esc(fmtV(last.v) + ' ' + d.unit) : '—'}</span><span class="when">${esc([rangeText(d) ? 'aim ' + rangeText(d) : '', last ? ago(last.date) : ''].filter(Boolean).join(' · '))}</span></div>
        ${s.length >= 2 ? bigChart(s.slice(-60), d, d.unit) : `<div class="empty">${s.length ? 'One more reading and its curve shows here.' : 'No reading yet.'}</div>`}</div>`; } }
  const latest = defs.map((x) => { const s = series(c.id, x), last = s[s.length - 1], ok = last && !x.meter ? inRange(x, last.v) : null;
    return `<div class="rd tap${d === x ? ' sel' : ''}" data-rchart="${esc(x.name)}"><span class="k">${esc(x.name)}</span><span class="v ${ok === false ? 'bad' : ok ? 'good' : ''}">${last ? esc(fmtV(last.v) + ' ' + x.unit) : '—'}</span><span class="when">${last ? esc(S.dLabel(last.date)) : ''}</span></div>`; }).join('');
  return `
    ${pick}${main}
    ${bills ? '' : `${defs.length ? `<div class="sec">Last values</div>${latest}` : '<div class="hint">✏️ to say what this item measures (Readings).</div>'}
    <div class="sec">History</div>
    ${logs.slice(0, 40).map((l) => `<div class="upd"><span class="when">${esc(S.dLabel(l.date))}</span><div class="info">${S.kvLines(l.values).map(({ k, v }) => { const x = defs.find((y) => S.same(y.name, k)), ok = x ? inRange(x, S.num(v)) : null;
      return `<span class="lv ${ok === false ? 'bad' : ''}">${esc(k)} <b>${esc(v)}</b>${x && x.unit ? ' ' + esc(x.unit) : ''}</span>`; }).join(' ')}${l.note ? `<div>${esc(l.note)}</div>` : ''}</div>${S.xBtn('rx', l.id, P.delArm === 'R:' + l.id)}</div>`).join('')
      || '<div class="empty">Nothing recorded yet.</div>'}`}`;
}
/* New check: one field per reading, the day (today) and a note. */
function checkSheet(c, P){
  const r = P.check, defs = readDefs(c.readings);
  return `
  <div class="sheetwrap">
    <div class="scrim" data-rclose="1"></div>
    <div class="sheet${r.fresh ? ' enter' : ''}">
      <h3>${esc(c.name)}: new check</h3>
      <div class="field"><label>Day</label><input type="date" id="rDate" value="${esc(r.date)}"></div>
      ${defs.map((d, i) => `<div class="field"><label class="keep"><span>${esc(d.name)}${d.unit ? ' (' + esc(d.unit) + ')' : ''}</span><span>${esc(rangeText(d))}</span></label>
        <input id="rV${i}" inputmode="decimal" value="${esc(r.vals[i] || '')}"></div>`).join('')}
      <div class="field"><label>Note</label><textarea id="rNote" placeholder="What was done, what was seen…">${esc(r.note)}</textarea></div>
      <div class="foot"><button class="btn primary" style="flex:1" data-rsave="1">Save</button><button class="btn close" data-rclose="1">Cancel</button></div>
    </div>
  </div>`;
}
function wireData(c, P){
  const defs = readDefs(c.readings), done = () => { P.delArm = null; S.render(); };
  S.on('rchart', (n) => { P.chart = n; done(); });
  S.on('rnew', () => { P.check = { fresh: true, date: S.TODAY(), vals: {}, note: '' }; S.render(); P.check.fresh = false; });
  S.on('rx', (id) => S.twoTap(P, 'R:' + id, () => { const r = S.byId('R', id); if (r) S.remove('R', r, true); done(); }));
  const r = P.check;
  if (r) {
    S.field('rDate', (v) => { r.date = v; }); S.field('rNote', (v) => { r.note = v; });
    defs.forEach((d, i) => S.field('rV' + i, (v) => { r.vals[i] = v; }));
    S.on('rclose', () => { P.check = null; S.render(); });
    S.on('rsave', () => {
      const values = defs.map((d, i) => [d.name, String(r.vals[i] || '').trim()]).filter(([, v]) => v).map(([k, v]) => k + ': ' + v).join('\n');
      if (values || r.note.trim()) S.add('R', { care: c.id, date: r.date || S.TODAY(), values, note: r.note.trim() }, true);
      P.check = null; done(); });
  }
}

/* ---------------------------------------------------------------- Wi-Fi --
   An item with a "Wifi name" and a "Wifi password" (in its info or secrets)
   gets a QR code a phone can scan to join. Drawn here by qrcode-generator,
   fetched the first time it is asked for (nothing is sent to it). */
const QR_SVG = {};
let qrLib = null;
const wifiOf = (c) => { const kv = S.kvLines(c.info).concat(S.kvLines(c.secrets));
  const ssid = (kv.find((x) => /^(wi-?fi( name)?|ssid|network)$/i.test(x.k)) || {}).v, pass = (kv.find((x) => /^(wi-?fi )?(password|key)$/i.test(x.k)) || {}).v;
  return ssid ? { ssid, pass: pass || '' } : null; };
const wifiText = (w) => { const e = (s) => String(s).replace(/([\\;,:"])/g, '\\$1'); return 'WIFI:T:' + (w.pass ? 'WPA' : 'nopass') + ';S:' + e(w.ssid) + ';P:' + e(w.pass) + ';;'; };
function makeQr(text){
  if (QR_SVG[text] || typeof document.createElement !== 'function') return;
  qrLib = qrLib || new Promise((res, rej) => { const s = document.createElement('script');
    s.src = 'https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js'; s.onload = () => res(window.qrcode); s.onerror = rej; document.head.appendChild(s); });
  qrLib.then((qrcode) => { const q = qrcode(0, 'M'); q.addData(text); q.make(); const n = q.getModuleCount(); let p = '';
    for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (q.isDark(r, k)) p += `M${k} ${r}h1v1h-1z`;
    QR_SVG[text] = `<svg viewBox="-2 -2 ${n + 4} ${n + 4}" shape-rendering="crispEdges"><rect x="-2" y="-2" width="${n + 4}" height="${n + 4}" fill="#fff"/><path d="${p}" fill="#000"/></svg>`; S.render(); })
    .catch(() => { qrLib = null; QR_SVG[text] = '<div class="ph">Go online once to draw the QR code.</div>'; S.render(); });
}
function wifiHtml(c, P){
  const w = wifiOf(c); if (!w) return '';
  if (P.qr) makeQr(wifiText(w));
  return `<div class="sec"><span>Wi-Fi</span><button class="chip sm${P.qr ? ' on' : ''}" data-wqr="1">${P.qr ? 'Hide QR' : 'QR code'}</button></div>
    ${P.qr ? `<div class="qr">${QR_SVG[wifiText(w)] || '<div class="ph">Drawing…</div>'}<div class="hint">${esc(w.ssid)}: point a phone's camera here to join.</div></div>` : ''}`;
}

Object.assign(S, { offPeakOf, offPeakNow, offPeakHtml, isOffPeak, barChart, periodOf, readDefs, valMap, checksOf, series, inRange, rangeText, perDay, ago, fmtV, outOfRange, bigChart, dataHtml, checkSheet, wireData, wifiOf, wifiText, wifiHtml });
})(window.S2 = window.S2 || {});
