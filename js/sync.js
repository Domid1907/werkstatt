// Online-Synchronisation mit Supabase. Lokal gilt immer zuerst, die Cloud wird abgeglichen, sobald Netz da ist.
// Konflikte: die zuletzt geänderte Version eines Eintrags gewinnt.
// Cloud: eine Verbindung und ein Login für alle Bereiche (gleiche Adresse = gemeinsame Anmeldung).
const Cloud = (() => {
  const CFG_KEY = 'werkstatt-cfg';      // Namen bleiben, damit bestehende Anmeldungen erhalten bleiben
  const AUTH_KEY = 'werkstatt-auth';
  let client = null, user = null, initP = null;

  function config() {
    let c = {};
    try { c = JSON.parse(localStorage.getItem(CFG_KEY) || '{}'); } catch (e) {}
    const d = window.WERKSTATT_CONFIG || {};
    return { url: (c.url || d.supabaseUrl || '').trim(), key: (c.key || d.supabaseKey || '').trim() };
  }
  function saveConfig(url, key) {
    localStorage.setItem(CFG_KEY, JSON.stringify({ url: url.trim(), key: key.trim() }));
    client = null; user = null; initP = null; return init();
  }
  function init() {
    if (initP) return initP;
    initP = (async () => {
      const c = config();
      if (!c.url || !c.key || !window.supabase) return null;
      try {
        client = window.supabase.createClient(c.url, c.key, {
          auth: { persistSession: true, autoRefreshToken: true, storageKey: AUTH_KEY }
        });
        const { data } = await client.auth.getSession();
        user = data.session ? data.session.user : null;
        client.auth.onAuthStateChange((_e, s) => { user = s ? s.user : null; });
      } catch (e) { client = null; }
      return client;
    })();
    return initP;
  }
  async function signIn(email, password) {
    if (!client) throw new Error('Supabase-Verbindung fehlt. Trag sie unten ein.');
    const { data, error } = await client.auth.signInWithPassword({ email, password });
    if (error) throw new Error(error.message === 'Invalid login credentials' ? 'E-Mail oder Passwort falsch.' : error.message);
    user = data.user; return user;
  }
  async function signUp(email, password) {
    if (!client) throw new Error('Supabase-Verbindung fehlt. Trag sie unten ein.');
    const { data, error } = await client.auth.signUp({ email, password });
    if (error) throw new Error(error.message);
    if (data.session) { user = data.user; return 'in'; }
    return 'confirm';
  }
  async function signOut() {
    if (client) await client.auth.signOut().catch(() => {});
    user = null;
  }
  return { init, signIn, signUp, signOut, config, saveConfig, client: () => client, user: () => user, ready: () => !!client };
})();

// Abgleich eines Bereichs: Tabelle in Supabase <-> lokaler Store. Fotos liegen im gemeinsamen Bucket "photos".
// Ein Eintrag hat entweder ein Foto (photoId) oder mehrere (photoIds).
const photoIdsOf = i => (i ? (Array.isArray(i.photoIds) ? i.photoIds.filter(Boolean) : (i.photoId ? [i.photoId] : [])) : []);
function makeSync({ store, table, toRow, fromRow }) {
  let running = null, again = false;
  let onStatus = () => {}, onChange = () => {};
  const status = (state, text) => onStatus({ state, text });
  const photoPath = id => Cloud.user().id + '/' + id + '.jpg';

  async function pull(client, uid) {
    // Nach einem Kontowechsel alles neu holen
    if ((await store.getMeta('syncUser')) !== uid) { await store.setMeta('lastPull', null); await store.setMeta('syncUser', uid); }
    let since = (await store.getMeta('lastPull')) || '1970-01-01T00:00:00Z';
    let changed = false;
    for (let page = 0; page < 50; page++) {
      const { data, error } = await client.from(table).select('*')
        .gt('server_updated', since).order('server_updated', { ascending: true }).limit(500);
      if (error) throw error;
      for (const r of data) {
        const local = await store.get(r.id);
        if (local && local.dirty && local.updatedAt >= Number(r.updated_at)) { since = r.server_updated; continue; }
        const remote = fromRow(r), keep = photoIdsOf(remote);
        if (r.deleted) {
          if (local) { await store.remove(r.id); changed = true; }
          for (const pid of new Set([...keep, ...photoIdsOf(local)])) await store.removePhoto(pid);
        } else {
          for (const pid of photoIdsOf(local)) if (!keep.includes(pid)) await store.removePhoto(pid);
          await store.put(remote); changed = true;
        }
        since = r.server_updated;
      }
      await store.setMeta('lastPull', since);
      if (data.length < 500) break;
    }
    return changed;
  }

  async function push(client, uid) {
    const items = (await store.all()).filter(i => i.dirty);
    for (const i of items) {
      if (!i.deleted) for (const pid of photoIdsOf(i)) {
        const p = await store.getPhoto(pid);
        if (p && !p.uploaded) {
          const { error } = await client.storage.from('photos')
            .upload(photoPath(pid), p.blob, { upsert: true, contentType: 'image/jpeg' });
          if (error) throw error;
          await store.putPhoto({ ...p, uploaded: true });
        }
      }
      const { error } = await client.from(table).upsert(toRow(i, uid));
      if (error) throw error;
      if (i.deleted) {
        const pids = photoIdsOf(i);
        if (pids.length) await client.storage.from('photos').remove(pids.map(photoPath)).catch(() => {});
        await store.remove(i.id);
      } else {
        const now = await store.get(i.id);
        if (now && now.updatedAt === i.updatedAt) await store.put({ ...now, dirty: false });
      }
    }
    const trash = (await store.getMeta('photoTrash')) || [];
    if (trash.length) {
      await client.storage.from('photos').remove(trash.map(photoPath)).catch(() => {});
      await store.setMeta('photoTrash', []);
    }
  }

  async function fetchPhotos(client) {
    let changed = false;
    for (const i of await store.all()) {
      if (i.deleted) continue;
      for (const pid of photoIdsOf(i)) {
        if (await store.getPhoto(pid)) continue;
        const { data, error } = await client.storage.from('photos').download(photoPath(pid));
        if (!error && data) { await store.putPhoto({ id: pid, blob: data, uploaded: true }); changed = true; }
      }
    }
    return changed;
  }

  async function run() {
    const client = await Cloud.init();
    if (!client) { status('off', 'Nur lokal'); return; }
    const u = Cloud.user();
    if (!u) { status('off', 'Nicht angemeldet'); return; }
    if (!navigator.onLine) { status('off', 'Offline'); return; }
    status('busy', 'Synchronisiert …');
    try {
      const a = await pull(client, u.id);
      await push(client, u.id);
      const b = await fetchPhotos(client);
      await store.setMeta('lastSync', Date.now());
      const t = new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
      status('ok', 'Synchron ' + t);
      if (a || b) onChange();
    } catch (e) {
      console.warn('Sync ' + table, e);
      status('err', navigator.onLine ? 'Sync-Fehler' : 'Offline');
    }
  }

  // Nie zwei Läufe gleichzeitig; eine Anfrage während eines Laufs startet danach einen weiteren.
  function now() {
    if (running) { again = true; return running; }
    running = run().finally(() => { running = null; if (again) { again = false; now(); } });
    return running;
  }
  let timer = null;
  const soon = () => { clearTimeout(timer); timer = setTimeout(now, 1500); };

  return { now, soon, on: (s, c) => { onStatus = s; onChange = c || (() => {}); } };
}

// Registriert den Service Worker der ganzen App (liegt im Hauptordner) und hält Daten dauerhaft.
function registerApp(base) {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register(base + 'sw.js', { scope: base }).catch(() => {});
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
}
