// Domis Werkstatt: Oberfläche. Alle Daten kommen aus dem lokalen Speicher, Sync läuft im Hintergrund.
{
const APP_VERSION = '2.1.3';
const Store = Areas.werkstatt.store, Area = Areas.werkstatt.sync;
// Konto kommt aus der gemeinsamen Cloud-Verbindung, der Abgleich aus diesem Bereich
const Sync = { ...Cloud, now: Area.now, soon: Area.soon, on: Area.on, init: () => Cloud.init(),
  signOut: async () => { await Cloud.signOut(); Area.now(); } };
const $ = id => document.getElementById(id);
const PH = '<svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 8"/></svg>';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let ideas = [], filter = 'Alle', query = '', view = 'list', current = null, editing = null, newPhoto = null, saving = false, loaded = false;
const urls = new Map(); // photoId -> object URL

function toast(t) { const el = $('toast'); el.textContent = t; el.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => el.hidden = true, 3200); }

async function load() {
  ideas = (await Store.all()).filter(i => !i.deleted).sort((a, b) => b.updatedAt - a.updatedAt);
  for (const p of await Store.allPhotos()) if (!urls.has(p.id) && p.blob) urls.set(p.id, URL.createObjectURL(p.blob));
  loaded = true; render();
}
const photo = id => (id && urls.get(id)) || '';

function allTags() {
  const m = new Map();
  ideas.forEach(i => (i.tags || []).forEach(t => m.set(t, (m.get(t) || 0) + 1)));
  return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0], 'de'));
}
function show(v) {
  view = v;
  ['list', 'cats', 'detail', 'edit', 'sync'].forEach(k => $('v' + k[0].toUpperCase() + k.slice(1)).hidden = k !== v);
  $('nav').hidden = v === 'edit';
  $('nIdeas').setAttribute('aria-current', v === 'list' || v === 'detail' ? 'page' : 'false');
  $('nCats').setAttribute('aria-current', v === 'cats' ? 'page' : 'false');
  window.scrollTo(0, 0);
}

function renderList() {
  const tags = allTags();
  if (filter !== 'Alle' && !tags.some(t => t[0] === filter)) filter = 'Alle';
  $('chips').innerHTML = ['Alle', ...tags.map(t => t[0])].map(t =>
    `<button class="chip" aria-pressed="${t === filter}" data-t="${esc(t)}">${esc(t)}</button>`).join('');
  const q = query.trim().toLowerCase();
  const list = ideas.filter(i => (filter === 'Alle' || (i.tags || []).includes(filter)) &&
    (!q || [i.title, (i.tags || []).join(' '), i.tools, i.materials, i.steps].join(' ').toLowerCase().includes(q)));
  $('grid').innerHTML = list.map(i => `<button class="card" data-id="${esc(i.id)}">
    <div class="ph">${photo(i.photoId) ? `<img src="${esc(photo(i.photoId))}" alt="" loading="lazy">` : PH}</div>
    <div class="meta"><p class="tag">${esc((i.tags || [])[0] || ' ')}</p><h2>${esc(i.title || 'Ohne Titel')}</h2></div></button>`).join('');
  $('count').textContent = loaded ? (ideas.length === 1 ? '1 Idee gesammelt' : ideas.length + ' Ideen gesammelt') : 'Lädt …';
  const empty = loaded && !list.length;
  $('empty').hidden = !empty;
  if (empty) {
    $('emptyT').textContent = ideas.length ? 'Nichts gefunden' : 'Noch keine Ideen';
    $('emptyP').textContent = ideas.length ? 'Probier einen anderen Suchbegriff oder eine andere Kategorie.' : 'Leg deine erste Idee über das Plus unten an.';
  }
}
function renderCats() {
  const tags = allTags();
  $('catlist').innerHTML = tags.map(([t, n]) => `<li><button data-t="${esc(t)}">${esc(t)}<span class="n">${n}</span></button></li>`).join('');
  $('catEmpty').hidden = tags.length > 0;
}
const safeLink = u => { u = String(u || '').trim(); return /^https:\/\//i.test(u) ? u : ''; };
function renderDetail() {
  const i = ideas.find(x => x.id === current);
  if (!i) { show('list'); renderList(); return; }
  $('dHero').innerHTML = (photo(i.photoId) ? `<img src="${esc(photo(i.photoId))}" alt="${esc(i.title)}">` : PH) +
    `<button class="round" id="dBack" style="left:16px;top:calc(16px + env(safe-area-inset-top))" aria-label="Zurück zur Übersicht"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button>
     <button class="round" id="dEdit2" style="right:16px;top:calc(16px + env(safe-area-inset-top))" aria-label="Bearbeiten"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4z"/></svg></button>`;
  $('dTags').innerHTML = (i.tags || []).map(t => `<button class="tagb" data-t="${esc(t)}">${esc(t)}</button>`).join('');
  $('dTitle').textContent = i.title || 'Ohne Titel';
  const l = safeLink(i.link);
  $('dLink').hidden = !l; $('dLinkPlain').hidden = !(i.link && !l);
  if (l) { $('dLink').href = l; let h = l; try { h = new URL(l).hostname.replace(/^www\./, ''); } catch (e) {} $('dLinkT').textContent = 'Gefunden auf ' + h; }
  if (i.link && !l) $('dLinkPlain').textContent = 'Quelle: ' + i.link;
  [['dTools', i.tools], ['dMat', i.materials], ['dSteps', i.steps]].forEach(([id, v]) => {
    const t = (v || '').trim(); $(id).textContent = t || 'Noch nichts eingetragen'; $(id).className = t ? '' : 'none';
  });
}
function renderSync() {
  const u = Sync.user(), cfg = Sync.config();
  $('sHead').textContent = u ? 'Cloud-Sync aktiv' : 'Nur auf diesem Gerät';
  $('sText').textContent = u ? 'Angemeldet als ' + (u.email || 'unbekannt') + '. Änderungen werden automatisch abgeglichen, sobald du online bist.'
    : 'Deine Ideen liegen auf diesem Gerät und funktionieren auch offline. Melde dich an, um sie mit anderen Geräten abzugleichen.';
  $('sActs').hidden = !u; $('loginForm').hidden = !!u || !Sync.ready();
  $('cUrl').value = cfg.url; $('cKey').value = cfg.key; $('cfgBox').open = !Sync.ready();
  $('ver').textContent = 'Version ' + APP_VERSION;
}
function render() {
  if (view === 'list') renderList(); else if (view === 'cats') renderCats();
  else if (view === 'detail') renderDetail(); else if (view === 'sync') renderSync();
}

// Bearbeiten
function setPreview(src) { $('ePrev').innerHTML = src ? `<img src="${esc(src)}" alt="Vorschau">` : PH; }
function renderSugg() {
  const have = $('fTags').value.split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
  $('sugg').innerHTML = allTags().map(t => t[0]).filter(t => !have.includes(t.toLowerCase()))
    .map(t => `<button type="button" data-t="${esc(t)}">+ ${esc(t)}</button>`).join('');
}
function openEdit(id) {
  const i = id ? ideas.find(x => x.id === id) : null;
  editing = i ? i.id : null; newPhoto = null;
  $('eHead').textContent = i ? 'Idee bearbeiten' : 'Idee anlegen';
  $('eSub').textContent = i ? (i.title || 'Ohne Titel') : 'Neue Idee';
  $('fTitle').value = i?.title || ''; $('fTags').value = (i?.tags || []).join(', ');
  $('fTools').value = i?.tools || ''; $('fMat').value = i?.materials || ''; $('fSteps').value = i?.steps || ''; $('fLink').value = i?.link || '';
  setPreview(photo(i?.photoId)); $('eDel').hidden = !i; renderSugg(); show('edit');
}
async function shrink(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, no) => { const im = new Image(); im.onload = () => ok(im); im.onerror = no; im.src = url; });
    const s = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s);
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
    return await new Promise(ok => c.toBlob(b => ok(b || file), 'image/jpeg', 0.85));
  } catch (e) { return file; } finally { URL.revokeObjectURL(url); }
}
async function onFile(e) {
  const f = e.target.files && e.target.files[0]; e.target.value = '';
  if (!f) return;
  newPhoto = await shrink(f); setPreview(URL.createObjectURL(newPhoto));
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
  const title = $('fTitle').value.trim();
  if (!title) { $('fTitle').focus(); toast('Bitte gib einen Titel ein.'); return; }
  saving = true; $('eSave').disabled = true;
  try {
    const old = editing ? await Store.get(editing) : null;
    let photoId = old?.photoId || '';
    if (newPhoto) {
      const pid = Store.uuid();
      await Store.putPhoto({ id: pid, blob: newPhoto, uploaded: false });
      urls.set(pid, URL.createObjectURL(newPhoto));
      if (photoId) await trashPhoto(photoId);
      photoId = pid;
    }
    const now = Date.now();
    const idea = { id: old?.id || Store.uuid(), title, tags: [...new Set($('fTags').value.split(',').map(s => s.trim()).filter(Boolean))].slice(0, 12),
      tools: $('fTools').value, materials: $('fMat').value, steps: $('fSteps').value, link: normLink($('fLink').value),
      photoId, createdAt: old?.createdAt || now, updatedAt: now, deleted: false, dirty: true };
    await Store.put(idea);
    current = idea.id; await load(); show('detail'); renderDetail(); toast('Gespeichert');
    Sync.soon();
  } catch (e) { toast('Speichern fehlgeschlagen: ' + (e?.message || e)); }
  finally { saving = false; $('eSave').disabled = false; }
}
async function del() {
  $('dlg').hidden = true;
  const i = await Store.get(editing); if (!i) return;
  await Store.put({ ...i, deleted: true, dirty: true, updatedAt: Date.now() });
  if (i.photoId) { await Store.removePhoto(i.photoId); urls.delete(i.photoId); }
  await load(); show('list'); renderList(); toast('Idee gelöscht'); Sync.soon();
}

// Sicherung
const toDataUrl = b => new Promise(ok => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(b); });
async function exportAll() {
  const out = { app: 'domis-werkstatt', version: 1, exportedAt: new Date().toISOString(), ideas: [] };
  for (const i of ideas) {
    const p = i.photoId ? await Store.getPhoto(i.photoId) : null;
    out.ideas.push({ ...i, dirty: undefined, photo: p?.blob ? await toDataUrl(p.blob) : null });
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(out)], { type: 'application/json' }));
  const d = new Date(); a.download = `werkstatt-sicherung-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.json`;
  document.body.appendChild(a); a.click(); a.remove();
}
async function importAll(e) {
  const f = e.target.files && e.target.files[0]; e.target.value = '';
  if (!f) return;
  try {
    const data = JSON.parse(await f.text());
    if (!Array.isArray(data.ideas)) throw new Error('Keine gültige Sicherung.');
    let n = 0;
    for (const x of data.ideas) {
      if (!x || typeof x.id !== 'string' || typeof x.title !== 'string') continue;
      const local = await Store.get(x.id);
      if (local && local.updatedAt >= (x.updatedAt || 0)) continue;
      let photoId = typeof x.photoId === 'string' ? x.photoId : '';
      if (photoId && typeof x.photo === 'string' && x.photo.startsWith('data:image/')) {
        const blob = await (await fetch(x.photo)).blob();
        await Store.putPhoto({ id: photoId, blob, uploaded: false });
      }
      await Store.put({ id: x.id, title: x.title, tags: Array.isArray(x.tags) ? x.tags.map(String) : [], tools: String(x.tools || ''),
        materials: String(x.materials || ''), steps: String(x.steps || ''), link: String(x.link || ''), photoId,
        createdAt: Number(x.createdAt) || Date.now(), updatedAt: Number(x.updatedAt) || Date.now(), deleted: false, dirty: true });
      n++;
    }
    await load(); toast(n === 1 ? '1 Idee eingelesen' : n + ' Ideen eingelesen'); Sync.soon();
  } catch (err) { toast('Einlesen fehlgeschlagen: ' + (err?.message || err)); }
}

// Ereignisse
$('q').addEventListener('input', e => { query = e.target.value; renderList(); });
$('chips').addEventListener('click', e => { const b = e.target.closest('.chip'); if (b) { filter = b.dataset.t; renderList(); } });
$('grid').addEventListener('click', e => { const b = e.target.closest('.card'); if (b) { current = b.dataset.id; show('detail'); renderDetail(); } });
$('catlist').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { filter = b.dataset.t; query = ''; $('q').value = ''; show('list'); renderList(); } });
$('vDetail').addEventListener('click', e => {
  if (e.target.closest('#dBack')) { show('list'); renderList(); }
  else if (e.target.closest('#dEdit2')) openEdit(current);
  else { const t = e.target.closest('.tagb'); if (t) { filter = t.dataset.t; show('list'); renderList(); } }
});
$('dEdit').addEventListener('click', () => openEdit(current));
$('nIdeas').addEventListener('click', () => { show('list'); renderList(); });
$('nCats').addEventListener('click', () => { show('cats'); renderCats(); });
$('nAdd').addEventListener('click', () => openEdit(null));
$('syncBtn').addEventListener('click', () => { show('sync'); renderSync(); });
$('fCam').addEventListener('change', onFile); $('fGal').addEventListener('change', onFile);
$('fTags').addEventListener('input', renderSugg);
$('sugg').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return;
  const cur = $('fTags').value.split(',').map(s => s.trim()).filter(Boolean); cur.push(b.dataset.t); $('fTags').value = cur.join(', '); renderSugg(); });
$('form').addEventListener('submit', save);
$('eCancel').addEventListener('click', () => { if (editing) { current = editing; show('detail'); renderDetail(); } else { show('list'); renderList(); } });
$('eDel').addEventListener('click', () => { $('dlg').hidden = false; $('dlgNo').focus(); });
$('dlgNo').addEventListener('click', () => $('dlg').hidden = true);
$('dlgYes').addEventListener('click', del);
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('dlg').hidden) $('dlg').hidden = true; });

$('loginForm').addEventListener('submit', async e => {
  e.preventDefault();
  try { await Sync.signIn($('lMail').value.trim(), $('lPass').value); $('lPass').value = ''; toast('Angemeldet'); renderSync(); await Sync.now(); }
  catch (err) { toast(err.message || 'Anmeldung fehlgeschlagen'); }
});
$('lUp').addEventListener('click', async () => {
  const m = $('lMail').value.trim(), p = $('lPass').value;
  if (!m || p.length < 8) { toast('E-Mail und Passwort (mind. 8 Zeichen) eingeben.'); return; }
  try {
    const r = await Sync.signUp(m, p);
    if (r === 'in') { toast('Konto erstellt und angemeldet'); renderSync(); Sync.now(); }
    else toast('Fast fertig: Bestätige die E-Mail, dann hier anmelden.');
  } catch (err) { toast(err.message || 'Registrierung fehlgeschlagen'); }
});
$('sNow').addEventListener('click', () => Sync.now());
$('sOut').addEventListener('click', async () => { await Sync.signOut(); renderSync(); toast('Abgemeldet. Deine Ideen bleiben auf diesem Gerät.'); });
$('cSave').addEventListener('click', async () => {
  const u = $('cUrl').value.trim(), k = $('cKey').value.trim();
  if (!/^https:\/\/.+/.test(u) || !k) { toast('Bitte URL und Key eintragen.'); return; }
  await Sync.saveConfig(u, k); renderSync(); toast('Verbindung gespeichert');
});
$('bExp').addEventListener('click', exportAll);
$('bImp').addEventListener('change', importAll);

Sync.on(s => { $('syncBtn').dataset.s = s.state; $('syncT').textContent = s.text; if (view === 'sync') renderSync(); }, load);
window.addEventListener('online', () => Sync.now());
window.addEventListener('offline', () => Sync.now());
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') Sync.now(); });
setInterval(() => { if (document.visibilityState === 'visible') Sync.now(); }, 120000);

(async () => {
  try { await load(); } catch (e) { toast('Lokaler Speicher nicht verfügbar.'); }
  await Sync.init(); Sync.now();
  registerApp('../');
})();
}
