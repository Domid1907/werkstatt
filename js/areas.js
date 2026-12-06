// Die Bereiche der App. Neuer Bereich: hier eintragen, Tabelle in supabase/setup.sql ergänzen,
// Ordner mit index.html/app.css/app.js anlegen, Kachel in index.html und Dateien in sw.js ergänzen.
const Areas = (() => {
  const werkStore = makeStore('domis-werkstatt', 'ideas');
  const rezStore = makeStore('domis-rezepte', 'recipes');
  const sportStore = makeStore('domis-sport', 'items');
  const reiseStore = makeStore('domis-reisen', 'items');
  return {
    werkstatt: {
      store: werkStore,
      sync: makeSync({
        store: werkStore, table: 'ideas',
        toRow: (i, uid) => ({
          id: i.id, user_id: uid, title: i.title || '', tags: i.tags || [], tools: i.tools || '',
          materials: i.materials || '', steps: i.steps || '', link: i.link || '', photo_id: i.photoId || null,
          created_at: i.createdAt, updated_at: i.updatedAt, deleted: !!i.deleted
        }),
        fromRow: r => ({
          id: r.id, title: r.title || '', tags: r.tags || [], tools: r.tools || '', materials: r.materials || '',
          steps: r.steps || '', link: r.link || '', photoId: r.photo_id || '', createdAt: Number(r.created_at) || Date.now(),
          updatedAt: Number(r.updated_at) || 0, deleted: !!r.deleted, dirty: false
        })
      })
    },
    rezepte: {
      store: rezStore,
      sync: makeSync({
        store: rezStore, table: 'recipes',
        toRow: (r, uid) => ({
          id: r.id, user_id: uid, title: r.title || '', ingredients: r.ingredients || '', steps: r.steps || '',
          link: r.link || '', photo_id: r.photoId || null, created_at: r.createdAt, updated_at: r.updatedAt, deleted: !!r.deleted
        }),
        fromRow: x => ({
          id: x.id, title: x.title || '', ingredients: x.ingredients || '', steps: x.steps || '', link: x.link || '',
          photoId: x.photo_id || '', createdAt: Number(x.created_at) || Date.now(), updatedAt: Number(x.updated_at) || 0,
          deleted: !!x.deleted, dirty: false
        })
      })
    },
    sport: {
      store: sportStore,
      sync: makeSync({
        store: sportStore, table: 'sport',
        toRow: (i, uid) => ({
          id: i.id, user_id: uid, kind: i.kind || '', data: i.data || {}, created_at: i.createdAt || 0,
          updated_at: i.updatedAt || 0, deleted: !!i.deleted
        }),
        fromRow: x => ({
          id: x.id, kind: x.kind || '', data: x.data || {}, createdAt: Number(x.created_at) || 0,
          updatedAt: Number(x.updated_at) || 0, deleted: !!x.deleted, dirty: false
        })
      })
    },
    reisen: {
      store: reiseStore,
      sync: makeSync({
        store: reiseStore, table: 'travel',
        toRow: (i, uid) => ({
          id: i.id, user_id: uid, kind: i.kind || '', data: i.data || {}, photo_ids: i.photoIds || [],
          created_at: i.createdAt || 0, updated_at: i.updatedAt || 0, deleted: !!i.deleted
        }),
        fromRow: x => ({
          id: x.id, kind: x.kind || '', data: x.data || {}, photoIds: x.photo_ids || [], createdAt: Number(x.created_at) || 0,
          updatedAt: Number(x.updated_at) || 0, deleted: !!x.deleted, dirty: false
        })
      })
    }
  };
})();
