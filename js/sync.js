// Online-Synchronisation mit Supabase. Lokal gilt immer zuerst, die Cloud wird abgeglichen, sobald Netz da ist.
// Konflikte: die zuletzt geänderte Version einer Idee gewinnt.
const Sync = (() => {
  const CFG_KEY = 'werkstatt-cfg';
  let client = null, user = null, running = null, again = false;
  let onStatus = () => {}, onChange = () => {};

  function config() {
    let c = {};
    try { c = JSON.parse(localStorage.getItem(CFG_KEY) || '{}'); } catch (e) {}
    const d = window.WERKSTATT_CONFIG || {};
    return { url: (c.url || d.supabaseUrl || '').trim(), key: (c.key || d.supabaseKey || '').trim() };
  }
  function saveConfig(url, key) {
    localStorage.setItem(CFG_KEY, JSON.stringify({ url: url.trim(), key: key.trim() }));
    client = null; user = null; return init();
  }

  const status = (state, text) => onStatus({ state, text });
  const toRow = (i, uid) => ({
    id: i.id, user_id: uid, title: i.title || '', tags: i.tags || [], tools: i.tools || '',
    materials: i.materials || '', steps: i.steps || '', link: i.link || '', photo_id: i.photoId || null,
    created_at: i.createdAt, updated_at: i.updatedAt, deleted: !!i.deleted
  });
  const fromRow = r => ({
    id: r.id, title: r.title || '', tags: r.tags || [], tools: r.tools || '', materials: r.materials || '',
    steps: r.steps || '', link: r.link || '', photoId: r.photo_id || '', createdAt: Number(r.created_at) || Date.now(),
    updatedAt: Number(r.updated_at) || 0, deleted: !!r.deleted, dirty: false
  });
  const photoPath = id => user.id + '/' + id + '.jpg';

  async function init() {
    const c = config();
    if (!c.url || !c.key || !window.supabase) { status('off', 'Nur lokal'); return null; }
    try {
      client = window.supabase.createClient(c.url, c.key, {
        auth: { persistSession: true, autoRefreshToken: true, storageKey: 'werkstatt-auth' }
      });
      const { data } = await client.auth.getSession();
      user = data.session ? data.session.user : null;
      client.auth.onAuthStateChange((_e, s) => { user = s ? s.user : null; });
    } catch (e) { client = null; status('err', 'Sync-Fehler'); return null; }
    if (!user) status('off', 'Nicht angemeldet');
    return client;
  }

  async function signIn(email, password) {
    if (!client) throw new Error('Supabase-Verbindung fehlt. Trag sie unten ein.');
    const { data, error } = await client.auth.signInWithPassword({ email, password });
    if (error) throw new Error(error.message === 'Invalid login credentials' ? 'E-Mail oder Passwort falsch.' : error.message);
    user = data.user; await Store.setMeta('lastPull', null); return user;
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
    user = null; await Store.setMeta('lastPull', null); status('off', 'Nicht angemeldet');
  }

  async function pull() {
    let since = (await Store.getMeta('lastPull')) || '1970-01-01T00:00:00Z';
    let changed = false;
    for (let page = 0; page < 50; page++) {
      const { data, error } = await client.from('ideas').select('*')
        .gt('server_updated', since).order('server_updated', { ascending: true }).limit(500);
      if (error) throw error;
      for (const r of data) {
        const local = await Store.getIdea(r.id);
        if (local && local.dirty && local.updatedAt >= Number(r.updated_at)) continue;
        if (r.deleted) {
          if (local) { await Store.removeIdea(r.id); changed = true; }
          if (r.photo_id) await Store.removePhoto(r.photo_id);
        } else {
          if (local && local.photoId && local.photoId !== r.photo_id) await Store.removePhoto(local.photoId);
          await Store.putIdea(fromRow(r)); changed = true;
        }
        since = r.server_updated;
      }
      await Store.setMeta('lastPull', since);
      if (data.length < 500) break;
    }
    return changed;
  }

  async function push() {
    const ideas = (await Store.allIdeas()).filter(i => i.dirty);
    for (const i of ideas) {
      if (i.photoId && !i.deleted) {
        const p = await Store.getPhoto(i.photoId);
        if (p && !p.uploaded) {
          const { error } = await client.storage.from('photos')
            .upload(photoPath(i.photoId), p.blob, { upsert: true, contentType: 'image/jpeg' });
          if (error) throw error;
          await Store.putPhoto({ ...p, uploaded: true });
        }
      }
      const { error } = await client.from('ideas').upsert(toRow(i, user.id));
      if (error) throw error;
      if (i.deleted) {
        if (i.photoId) await client.storage.from('photos').remove([photoPath(i.photoId)]).catch(() => {});
        await Store.removeIdea(i.id);
      } else {
        const now = await Store.getIdea(i.id);
        if (now && now.updatedAt === i.updatedAt) await Store.putIdea({ ...now, dirty: false });
      }
    }
    const trash = (await Store.getMeta('photoTrash')) || [];
    if (trash.length) {
      await client.storage.from('photos').remove(trash.map(photoPath)).catch(() => {});
      await Store.setMeta('photoTrash', []);
    }
  }

  async function fetchPhotos() {
    let changed = false;
    for (const i of await Store.allIdeas()) {
      if (!i.photoId || i.deleted || await Store.getPhoto(i.photoId)) continue;
      const { data, error } = await client.storage.from('photos').download(photoPath(i.photoId));
      if (!error && data) { await Store.putPhoto({ id: i.photoId, blob: data, uploaded: true }); changed = true; }
    }
    return changed;
  }

  async function run() {
    if (!client) { status('off', 'Nur lokal'); return; }
    if (!user) { status('off', 'Nicht angemeldet'); return; }
    if (!navigator.onLine) { status('off', 'Offline'); return; }
    status('busy', 'Synchronisiert …');
    try {
      const a = await pull();
      await push();
      const b = await fetchPhotos();
      await Store.setMeta('lastSync', Date.now());
      const t = new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
      status('ok', 'Synchron ' + t);
      if (a || b) onChange();
    } catch (e) {
      console.warn('Sync', e);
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

  return {
    init, signIn, signUp, signOut, now, soon, config, saveConfig,
    user: () => user, ready: () => !!client,
    on: (s, c) => { onStatus = s; onChange = c; }
  };
})();
