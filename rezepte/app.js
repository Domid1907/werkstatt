// Domis Küche: Rezepte. Alle Daten kommen aus dem lokalen Speicher, Sync läuft im Hintergrund.
{
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = s => String(s || '').toLowerCase().replace(/ß/g, 'ss').normalize('NFD').replace(/[̀-ͯ]/g, '');
const lines = s => String(s || '').split(/\n+/).map(x => x.trim()).filter(Boolean);
const safeLink = u => { u = String(u || '').trim(); return /^https:\/\//i.test(u) ? u : ''; };
const PH = '<svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.3" aria-hidden="true"><ellipse cx="13" cy="13" rx="8" ry="6.5"/><ellipse cx="13" cy="13" rx="4.5" ry="3.5"/><path d="M3 5v14M2 5v3a1 1 0 002 0V5"/></svg>';

const Store = Areas.rezepte.store, Sync = Areas.rezepte.sync;

let recipes = [], loaded = false, editing = null, newPhoto = null, dropPhoto = false, saving = false;
const urls = new Map(); // photoId -> object URL
const photo = id => (id && urls.get(id)) || '';

function toast(t) { const el = $('toast'); el.textContent = t; el.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => el.hidden = true, 3200); }

async function load() {
  recipes = (await Store.all()).filter(r => !r.deleted)
    .sort((a, b) => (a.title || '').localeCompare(b.title || '', 'de', { sensitivity: 'base' }));
  for (const p of await Store.allPhotos()) if (!urls.has(p.id) && p.blob) urls.set(p.id, URL.createObjectURL(p.blob));
  loaded = true; route(true);
}

/* ---------- Verzeichnis ---------- */
function renderList() {
  const raw = $('q').value.trim(), terms = norm(raw).split(/\s+/).filter(Boolean);
  $('qx').hidden = !raw;
  const rows = [];
  for (const r of recipes) {
    const zut = lines(r.ingredients);
    const hay = norm(r.title) + ' ' + zut.map(norm).join(' ');
    if (terms.length && !terms.every(t => hay.includes(t))) continue;
    let sub = esc(zut.length ? zut.length + (zut.length === 1 ? ' Zutat' : ' Zutaten') : 'Noch keine Zutaten');
    if (terms.length) {
      const hits = zut.filter(z => terms.some(t => norm(z).includes(t)));
      if (hits.length) sub = 'enthält: <b>' + hits.slice(0, 3).map(esc).join(', ') + '</b>';
    }
    const p = photo(r.photoId);
    rows.push(`<li><button class="item" data-id="${esc(r.id)}"><span class="thumb">${p ? `<img src="${esc(p)}" alt="" loading="lazy">` : PH}</span><span><h3>${esc(r.title || 'Ohne Namen')}</h3><small>${sub}</small></span></button></li>`);
  }
  $('list').innerHTML = rows.join('');
  const n = recipes.length;
  $('count').textContent = !loaded ? 'Lädt …' : n === 0 ? 'Dein Rezeptbuch ist noch leer' : n === 1 ? '1 Rezept' : n + ' Rezepte';
  const empty = loaded && !rows.length;
  $('empty').hidden = !empty;
  if (empty) $('empty').textContent = n ? 'Kein Rezept passt zu „' + raw + '“.' : 'Noch keine Rezepte. Tipp unten rechts auf +, um dein erstes Rezept anzulegen.';
}

/* ---------- Rezeptseite ---------- */
function renderRec(id) {
  const r = recipes.find(x => x.id === id), v = $('vRec');
  if (!r) { if (loaded) location.hash = ''; return; }
  const zut = lines(r.ingredients), st = lines(r.steps), src = safeLink(r.link), p = photo(r.photoId);
  let host = ''; try { host = src ? new URL(src).hostname.replace(/^www\./, '') : ''; } catch (e) {}
  const back = `<button class="round" id="rBack" style="left:12px" aria-label="Zurück zum Verzeichnis"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button>`;
  v.innerHTML = `<div class="recwrap">${p ? `<img class="hero" src="${esc(p)}" alt="${esc(r.title)}">${back}` : `<div class="topbar"><button class="btn ghost" id="rBack">Alle Rezepte</button></div>`}</div>
  <article class="page">
    <h2>${esc(r.title || 'Ohne Namen')}</h2>
    ${src ? `<p class="src">Gefunden auf <a href="${esc(src)}" target="_blank" rel="noopener noreferrer">${esc(host || src)}</a></p>` : r.link ? `<p class="src">Quelle: ${esc(r.link)}</p>` : ''}
    <h3 class="sec">Zutaten</h3>
    ${zut.length ? `<ul class="zut">${zut.map(z => `<li>${esc(z)}</li>`).join('')}</ul>` : '<p class="none">Noch keine Zutaten eingetragen.</p>'}
    <h3 class="sec">Zubereitung</h3>
    ${st.length ? `<ol class="steps">${st.map(s => `<li><span>${esc(s)}</span></li>`).join('')}</ol>` : '<p class="none">Noch keine Schritte eingetragen.</p>'}
    <div class="acts"><button class="btn" id="rEdit">Rezept bearbeiten</button></div>
  </article>`;
}

/* ---------- Bearbeiten ---------- */
function setPreview(src) { $('fPrev').innerHTML = src ? `<img src="${esc(src)}" alt="Vorschau">` : PH; $('fRm').hidden = !src; }
function openForm(id) {
  const r = id ? recipes.find(x => x.id === id) : null;
  if (id && !r) { if (loaded) location.hash = ''; return; }
  editing = r ? r.id : null; newPhoto = null; dropPhoto = false;
  $('fHead').textContent = r ? 'Rezept bearbeiten' : 'Neues Rezept';
  $('fName').value = r?.title || ''; $('fZut').value = r?.ingredients || ''; $('fSteps').value = r?.steps || ''; $('fSrc').value = r?.link || '';
  setPreview(photo(r?.photoId)); $('fDel').hidden = !r;
}
async function shrink(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, no) => { const im = new Image(); im.onload = () => ok(im); im.onerror = no; im.src = url; });
    const s = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s);
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
    return await new Promise(ok => c.toBlob(b => ok(b), 'image/jpeg', 0.85));
  } catch (e) { return null; } finally { URL.revokeObjectURL(url); }
}
async function onFile(e) {
  const f = e.target.files && e.target.files[0]; e.target.value = '';
  if (!f) return;
  const b = await shrink(f);
  if (!b) { toast('Dieses Bildformat geht leider nicht. Bitte JPG oder PNG wählen.'); return; }
  newPhoto = b; dropPhoto = false; setPreview(URL.createObjectURL(b));
}
function normLink(u) { u = u.trim(); if (!u) return ''; if (/^http:\/\//i.test(u)) u = 'https://' + u.slice(7); else if (!/^[a-z]+:/i.test(u)) u = 'https://' + u; return u; }
async function trashPhoto(id) {
  if (!id) return;
  await Store.removePhoto(id); if (urls.has(id)) { URL.revokeObjectURL(urls.get(id)); urls.delete(id); }
  const t = (await Store.getMeta('photoTrash')) || []; t.push(id); await Store.setMeta('photoTrash', t);
}
async function save(ev) {
  ev.preventDefault();
  if (saving) return;
  const title = $('fName').value.trim();
  if (!title) { $('fName').focus(); toast('Bitte gib dem Gericht einen Namen.'); return; }
  saving = true; $('fSave').disabled = true;
  try {
    const old = editing ? await Store.get(editing) : null;
    let photoId = old?.photoId || '';
    if (newPhoto) {
      const pid = Store.uuid();
      await Store.putPhoto({ id: pid, blob: newPhoto, uploaded: false });
      urls.set(pid, URL.createObjectURL(newPhoto));
      if (photoId) await trashPhoto(photoId);
      photoId = pid;
    } else if (dropPhoto && photoId) { await trashPhoto(photoId); photoId = ''; }
    const now = Date.now();
    const rec = { id: old?.id || Store.uuid(), title, ingredients: $('fZut').value.trim(), steps: $('fSteps').value.trim(),
      link: normLink($('fSrc').value), photoId, createdAt: old?.createdAt || now, updatedAt: now, deleted: false, dirty: true };
    await Store.put(rec);
    editing = rec.id; await load(); editing = null;
    location.replace('#rezept-' + rec.id); toast('Gespeichert');
    Sync.soon();
  } catch (e) { toast('Speichern fehlgeschlagen: ' + (e?.message || e)); }
  finally { saving = false; $('fSave').disabled = false; }
}
async function del() {
  $('dlg').hidden = true;
  const r = await Store.get(editing); if (!r) return;
  await Store.put({ ...r, deleted: true, dirty: true, updatedAt: Date.now() });
  if (r.photoId) { await Store.removePhoto(r.photoId); urls.delete(r.photoId); }
  editing = null; location.replace('#'); await load(); toast('Rezept gelöscht'); Sync.soon();
}

/* ---------- Navigation über #, damit die Zurück-Taste des Handys funktioniert ---------- */
function show(v) { for (const x of ['vList', 'vRec', 'vForm']) $(x).hidden = x !== v; }
function route(refresh) {
  const h = location.hash.slice(1); let m;
  if (h === 'neu') { show('vForm'); if (!refresh) openForm(null); }
  else if ((m = h.match(/^bearbeiten-([\w-]+)$/))) { show('vForm'); if (!refresh || editing !== m[1]) openForm(m[1]); }
  else if ((m = h.match(/^rezept-([\w-]+)$/))) { show('vRec'); renderRec(m[1]); }
  else { show('vList'); renderList(); }
  if (!refresh) window.scrollTo(0, 0);
}
window.addEventListener('hashchange', () => route(false));
const back = fallback => { if (history.length > 1) history.back(); else location.hash = fallback; };

$('q').addEventListener('input', renderList);
$('qx').addEventListener('click', () => { $('q').value = ''; renderList(); $('q').focus(); });
$('list').addEventListener('click', e => { const b = e.target.closest('.item'); if (b) location.hash = 'rezept-' + b.dataset.id; });
$('add').addEventListener('click', () => { location.hash = 'neu'; });
$('vRec').addEventListener('click', e => {
  if (e.target.closest('#rBack')) back('');
  else if (e.target.closest('#rEdit')) location.hash = 'bearbeiten-' + location.hash.slice(8);
});
$('fCam').addEventListener('change', onFile); $('fGal').addEventListener('change', onFile);
$('fRm').addEventListener('click', () => { newPhoto = null; dropPhoto = true; setPreview(''); });
$('form').addEventListener('submit', save);
$('fCancel').addEventListener('click', () => { editing = null; back(''); });
$('fDel').addEventListener('click', () => {
  const r = recipes.find(x => x.id === editing); if (!r) return;
  $('dlgP').textContent = '„' + (r.title || 'Ohne Namen') + '“ und das Foto sind danach auf allen Geräten weg.';
  $('dlg').hidden = false; $('dlgNo').focus();
});
$('dlgNo').addEventListener('click', () => $('dlg').hidden = true);
$('dlgYes').addEventListener('click', del);
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('dlg').hidden) $('dlg').hidden = true; });

Sync.on(s => { $('syncBtn').dataset.s = s.state; $('syncT').textContent = s.text; }, load);
window.addEventListener('online', () => Sync.now());
window.addEventListener('offline', () => Sync.now());
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') Sync.now(); });
setInterval(() => { if (document.visibilityState === 'visible') Sync.now(); }, 120000);

(async () => {
  route(false);
  try { await load(); } catch (e) { toast('Lokaler Speicher nicht verfügbar.'); }
  Sync.now();
  registerApp('../');
})();
}
