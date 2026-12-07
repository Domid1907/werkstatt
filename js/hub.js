// Lifestyle: Startscreen. Zeigt die Bereiche, verwaltet Konto und Sync für alle Bereiche gemeinsam.
{
const APP_VERSION = '2.2.3';
const $ = id => document.getElementById(id);
const list = Object.values(Areas);
const states = new Map();

function toast(t) { const el = $('toast'); el.textContent = t; el.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => el.hidden = true, 3200); }

$('today').textContent = new Date().toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });

async function counts() {
  const n = async a => (await a.store.all()).filter(x => !x.deleted).length;
  try {
    const w = await n(Areas.werkstatt), r = await n(Areas.rezepte);
    $('nWerk').textContent = w === 1 ? '1 Idee' : w + ' Ideen';
    $('nRez').textContent = r === 1 ? '1 Rezept' : r + ' Rezepte';
    const t = (await Areas.reisen.store.all()).filter(x => !x.deleted);
    const sp = t.filter(x => x.kind === 'spot').length, la = new Set(t.filter(x => x.kind === 'country').map(x => x.data && x.data.cc)).size;
    if (sp || la) $('nReise').textContent = (sp === 1 ? '1 Spot' : sp + ' Spots') + (la ? ' · ' + la + ' bereist' : '');
  } catch (e) {}
}

// Gesamtstatus: Fehler vor Arbeit vor OK
function showStatus() {
  const all = [...states.values()];
  const pick = all.find(s => s.state === 'err') || all.find(s => s.state === 'busy') || all.find(s => s.state === 'ok') || all[0] || { state: 'off', text: 'Nur lokal' };
  $('syncBtn').dataset.s = pick.state; $('syncT').textContent = pick.text;
}
list.forEach((a, i) => a.sync.on(s => { states.set(i, s); showStatus(); renderKonto(); }, counts));
const syncAll = () => Promise.all(list.map(a => a.sync.now()));

function renderKonto() {
  const u = Cloud.user(), cfg = Cloud.config();
  $('sHead').textContent = u ? 'Cloud-Sync aktiv' : 'Nur auf diesem Gerät';
  $('sText').textContent = u ? 'Angemeldet als ' + (u.email || 'unbekannt') + '. Änderungen werden automatisch abgeglichen, sobald du online bist.'
    : 'Alles liegt auf diesem Gerät und funktioniert auch offline. Melde dich an, um alle Bereiche mit anderen Geräten abzugleichen.';
  $('sActs').hidden = !u; $('loginForm').hidden = !!u || !Cloud.ready();
  if (document.activeElement !== $('cUrl') && document.activeElement !== $('cKey')) { $('cUrl').value = cfg.url; $('cKey').value = cfg.key; }
  $('cfgBox').open = !Cloud.ready();
  $('ver').textContent = 'Version ' + APP_VERSION;
}

function openKonto() { if (location.hash === '#konto') { $('konto').open = true; $('konto').scrollIntoView({ block: 'start' }); } }
window.addEventListener('hashchange', openKonto);
$('syncBtn').addEventListener('click', e => { e.preventDefault(); $('konto').open = true; $('konto').scrollIntoView({ behavior: 'smooth', block: 'start' }); });

$('loginForm').addEventListener('submit', async e => {
  e.preventDefault();
  try { await Cloud.signIn($('lMail').value.trim(), $('lPass').value); $('lPass').value = ''; toast('Angemeldet'); renderKonto(); await syncAll(); }
  catch (err) { toast(err.message || 'Anmeldung fehlgeschlagen'); }
});
$('lUp').addEventListener('click', async () => {
  const m = $('lMail').value.trim(), p = $('lPass').value;
  if (!m || p.length < 8) { toast('E-Mail und Passwort (mind. 8 Zeichen) eingeben.'); return; }
  try {
    const r = await Cloud.signUp(m, p);
    if (r === 'in') { toast('Konto erstellt und angemeldet'); renderKonto(); syncAll(); }
    else toast('Fast fertig: Bestätige die E-Mail, dann hier anmelden.');
  } catch (err) { toast(err.message || 'Registrierung fehlgeschlagen'); }
});
$('sNow').addEventListener('click', syncAll);
$('sOut').addEventListener('click', async () => { await Cloud.signOut(); await syncAll(); renderKonto(); toast('Abgemeldet. Deine Daten bleiben auf diesem Gerät.'); });
$('cSave').addEventListener('click', async () => {
  const u = $('cUrl').value.trim(), k = $('cKey').value.trim();
  if (!/^https:\/\/.+/.test(u) || !k) { toast('Bitte URL und Key eintragen.'); return; }
  await Cloud.saveConfig(u, k); renderKonto(); toast('Verbindung gespeichert'); syncAll();
});

window.addEventListener('online', syncAll);
window.addEventListener('offline', syncAll);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { counts(); syncAll(); } });
window.addEventListener('pageshow', counts); // Zurück aus einem Bereich: Zahlen auffrischen

(async () => {
  counts(); renderKonto(); openKonto();
  await Cloud.init(); renderKonto(); syncAll();
  registerApp('./');
})();
}
