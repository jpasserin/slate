/* guides.js — Slate 2: reading a guide. A guide is sections (rows of Guide
   sections), each a light Markdown: paragraphs, "- " and "1. " lists,
   **bold**, "> " a note, "### " a heading, "| a | b |" tables (a |---| line
   under the first makes it a header), ![caption](photo.jpg) a photo from the
   Drive photo folder ("Folder/file.jpg" or "file.jpg"), and [page 9](§9) a
   link to the section of that number. Everything is escaped first: a cell can
   never be HTML. (Slate 1's renderer, unchanged.) */
(function (S) {
const esc = S.esc;
let photoWant = [];
const PHOTO = {};          /* name -> { url } | { err } | { loading:true } */

function inline(s){
  return esc(s).replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
    .replace(/\[([^\]]+)\]\(§\s*(\d+)\)/g, (m, t, n)=>`<button class="glink" data-gsec="${n}">${t}</button>`)
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, (m, t, u)=>`<a class="lnk" href="${u}" target="_blank" rel="noopener noreferrer">${t}</a>`);
}
const IMG = /^!\[([^\]]*)\]\(([^)\s]+)\)$/;
function photoHtml(cap, name){
  const p = PHOTO[name];
  if (!p || p.loading) { if (!p) photoWant.push(name); }
  const img = p && p.url ? `<img src="${esc(p.url)}" alt="${esc(cap)}">` : `<div class="ph">${p && p.err ? esc(p.err) : 'Loading the photo…'}</div>`;
  return `<figure>${img}${cap ? `<figcaption>${esc(cap)}</figcaption>` : ''}</figure>`;
}
function md(text){
  const out = [];
  for (const block of String(text||'').replace(/\r/g, '').split(/\n\s*\n/)) {
    const ls = block.split('\n').filter((l)=>l.trim());
    if (!ls.length) continue;
    const all = (re) => ls.every((l)=>re.test(l.trim()));
    if (all(/^\|/)) {
      /* a header row only when a |---| line follows it */
      const sep = (l) => /^\|?\s*:?-{2,}/.test(l.trim()), head = ls.length > 1 && sep(ls[1]);
      const rows = ls.filter((l)=>!sep(l)).map((l)=>l.trim().replace(/^\||\|$/g, '').split('|').map((c)=>c.trim()));
      out.push(`<div class="gtable"><table>${rows.map((r, i)=>`<tr>${r.map((c)=>i || !head ? `<td>${inline(c)}</td>` : `<th>${inline(c)}</th>`).join('')}</tr>`).join('')}</table></div>`);
    } else if (all(IMG)) {
      out.push(`<div class="figs">${ls.map((l)=>{ const m = IMG.exec(l.trim()); return photoHtml(m[1], m[2]); }).join('')}</div>`);
    } else if (/^\s*([-*]|\d+[.)])\s/.test(ls[0])) {
      const ol = /^\s*\d/.test(ls[0]), items = [];
      for (const l of ls) { const m = /^\s*(?:[-*]|\d+[.)])\s+(.*)$/.exec(l); if (m) items.push(inline(m[1])); else items[items.length-1] += '<br>' + inline(l.trim()); }
      out.push(`<${ol?'ol':'ul'}>${items.map((x)=>`<li>${x}</li>`).join('')}</${ol?'ol':'ul'}>`);
    } else if (all(/^>/)) {
      out.push(`<div class="callout">${ls.map((l)=>inline(l.trim().replace(/^>\s?/, ''))).join('<br>')}</div>`);
    } else if (/^#{1,4}\s/.test(ls[0])) {
      out.push(`<h4>${inline(ls[0].replace(/^#+\s*/, ''))}</h4>`);
      if (ls.length > 1) out.push(`<p>${ls.slice(1).map(inline).join('<br>')}</p>`);
    } else out.push(`<p>${ls.map((l)=>{ const m = IMG.exec(l.trim()); return m ? photoHtml(m[1], m[2]) : inline(l); }).join('<br>')}</p>`);
  }
  return out.join('');
}
/* A photo: from this phone's own cache, else through the script (it reads the
   Drive folder "Slate photos"), then kept for offline use. */
const PHOTO_CACHE = 'slate-photos';
const b64Blob = (b64, type) => { const bin = atob(b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new Blob([u], { type }); };
async function loadPhoto(name){
  if (PHOTO[name]) return;
  PHOTO[name] = { loading:true };
  try {
    const key = new URL('photo/' + encodeURIComponent(name), location.href).href;
    let blob = null;
    if (typeof caches !== 'undefined') { const hit = await (await caches.open(PHOTO_CACHE)).match(key); if (hit) blob = await hit.blob(); }
    if (!blob) {
      if (!S.connected()) throw new Error('Connect the sheet to see the photos.');
      const j = await S.BK.photo(S.store.backend, name);
      blob = b64Blob(j.data, j.type);
      if (typeof caches !== 'undefined') try { await (await caches.open(PHOTO_CACHE)).put(key, new Response(blob, { headers:{ 'Content-Type':j.type } })); } catch (e) { /* full: shown all the same */ }
    }
    PHOTO[name] = { url:URL.createObjectURL(blob) };
  } catch (e) { PHOTO[name] = { err:'Photo ' + name + ': ' + e.message }; }
  S.render();
}

/* after a redraw: fetch the photos the page asked for */
function loadWanted(){ const w = photoWant; photoWant = []; for (const n of new Set(w)) loadPhoto(n); }
/* a picture by its file name, as an <img> once it is here (a placeholder until then) */
function photoTag(name, cap){ const p = PHOTO[name]; if (!p) photoWant.push(name);
  return p && p.url ? `<img src="${esc(p.url)}" alt="${esc(cap || '')}">` : `<span class="ph sm">${p && p.err ? '!' : '…'}</span>`; }
Object.assign(S, { md, loadWanted, PHOTO, photoTag });
})(window.S2 = window.S2 || {});
