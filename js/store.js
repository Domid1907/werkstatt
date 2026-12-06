// Lokaler Speicher (IndexedDB) für einen Bereich: Einträge, Fotos und Metadaten. Funktioniert komplett offline.
// Jeder Bereich hat seine eigene Datenbank, z. B. makeStore('domis-werkstatt', 'ideas').
function makeStore(dbName, items) {
  let dbp = null;

  function open() {
    if (dbp) return dbp;
    dbp = new Promise((resolve, reject) => {
      const req = indexedDB.open(dbName, 1);
      req.onupgradeneeded = () => {
        const d = req.result;
        if (!d.objectStoreNames.contains(items)) d.createObjectStore(items, { keyPath: 'id' });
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
    all: () => tx(items, 'readonly', s => s.getAll()),
    get: id => tx(items, 'readonly', s => s.get(id)),
    put: item => tx(items, 'readwrite', s => s.put(item)),
    remove: id => tx(items, 'readwrite', s => s.delete(id)),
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
}
