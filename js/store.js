// Lokaler Speicher (IndexedDB): Ideen, Fotos und Metadaten. Funktioniert komplett offline.
const Store = (() => {
  const DB_NAME = 'domis-werkstatt', VERSION = 1;
  let dbp = null;

  function open() {
    if (dbp) return dbp;
    dbp = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, VERSION);
      req.onupgradeneeded = () => {
        const d = req.result;
        if (!d.objectStoreNames.contains('ideas')) d.createObjectStore('ideas', { keyPath: 'id' });
        if (!d.objectStoreNames.contains('photos')) d.createObjectStore('photos', { keyPath: 'id' });
        if (!d.objectStoreNames.contains('meta')) d.createObjectStore('meta');
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return dbp;
  }

  async function tx(store, mode, fn) {
    const d = await open();
    return new Promise((resolve, reject) => {
      const t = d.transaction(store, mode);
      const s = t.objectStore(store);
      let out;
      const r = fn(s);
      if (r && 'onsuccess' in r) r.onsuccess = () => { out = r.result; };
      t.oncomplete = () => resolve(out);
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error);
    });
  }

  return {
    allIdeas: () => tx('ideas', 'readonly', s => s.getAll()),
    getIdea: id => tx('ideas', 'readonly', s => s.get(id)),
    putIdea: idea => tx('ideas', 'readwrite', s => s.put(idea)),
    removeIdea: id => tx('ideas', 'readwrite', s => s.delete(id)),
    getPhoto: id => tx('photos', 'readonly', s => s.get(id)),
    putPhoto: rec => tx('photos', 'readwrite', s => s.put(rec)),
    removePhoto: id => tx('photos', 'readwrite', s => s.delete(id)),
    allPhotos: () => tx('photos', 'readonly', s => s.getAll()),
    getMeta: k => tx('meta', 'readonly', s => s.get(k)),
    setMeta: (k, v) => tx('meta', 'readwrite', s => s.put(v, k)),
    uuid: () => (crypto.randomUUID ? crypto.randomUUID() :
      'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
        const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16);
      }))
  };
})();
