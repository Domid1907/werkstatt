// Domis Atlas: Reisen. Weltkarte mit Spots (Orte, an die ich will) und bereisten Ländern.
// Daten liegen lokal im Speicher und werden im Hintergrund synchronisiert; nur die Karte selbst braucht Internet.
// Karte: MapLibre mit OpenFreeMap (OpenStreetMap), Ortssuche: Photon (OpenStreetMap). Beides ohne API-Key.
{
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const safeLink = u => { u = String(u || '').trim(); return /^https:\/\//i.test(u) ? u : ''; };
const normLink = u => { u = String(u || '').trim(); if (!u) return ''; if (/^http:\/\//i.test(u)) u = 'https://' + u.slice(7); else if (!/^[a-z]+:/i.test(u)) u = 'https://' + u; return u; };
const hostOf = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return u; } };
const ico = (d, s = 18) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;

const STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';
const PHOTON = 'https://photon.komoot.io';
const MAX_PHOTOS = 6;

/* ---------- Inhalte: Kategorien, Monate, Dauer, Tipps ---------- */
const CATS = [
  { k: 'land', l: 'Land', z: 4, d: 'M5 21V4M5 4h11l-2 4 2 4H5' },
  { k: 'region', l: 'Region', z: 6, d: 'M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14' },
  { k: 'stadt', l: 'Stadt', z: 11, d: 'M4 21V9l5-3v15M9 21V4h7v17M16 21v-9h4v9M3 21h18' },
  { k: 'natur', l: 'Natur', z: 11, d: 'M12 3l6 9h-4l4 6H6l4-6H6zM12 18v3' },
  { k: 'berg', l: 'Berg', z: 11, d: 'M3 20l6-10 4 6 2-3 6 7z' },
  { k: 'strand', l: 'Strand & Küste', z: 12, d: 'M8 13a4 4 0 018 0M12 5v2M5.5 8l1.5 1.5M18.5 8L17 9.5M3 17c2 0 2-1.5 4.5-1.5S10 17 12 17s2-1.5 4.5-1.5S19 17 21 17' },
  { k: 'nationalpark', l: 'Nationalpark', z: 8, d: 'M8 3l4 7H9l4 6H3l4-6H4zM8 16v5M17 8l3 5h-2l3 4h-8l3-4h-2zM17 17v4' },
  { k: 'kultur', l: 'Kultur', z: 14, d: 'M3 9l9-5 9 5M5 9v9M9 9v9M15 9v9M19 9v9M3 21h18M4 18h16' },
  { k: 'erlebnis', l: 'Erlebnis', z: 13, d: 'M12 3l2.5 5.5L20 9l-4 4 1 6-5-3-5 3 1-6-4-4 5.5-.5z' },
  { k: 'essen', l: 'Essen & Trinken', z: 15, d: 'M7 3v8M5 3v5a2 2 0 004 0V3M7 11v10M16 3c-2 1-3 4-3 7h3v11' }
];
const CAT = Object.fromEntries(CATS.map(c => [c.k, c]));
const catOf = k => CAT[k] || CAT.erlebnis;
const MON = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];
const DUR = [
  ['', 'Noch offen'], ['h', 'Ein paar Stunden'], ['1d', '1 Tag'], ['2d', '2 bis 3 Tage'], ['4d', '4 bis 7 Tage'],
  ['1w', '1 bis 2 Wochen'], ['2w', '2 bis 3 Wochen'], ['3w', 'Mehr als 3 Wochen']
];
// Monate als Zeiträume, auch über den Jahreswechsel: [11,12,1,2] -> "Nov bis Feb"
function monthsText(ms) {
  const set = new Set(ms || []);
  if (!set.size) return '';
  if (set.size === 12) return 'ganzjährig';
  let start = 1; while (set.has(start)) start++;           // erster freier Monat
  const runs = []; let cur = null;
  for (let k = 0; k < 12; k++) {
    const m = (start - 1 + k) % 12 + 1;
    if (set.has(m)) { if (cur) cur[1] = m; else runs.push(cur = [m, m]); } else cur = null;
  }
  return runs.map(([a, b]) => a === b ? MON[a - 1] : MON[a - 1] + ' bis ' + MON[b - 1]).join(', ');
}
const durLabel = k => (DUR.find(x => x[0] === k) || ['', ''])[1];
const TIPS = [
  { k: 'anreise', l: 'Anreise', ph: 'Flughafen, Zug, Mietwagen, Fähre, Visum …', d: 'M3 12l18-8-6 17-3-7zM12 14l3-3' },
  { k: 'unterkunft', l: 'Unterkunft', ph: 'Wo übernachten? Viertel, Hütte, Camping …', d: 'M3 19V8M3 15h18v4M21 15v-2a3 3 0 00-3-3h-7v5M7 10a2 2 0 110 4 2 2 0 010-4z' },
  { k: 'essen', l: 'Essen', ph: 'Typische Gerichte, gute vegetarische Adressen …', d: 'M7 3v8M5 3v5a2 2 0 004 0V3M7 11v10M16 3c-2 1-3 4-3 7h3v11' },
  { k: 'aktiv', l: 'Aktivitäten', ph: 'Wanderung, Tour, Aussichtspunkt, Strand …', d: 'M13 4a1.5 1.5 0 110 3 1.5 1.5 0 010-3zM9 21l3-7 3 3v4M7 12l4-4 3 2 3 1M11 8l-2 6' },
  { k: 'kosten', l: 'Kosten', ph: 'Eintritt, Permit, Preisniveau, Budget pro Tag …', d: 'M12 4a8 8 0 110 16 8 8 0 010-16zM14.5 9.5c-.5-1-1.5-1.5-2.5-1.5-1.4 0-2.5.9-2.5 2s1 1.6 2.5 2 2.5 1 2.5 2-1 2-2.5 2c-1 0-2-.5-2.5-1.5M12 6.5V8M12 16v1.5' },
  { k: 'insider', l: 'Insider', ph: 'Früh hin wegen Andrang, Geheimtipp, Wetterfalle …', d: 'M9 18h6M10 21h4M12 3a6 6 0 00-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0012 3z' }
];
const PIN_D = 'M12 21s-6-5.5-6-11a6 6 0 0112 0c0 5.5-6 11-6 11zM12 8a2 2 0 110 4 2 2 0 010-4z';

/* ---------- Länder ---------- */
let regionNames = null;
try { regionNames = new Intl.DisplayNames(['de'], { type: 'region' }); } catch (e) {}
let countries = null; // GeoJSON mit {c: ISO-Code, n: Name} und vorberechneten Rahmen
const flag = cc => /^[A-Z]{2}$/.test(cc || '') ? String.fromCodePoint(...[...cc].map(ch => 0x1F1E6 + ch.charCodeAt(0) - 65)) : '';
function countryName(cc) {
  if (!cc) return 'Ohne Land';
  try { const n = regionNames && regionNames.of(cc); if (n && n !== cc) return n; } catch (e) {}
  const f = countries && countries.features.find(x => x.properties.c === cc);
  return f ? f.properties.n : cc;
}
async function loadCountries() {
  if (countries) return countries;
  const g = await (await fetch('countries.geojson')).json();
  for (const f of g.features) {
    let a = 180, b = 90, c = -180, d = -90;
    const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
    for (const p of polys) for (const [x, y] of p[0]) { if (x < a) a = x; if (y < b) b = y; if (x > c) c = x; if (y > d) d = y; }
    f.bbox = [a, b, c, d];
  }
  countries = g; return g;
}
function inRing(x, y, r) {
  let ins = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i], [xj, yj] = r[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) ins = !ins;
  }
  return ins;
}
function countryAt(lon, lat) {
  if (!countries) return null;
  for (const f of countries.features) {
    const [a, b, c, d] = f.bbox;
    if (lon < a || lon > c || lat < b || lat > d) continue;
    const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
    for (const p of polys) if (inRing(lon, lat, p[0]) && !p.slice(1).some(h => inRing(lon, lat, h))) return f.properties.c;
  }
  return null;
}

/* ---------- Daten ---------- */
const Store = Areas.reisen.store, Sync = Areas.reisen.sync;
let spots = [], visitedRows = [], loaded = false;
const urls = new Map(); // photoId -> object URL
const photo = id => (id && urls.get(id)) || '';
const visited = () => new Set(visitedRows.map(r => r.data.cc));

function toast(t) { const el = $('toast'); el.textContent = t; el.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => el.hidden = true, 3200); }

async function load() {
  const all = (await Store.all()).filter(x => !x.deleted);
  spots = all.filter(x => x.kind === 'spot').sort((a, b) => (a.data.name || '').localeCompare(b.data.name || '', 'de', { sensitivity: 'base' }));
  visitedRows = all.filter(x => x.kind === 'country' && x.data && x.data.cc);
  for (const p of await Store.allPhotos()) if (!urls.has(p.id) && p.blob) urls.set(p.id, URL.createObjectURL(p.blob));
  loaded = true;
  drawCatBar();
  paintMap();
  route(true);
}
const newRow = (kind, data, extra) => { const now = Date.now(); return { id: Store.uuid(), kind, data, photoIds: [], createdAt: now, updatedAt: now, deleted: false, dirty: true, ...extra }; };

async function setVisited(cc, on) {
  if (on) { if (!visited().has(cc)) await Store.put(newRow('country', { cc })); }
  else for (const r of visitedRows.filter(r => r.data.cc === cc)) await Store.put({ ...r, deleted: true, dirty: true, updatedAt: Date.now() });
  await load(); Sync.soon();
  toast(on ? countryName(cc) + ' ist jetzt grün markiert' : countryName(cc) + ' nicht mehr markiert');
}

/* ---------- Kategorie-Filter: blendet Spots anderer Kategorien auf Karte und in Listen aus ---------- */
const catFilter = new Set(JSON.parse(localStorage.getItem('reisen-filter') || '[]').filter(k => CAT[k]));
const shown = () => catFilter.size ? spots.filter(s => catFilter.has(s.data.cat)) : spots;
const chips = used => [{ k: '', l: 'Alle' }, ...used].map(c => {
  const n = c.k ? spots.filter(s => s.data.cat === c.k).length : spots.length;
  const on = c.k ? catFilter.has(c.k) : !catFilter.size;
  return `<button type="button" data-a="cat" data-k="${c.k}" aria-pressed="${on}">${c.k ? ico(c.d, 15) : ''}${esc(c.l)} <span class="cn">${n}</span></button>`;
}).join('');
function drawCatBar() {
  for (const k of [...catFilter]) if (!spots.some(s => s.data.cat === k)) catFilter.delete(k); // gelöschte Kategorien vergessen
  const used = CATS.filter(c => spots.some(s => s.data.cat === c.k));
  $('cbar').innerHTML = used.length > 1 ? chips(used) : '';
  $('cbar').hidden = used.length < 2;
  document.body.classList.toggle('hasbar', used.length > 1);
  const n = shown().length, all = spots.length;
  $('nSpots').textContent = catFilter.size ? n + ' von ' + all : (all === 1 ? '1 Spot' : all + ' Spots');
}
function toggleCat(k) {
  if (!k) catFilter.clear(); else if (catFilter.has(k)) catFilter.delete(k); else catFilter.add(k);
  localStorage.setItem('reisen-filter', JSON.stringify([...catFilter]));
  drawCatBar(); paintMap();
  if (curH === 'liste') renderList(); else { const m = curH.match(/^land-([A-Z]{2})$/); if (m) renderLand(m[1]); }
}
$('cbar').addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (b) toggleCat(b.dataset.k); });

/* ---------- Karte ---------- */
let map = null, mapReady = false;
const labelFont = ['Noto Sans Regular'];
const NAME_DE = ['coalesce', ['get', 'name:de'], ['get', 'name_de'], ['get', 'name:latin'], ['get', 'name']];
let cand = null;          // gewählter Ort, der noch kein Spot ist
let here = null;          // Auswahl nach langem Drücken
let selId = null;         // geöffneter Spot

function germanLabels(style) {
  // Ortsnamen bevorzugt auf Deutsch, sonst Landessprache
  for (const l of style.layers || []) {
    if (l.type !== 'symbol' || !l.layout || !l.layout['text-field']) continue;
    const tf = JSON.stringify(l.layout['text-field']);
    if (/name/.test(tf) && !/"ref"|housenumber/.test(tf)) l.layout['text-field'] = ['coalesce', ['get', 'name:de'], ['get', 'name_de'], ['get', 'name:latin'], ['get', 'name']];
  }
  return style;
}
function pinImage(color, scale) {
  const r = 2, w = 30 * r, h = 40 * r, c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); g.scale(r, r);
  g.shadowColor = 'rgba(0,0,0,.28)'; g.shadowBlur = 4; g.shadowOffsetY = 1.5;
  g.beginPath(); g.moveTo(15, 37); g.bezierCurveTo(15, 37, 4, 24, 4, 14.5); g.arc(15, 14.5, 11, Math.PI, 0); g.bezierCurveTo(26, 24, 15, 37, 15, 37); g.closePath();
  g.fillStyle = color; g.fill(); g.shadowColor = 'transparent'; g.lineWidth = 2; g.strokeStyle = '#fff'; g.stroke();
  g.beginPath(); g.arc(15, 14.5, 4.2, 0, Math.PI * 2); g.fillStyle = '#fff'; g.fill();
  return { width: w, height: h, data: g.getImageData(0, 0, w, h).data };
}
function firstSymbolId() { const l = map.getStyle().layers.find(x => x.type === 'symbol'); return l && l.id; }

async function initMap() {
  if (!window.maplibregl) { $('mapOff').hidden = false; return; }
  let style;
  try { style = germanLabels(await (await fetch(STYLE_URL)).json()); }
  catch (e) { $('mapOff').hidden = false; return; }
  const last = JSON.parse(localStorage.getItem('reisen-view') || 'null');
  map = new maplibregl.Map({
    container: 'map', style, center: last ? last.c : [12, 30], zoom: last ? last.z : 1.6, minZoom: 1, maxZoom: 18,
    attributionControl: { compact: true }, dragRotate: false, pitchWithRotate: false, renderWorldCopies: true
  });
  map.touchZoomRotate.disableRotation();
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
  map.addControl(new maplibregl.GeolocateControl({ positionOptions: { enableHighAccuracy: false }, trackUserLocation: false }), 'top-right');
  map.on('moveend', () => { const c = map.getCenter(); localStorage.setItem('reisen-view', JSON.stringify({ c: [c.lng, c.lat], z: map.getZoom() })); });
  map.on('error', e => console.warn('Karte', e && e.error));
  map.on('load', async () => {
    map.addImage('pin', pinImage('#1F6F78'));
    map.addImage('pin-new', pinImage('#D9822B'));
    try { await loadCountries(); } catch (e) {}
    const before = firstSymbolId();
    map.addSource('countries', { type: 'geojson', data: countries || { type: 'FeatureCollection', features: [] } });
    map.addLayer({ id: 'visited-fill', type: 'fill', source: 'countries', filter: ['in', ['get', 'c'], ['literal', []]], paint: { 'fill-color': '#4E9A5B', 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 2, .5, 7, .28] } }, before);
    map.addLayer({ id: 'visited-line', type: 'line', source: 'countries', filter: ['in', ['get', 'c'], ['literal', []]], paint: { 'line-color': '#3D7F49', 'line-width': ['interpolate', ['linear'], ['zoom'], 2, .6, 8, 1.6] } }, before);
    // Gipfel und Schutzgebiete beschriften (zeigt der Grundstil nicht), damit man sie auch per langem Drücken findet
    if (map.getSource('openmaptiles')) {
      map.addLayer({ id: 'ofm-parks', type: 'symbol', source: 'openmaptiles', 'source-layer': 'park', minzoom: 6,
        filter: ['all', ['has', 'name'], ['match', ['geometry-type'], ['Point', 'MultiPoint'], true, false]],
        layout: { 'text-field': NAME_DE, 'text-font': ['Noto Sans Italic'], 'text-size': 12, 'text-max-width': 8 },
        paint: { 'text-color': '#3D7F49', 'text-halo-color': '#fff', 'text-halo-width': 1.2 } });
      map.addLayer({ id: 'ofm-peaks', type: 'symbol', source: 'openmaptiles', 'source-layer': 'mountain_peak', minzoom: 9,
        filter: ['has', 'name'],
        layout: { 'text-field': ['case', ['has', 'ele'], ['concat', NAME_DE, '\n', ['to-string', ['get', 'ele']], ' m'], NAME_DE], 'text-font': ['Noto Sans Italic'], 'text-size': 11.5, 'text-max-width': 8 },
        paint: { 'text-color': '#7A5A3A', 'text-halo-color': '#fff', 'text-halo-width': 1.2 } });
    }
    map.addSource('spots', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
    map.addSource('cand', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
    const pinLayer = (id, src, img, size, extra) => map.addLayer({ id, type: 'symbol', source: src, ...extra, layout: {
      'icon-image': img, 'icon-size': size, 'icon-anchor': 'bottom', 'icon-allow-overlap': true, 'icon-ignore-placement': true,
      'text-field': ['step', ['zoom'], '', 4, ['get', 'name']], 'text-font': labelFont, 'text-size': 12.5, 'text-anchor': 'top', 'text-offset': [0, .3],
      'text-optional': true, 'text-max-width': 9 },
      paint: { 'text-color': '#1F2A30', 'text-halo-color': '#FFFDF9', 'text-halo-width': 1.6 } });
    pinLayer('spots', 'spots', 'pin', .5);
    pinLayer('spot-sel', 'spots', 'pin', .68, { filter: ['==', ['get', 'id'], ''] });
    pinLayer('cand', 'cand', 'pin-new', .62);
    mapReady = true; paintMap(); route(true);
  });
  map.on('mouseenter', 'spots', () => map.getCanvas().style.cursor = 'pointer');
  map.on('mouseleave', 'spots', () => map.getCanvas().style.cursor = '');
  map.on('click', onMapClick);
  // Langes Drücken (Handy) und Rechtsklick (PC): Ort an dieser Stelle auswählen
  let lp = null;
  const lpStop = () => { clearTimeout(lp && lp.t); lp = null; };
  map.on('touchstart', e => {
    if (!e.originalEvent.touches || e.originalEvent.touches.length !== 1) return lpStop();
    lpStop(); lp = { p: e.point, ll: e.lngLat, t: setTimeout(() => { pressAt(e.lngLat, e.point); lp = null; }, 550) };
  });
  map.on('touchmove', e => { if (lp && (Math.abs(e.point.x - lp.p.x) > 10 || Math.abs(e.point.y - lp.p.y) > 10)) lpStop(); });
  map.on('touchend', lpStop); map.on('touchcancel', lpStop); map.on('movestart', e => { if (e.originalEvent) lpStop(); });
  map.on('contextmenu', e => { e.preventDefault(); pressAt(e.lngLat, e.point); });
}

function paintMap() {
  if (!mapReady) return;
  const v = [...visited()];
  map.setFilter('visited-fill', ['in', ['get', 'c'], ['literal', v]]);
  map.setFilter('visited-line', ['in', ['get', 'c'], ['literal', v]]);
  map.getSource('spots').setData({ type: 'FeatureCollection', features: shown().map(s => ({ type: 'Feature', properties: { id: s.id, name: s.data.name || '' }, geometry: { type: 'Point', coordinates: [s.data.lon, s.data.lat] } })) });
  map.setFilter('spot-sel', ['==', ['get', 'id'], selId || '']);
  map.getSource('cand').setData({ type: 'FeatureCollection', features: cand && (curH === 'ort' || curH === 'neu') ? [{ type: 'Feature', properties: { name: '' }, geometry: { type: 'Point', coordinates: [cand.lon, cand.lat] } }] : [] });
}

function sheetPad() {
  const wide = matchMedia('(min-width:900px)').matches;
  return wide ? { left: 450, top: 70, right: 70, bottom: 40 } : { top: 80, bottom: Math.round(innerHeight * .5), left: 30, right: 30 };
}
function focusOn(lon, lat, zoom, extent) {
  if (!mapReady) return;
  const padding = sheetPad();
  if (extent && extent.length === 4) {
    const [w, n, e, s] = extent;
    if (e > w && Math.abs(e - w) > .002 || Math.abs(n - s) > .002) { map.fitBounds([[w, s], [e, n]], { padding, maxZoom: Math.max(zoom, 12), duration: 900 }); return; }
  }
  map.flyTo({ center: [lon, lat], zoom: Math.max(map.getZoom(), zoom), padding, duration: 900, essential: true });
}

let lastPress = 0, swallowClick = 0;
function onMapClick(e) {
  if (Date.now() - swallowClick < 600) return;
  if (form) return; // beim Bearbeiten nichts verwerfen
  const f = map.queryRenderedFeatures(e.point, { layers: ['spots', 'spot-sel', 'cand'] })[0];
  if (f && f.layer.id !== 'cand') { location.hash = 'spot-' + f.properties.id; return; }
  if (f) return;
  if (!$('sheet').hidden) { closeSheet(); return; }
  const cc = countryAt(e.lngLat.lng, e.lngLat.lat);
  if (cc) location.hash = 'land-' + cc;
}

/* ---------- Ortssuche (Photon) ---------- */
function catFromOsm(key, val, type) {
  const v = val || '';
  if (key === 'place') {
    if (v === 'country') return 'land';
    if (/^(state|region|province|county|district|island|archipelago)$/.test(v)) return 'region';
    return 'stadt';
  }
  if (key === 'boundary') {
    if (/national_park|protected_area/.test(v)) return 'nationalpark';
    return type === 'country' ? 'land' : type === 'state' || type === 'county' ? 'region' : 'stadt';
  }
  if (key === 'leisure') return v === 'nature_reserve' ? 'nationalpark' : /park|garden/.test(v) ? 'natur' : 'erlebnis';
  if (key === 'natural') {
    if (/peak|volcano|mountain|ridge|saddle|glacier|hill|massif|cliff/.test(v)) return 'berg';
    if (/beach|bay|cape|coastline|reef|peninsula/.test(v)) return 'strand';
    return 'natur';
  }
  if (key === 'waterway' || key === 'water') return 'natur';
  if (key === 'tourism') {
    if (/museum|gallery|artwork/.test(v)) return 'kultur';
    if (/viewpoint|picnic|camp|wilderness_hut|alpine_hut/.test(v)) return 'natur';
    return 'erlebnis';
  }
  if (key === 'historic' || key === 'building' || key === 'heritage' || key === 'man_made') return 'kultur';
  if (key === 'amenity') {
    if (/restaurant|cafe|bar|pub|biergarten|food|ice_cream/.test(v)) return 'essen';
    if (/place_of_worship|theatre|arts|library/.test(v)) return 'kultur';
  }
  if (key === 'shop') return /bakery|deli|wine|chocolate|cheese|coffee|tea|confectionery/.test(v) ? 'essen' : 'erlebnis';
  return 'erlebnis';
}
function fromPhoton(f) {
  const p = f.properties || {}, [lon, lat] = f.geometry.coordinates;
  const cc = (p.countrycode || '').toUpperCase() || countryAt(lon, lat) || '';
  const name = p.name || p.city || p.state || p.country || 'Ort';
  const ctx = [p.city, p.county, p.state, p.country].filter((x, i, a) => x && x !== name && a.indexOf(x) === i);
  const cat = catFromOsm(p.osm_key, p.osm_value, p.type);
  return { name, cat, lat, lon, cc, place: ctx.join(', '), osm: p.osm_type && p.osm_id ? p.osm_type + p.osm_id : '', extent: p.extent || null };
}
let qTimer = null, qCtl = null, results = [];
async function search(q) {
  if (qCtl) qCtl.abort();
  qCtl = new AbortController();
  const u = new URL(PHOTON + '/api/');
  u.searchParams.set('q', q); u.searchParams.set('lang', 'de'); u.searchParams.set('limit', '8');
  if (mapReady && map.getZoom() > 7) { const c = map.getCenter(); u.searchParams.set('lat', c.lat.toFixed(4)); u.searchParams.set('lon', c.lng.toFixed(4)); }
  try {
    const r = await fetch(u, { signal: qCtl.signal });
    if (!r.ok) throw new Error(r.status);
    const seen = new Set();
    results = ((await r.json()).features || []).map(fromPhoton).filter(x => { const k = x.name + '|' + x.place; if (seen.has(k)) return false; seen.add(k); return true; });
    showResults();
  } catch (e) {
    if (e.name === 'AbortError') return;
    $('res').innerHTML = `<li class="msg">${navigator.onLine ? 'Suche gerade nicht erreichbar. Versuch es gleich nochmal.' : 'Für die Suche brauchst du Internet.'}</li>`; $('res').hidden = false;
  }
}
function showResults() {
  const el = $('res');
  if (!$('q').value.trim()) { el.hidden = true; return; }
  el.innerHTML = results.length ? results.map((r, i) => `<li><button type="button" data-i="${i}" role="option"><span class="ic">${ico(catOf(r.cat).d)}</span><span><b>${esc(r.name)}</b><small>${esc(catOf(r.cat).l)}${r.place ? ' · ' + esc(r.place) : ''}</small></span></button></li>`).join('')
    : '<li class="msg">Nichts gefunden. Probier eine andere Schreibweise.</li>';
  el.hidden = false;
}
$('q').addEventListener('input', () => {
  const q = $('q').value.trim(); $('qx').hidden = !q;
  clearTimeout(qTimer);
  if (q.length < 2) { $('res').hidden = true; return; }
  qTimer = setTimeout(() => search(q), 320);
});
$('q').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); clearTimeout(qTimer); const q = $('q').value.trim(); if (q) search(q); } });
$('q').addEventListener('focus', () => { if (results.length && $('q').value.trim()) $('res').hidden = false; hideHint(); });
$('qx').addEventListener('click', () => { $('q').value = ''; $('qx').hidden = true; $('res').hidden = true; results = []; $('q').focus(); });
$('res').addEventListener('click', e => {
  const b = e.target.closest('button[data-i]'); if (!b) return;
  pick(results[+b.dataset.i]); $('res').hidden = true; $('q').blur(); $('q').value = ''; $('qx').hidden = true;
});
document.addEventListener('click', e => { if (!e.target.closest('.bar')) $('res').hidden = true; });

function pick(c) {
  if (!c) return;
  cand = { ...c, cc: c.cc || countryAt(c.lon, c.lat) || '' };
  focusOn(cand.lon, cand.lat, catOf(cand.cat).z, cand.extent);
  if (location.hash === '#ort') route(false); else location.hash = 'ort';
}

/* ---------- Langes Drücken: was liegt hier? ---------- */
const TILE_LAYERS = { place: 1, mountain_peak: 1, park: 1, poi: 1, water_name: 1 };
function tileCandidates(point, ll) {
  const box = [[point.x - 16, point.y - 16], [point.x + 16, point.y + 16]], out = [];
  for (const f of map.queryRenderedFeatures(box)) {
    if (!TILE_LAYERS[f.sourceLayer]) continue;
    const p = f.properties || {}, name = p['name:de'] || p.name_de || p.name;
    if (!name) continue;
    const pt = f.geometry.type === 'Point' ? f.geometry.coordinates : [ll.lng, ll.lat];
    let cat = 'erlebnis';
    if (f.sourceLayer === 'place') cat = p.class === 'country' ? 'land' : /state|province|island/.test(p.class) ? 'region' : 'stadt';
    else if (f.sourceLayer === 'mountain_peak') cat = 'berg';
    else if (f.sourceLayer === 'park') cat = 'nationalpark';
    else if (f.sourceLayer === 'water_name') cat = /bay/.test(p.class) ? 'strand' : 'natur';
    else cat = catFromOsm(/peak|volcano|beach|water|spring|cave/.test(p.class) ? 'natural' : /museum|monument|castle|art|place_of_worship|attraction/.test(p.class) ? 'tourism' : 'amenity', p.subclass || p.class);
    out.push({ name, cat, lon: pt[0], lat: pt[1], cc: countryAt(pt[0], pt[1]) || '', place: '', osm: '', extent: null, src: 'tile' });
  }
  return out;
}
function mergeCands(list) {
  const seen = new Set(), out = [];
  for (const c of list) { const k = c.name.toLowerCase(); if (seen.has(k)) continue; seen.add(k); out.push(c); }
  return out;
}
async function pressAt(ll, point) {
  if (form || Date.now() - lastPress < 800) return;
  lastPress = swallowClick = Date.now();
  hideHint();
  if (navigator.vibrate) navigator.vibrate(12);
  const cc = countryAt(ll.lng, ll.lat);
  here = { lon: ll.lng, lat: ll.lat, cc, list: mergeCands(tileCandidates(point, ll)), busy: true };
  cand = null;
  if (location.hash === '#hier') route(false); else location.hash = 'hier';
  try {
    const u = new URL(PHOTON + '/reverse');
    u.searchParams.set('lat', ll.lat.toFixed(5)); u.searchParams.set('lon', ll.lng.toFixed(5)); u.searchParams.set('lang', 'de'); u.searchParams.set('limit', '5');
    const r = await fetch(u);
    if (r.ok) {
      const more = ((await r.json()).features || []).map(fromPhoton).filter(x => x.name && x.name !== 'Ort');
      // Photon-Treffer haben mehr Zusatzinfos: bei gleichem Namen ersetzen sie den Kartentreffer
      const byName = new Map(more.map(m => [m.name.toLowerCase(), m]));
      const extra = [];
      const top = more[0] || null;
      if (top && top.place) {
        // Die Stadt an dieser Stelle immer mit anbieten (Photon liefert sonst oft nur Straßen oder Bäche)
        const city = top.place.split(', ')[0];
        if (city && !more.some(m => m.name === city)) extra.push({ name: city, cat: 'stadt', lon: ll.lng, lat: ll.lat, cc: top.cc, place: top.place.split(', ').slice(1).join(', '), osm: '', extent: null });
      }
      here.list = mergeCands([...here.list.map(t => byName.get(t.name.toLowerCase()) || t), ...more, ...extra]);
    }
  } catch (e) {}
  here.busy = false;
  if (location.hash === '#hier') renderHere();
}

/* ---------- Blatt ---------- */
function openSheet(html, tall) {
  const s = $('sheet'); s.classList.toggle('tall', !!tall);
  $('sBody').innerHTML = html; s.hidden = false; $('sBody').scrollTop = 0;
  $('hint').classList.add('gone');
}
function closeSheet() { if (location.hash && location.hash !== '#') back(''); }
const back = fallback => { if (history.length > 1 && backable) history.back(); else location.replace('#' + fallback); };
let backable = false;

const kick = (cat, cc) => `<div class="kick"><span class="chip">${ico(catOf(cat).d, 14)}${esc(catOf(cat).l)}</span>${cc ? `<span><span class="flag">${flag(cc)}</span> ${esc(countryName(cc))}</span>` : ''}${cc && visited().has(cc) ? '<span class="chip v">bereist</span>' : ''}</div>`;

function renderSpot(id) {
  const s = spots.find(x => x.id === id);
  if (!s) { if (loaded) location.replace('#'); return; }
  const d = s.data, pics = (s.photoIds || []).map(photo).filter(Boolean);
  const tips = TIPS.filter(t => d.tips && (d.tips[t.k] || '').trim());
  const links = (d.links || []).map(safeLink).filter(Boolean);
  const months = d.months || [];
  openSheet(`${pics.length ? `<div class="gal${pics.length > 1 ? ' multi' : ''}">${pics.map(p => `<img src="${esc(p)}" alt="${esc(d.name)}" loading="lazy">`).join('')}</div>` : ''}
    ${kick(d.cat, d.cc)}
    <h2>${esc(d.name || 'Ohne Namen')}</h2>
    ${d.place ? `<p class="place">${esc(d.place)}</p>` : ''}
    <div class="facts">
      <div class="fact wide"><span>Beste Reisezeit</span>${months.length ? `<div class="months">${MON.map((m, i) => `<i class="${months.includes(i + 1) ? 'on' : ''}" title="${m}">${m[0]}</i>`).join('')}</div>` : '<b>Noch offen</b>'}</div>
      <div class="fact"><span>Dauer vor Ort</span><b>${esc(durLabel(d.dur) || 'Noch offen')}</b></div>
      <div class="fact"><span>Fotos</span><b>${pics.length || 'Keine'}</b></div>
    </div>
    <h3 class="sec">Beschreibung</h3>
    ${(d.desc || '').trim() ? `<p class="desc">${esc(d.desc)}</p>` : '<p class="none">Noch keine Beschreibung.</p>'}
    <h3 class="sec">Tipps</h3>
    ${tips.length ? `<div class="tips">${tips.map(t => `<div class="tip"><span class="ti">${ico(t.d)}</span><div><b>${t.l}</b><p>${esc(d.tips[t.k])}</p></div></div>`).join('')}</div>` : '<p class="none">Noch keine Tipps.</p>'}
    ${links.length ? `<h3 class="sec">Quellen</h3><ul class="links">${links.map(u => `<li><a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${ico('M10 14a4 4 0 006 0l3-3a4 4 0 00-6-6l-1 1M14 10a4 4 0 00-6 0l-3 3a4 4 0 006 6l1-1', 16)}${esc(hostOf(u))}</a></li>`).join('')}</ul>` : ''}
    <div class="acts"><button class="btn" type="button" data-a="edit">Spot bearbeiten</button>${d.cc ? `<button class="btn ghost" type="button" data-a="land"><span class="flag">${flag(d.cc)}</span> ${esc(countryName(d.cc))}</button>` : ''}</div>`);
}

function renderCand() {
  if (!cand) { location.replace('#'); return; }
  const dup = spots.find(s => (cand.osm && s.data.osm === cand.osm) || (s.data.name === cand.name && Math.abs(s.data.lat - cand.lat) < .01 && Math.abs(s.data.lon - cand.lon) < .01));
  openSheet(`${kick(cand.cat, cand.cc)}
    <h2>${esc(cand.name)}</h2>
    ${cand.place ? `<p class="place">${esc(cand.place)}</p>` : ''}
    <p class="lead">${dup ? 'Diesen Ort hast du schon als Spot gespeichert.' : 'Willst du hier hin? Dann merk ihn dir als Spot und sammle Infos, Fotos und Tipps dazu.'}</p>
    <div class="acts">${dup ? `<button class="btn" type="button" data-a="open" data-id="${esc(dup.id)}">Spot öffnen</button>` : '<button class="btn" type="button" data-a="new">Als Spot merken</button>'}
    ${cand.cc ? `<button class="btn ghost" type="button" data-a="land"><span class="flag">${flag(cand.cc)}</span> ${esc(countryName(cand.cc))}</button>` : ''}</div>`);
  paintMap();
}

function renderHere() {
  if (!here) { location.replace('#'); return; }
  const list = here.list.slice(0, 8);
  openSheet(`<div class="kick">${here.cc ? `<span><span class="flag">${flag(here.cc)}</span> ${esc(countryName(here.cc))}</span>` : '<span>Kein Land an dieser Stelle</span>'}</div>
    <h2>Was liegt hier?</h2>
    <p class="lead">Wähl den Ort, den du als Spot merken willst.</p>
    <ul class="opts">
      ${list.map((c, i) => `<li><button type="button" data-a="here" data-i="${i}"><span class="ic">${ico(catOf(c.cat).d)}</span><span><b>${esc(c.name)}</b><small>${esc(catOf(c.cat).l)}${c.place ? ' · ' + esc(c.place) : ''}</small></span></button></li>`).join('')}
      ${here.busy ? '<li class="none">Suche weitere Orte …</li>' : ''}
      ${!here.busy && !list.length ? '<li class="none">Hier ist kein benannter Ort. Zoom weiter hinein oder nutze die Suche.</li>' : ''}
    </ul>
    ${here.cc ? `<div class="acts"><button class="btn ghost" type="button" data-a="land" data-cc="${esc(here.cc)}">Zum Land ${esc(countryName(here.cc))}</button></div>` : ''}`);
}

function spotRow(s) {
  const p = photo((s.photoIds || [])[0]);
  const sub = [catOf(s.data.cat).l, durLabel(s.data.dur), monthsText(s.data.months)].filter(Boolean).join(' · ');
  return `<li><button type="button" data-a="open" data-id="${esc(s.id)}"><span class="th">${p ? `<img src="${esc(p)}" alt="" loading="lazy">` : ico(catOf(s.data.cat).d, 22)}</span><span><b>${esc(s.data.name || 'Ohne Namen')}</b><small>${esc(sub)}</small></span></button></li>`;
}

function renderLand(cc) {
  const on = visited().has(cc), list = shown().filter(s => s.data.cc === cc);
  openSheet(`<h2><span class="flag">${flag(cc)}</span> ${esc(countryName(cc))}</h2>
    <div class="vis${on ? ' on' : ''}"><span><b>Schon bereist</b><br><small>${on ? 'Auf der Karte grün markiert' : 'Antippen, um das Land grün zu markieren'}</small></span>
      <button class="sw" type="button" role="switch" aria-checked="${on}" aria-label="Schon bereist" data-a="vis" data-cc="${esc(cc)}"></button></div>
    <h3 class="sec">${list.length === 1 ? '1 Spot' : list.length + ' Spots'}</h3>
    ${list.length ? `<ul class="items">${list.map(spotRow).join('')}</ul>` : '<p class="none">Noch keine Spots in diesem Land. Such einen Ort oder drück lange auf die Karte.</p>'}
    ${list.some(s => s.data.cat === 'land') ? '' : `<div class="acts"><button class="btn ghost" type="button" data-a="wholeland" data-cc="${esc(cc)}">Ganzes Land als Spot merken</button></div>`}`);
}

function renderList() {
  const v = visited(), byCc = new Map();
  for (const s of shown()) { const k = s.data.cc || ''; if (!byCc.has(k)) byCc.set(k, []); byCc.get(k).push(s); }
  const groups = [...byCc.entries()].sort((a, b) => countryName(a[0]).localeCompare(countryName(b[0]), 'de'));
  const nC = new Set(spots.map(s => s.data.cc).filter(Boolean)).size;
  const used = CATS.filter(c => spots.some(s => s.data.cat === c.k));
  openSheet(`<h2>Meine Spots</h2>
    <div class="stats"><div><b>${spots.length}</b><span>Spots</span></div><div><b>${nC}</b><span>Länder mit Spots</span></div><div><b>${v.size}</b><span>Länder bereist</span></div></div>
    ${used.length > 1 ? `<div class="filters">${chips(used)}</div>` : ''}
    ${groups.length ? groups.map(([cc, list]) => `<div class="grp"><h3><span class="flag">${flag(cc)}</span> ${esc(countryName(cc))}${v.has(cc) ? '<span class="chip v">bereist</span>' : ''}</h3><ul class="items">${list.map(spotRow).join('')}</ul></div>`).join('')
      : `<p class="none" style="margin-top:16px">${spots.length ? 'Keine Spots in dieser Kategorie.' : 'Noch keine Spots. Such oben einen Ort oder drück lange auf die Karte.'}</p>`}
    ${v.size ? `<h3 class="sec">Schon bereist</h3><div class="filters" style="flex-wrap:wrap">${[...v].sort((a, b) => countryName(a).localeCompare(countryName(b), 'de')).map(cc => `<button type="button" data-a="land" data-cc="${esc(cc)}"><span class="flag">${flag(cc)}</span> ${esc(countryName(cc))}</button>`).join('')}</div>` : ''}`, true);
}

/* ---------- Formular ---------- */
let form = null, saving = false;
function openForm(id) {
  const s = id ? spots.find(x => x.id === id) : null;
  if (id && !s) { location.replace('#'); return; }
  if (!s && !cand) { location.replace('#'); return; }
  const d = s ? s.data : { name: cand.name, cat: cand.cat, lat: cand.lat, lon: cand.lon, cc: cand.cc, place: cand.place, osm: cand.osm };
  form = { id: s ? s.id : null, base: d, cat: d.cat || 'erlebnis', months: [...(d.months || [])], pics: (s ? s.photoIds || [] : []).map(pid => ({ id: pid })), drop: [], links: (d.links || []).length ? [...d.links] : [''] };
  drawForm();
}
function drawForm() {
  const d = form.base;
  openSheet(`<div class="form"><h2>${form.id ? 'Spot bearbeiten' : 'Neuer Spot'}</h2>
    <div class="fixed">${ico(PIN_D, 20)}<span><b><span class="flag">${flag(d.cc)}</span> ${esc(countryName(d.cc))}</b>${d.place ? ' · ' + esc(d.place) : ''}<br>${(+d.lat).toFixed(4)}, ${(+d.lon).toFixed(4)}</span></div>
    <form id="form" novalidate>
      <label class="f"><span class="lab">Name</span><input id="fName" type="text" maxlength="120" value="${esc(d.name || '')}"></label>
      <fieldset class="f"><legend class="lab">Kategorie</legend><div class="cats">${CATS.map(c => `<button type="button" data-cat="${c.k}" aria-pressed="${form.cat === c.k}">${esc(c.l)}</button>`).join('')}</div></fieldset>
      <fieldset class="f"><legend class="lab">Fotos <em>bis zu ${MAX_PHOTOS}</em></legend><div class="pics" id="fPics"></div></fieldset>
      <label class="f"><span class="lab">Beschreibung <em>was macht den Ort besonders?</em></span><textarea id="fDesc" placeholder="Warum will ich hin? Was gibt es dort zu sehen?">${esc(d.desc || '')}</textarea></label>
      <fieldset class="f"><legend class="lab">Beste Reisezeit <em>Monate antippen</em></legend><div class="mon">${MON.map((m, i) => `<button type="button" data-m="${i + 1}" aria-pressed="${form.months.includes(i + 1)}">${m}</button>`).join('')}</div></fieldset>
      <label class="f"><span class="lab">Empfohlene Dauer vor Ort</span><select id="fDur">${DUR.map(([k, l]) => `<option value="${k}"${(d.dur || '') === k ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
      <fieldset class="f"><legend class="lab">Tipps <em>nur ausfüllen, was du weißt</em></legend><div class="tipf">${TIPS.map(t => `<label><span class="ti">${ico(t.d)}</span><span><span class="t">${t.l}</span><textarea class="sm" data-tip="${t.k}" placeholder="${esc(t.ph)}">${esc((d.tips || {})[t.k] || '')}</textarea></span></label>`).join('')}</div></fieldset>
      <fieldset class="f"><legend class="lab">Quellen <em>wo hast du die Infos gefunden?</em></legend><div id="fLinks"></div><button type="button" class="btn ghost" id="fAddLink">Weiteren Link hinzufügen</button></fieldset>
      <button class="btn" type="submit" id="fSave">Speichern</button>
      ${form.id ? '<button class="btn danger" type="button" id="fDel">Spot löschen</button>' : ''}
    </form></div>`, true);
  drawPics(); drawLinks();
}
function drawPics() {
  const el = document.getElementById('fPics'); if (!el) return;
  el.innerHTML = form.pics.map((p, i) => `<div class="p"><img src="${esc(p.blob ? p.url : photo(p.id))}" alt="Foto ${i + 1}"><button type="button" data-rm="${i}" aria-label="Foto entfernen">×</button></div>`).join('')
    + (form.pics.length < MAX_PHOTOS ? `<div class="add"><label class="pick"><input type="file" accept="image/*" capture="environment" data-file>Kamera</label><label class="pick"><input type="file" accept="image/*" multiple data-file>Galerie</label></div>` : '');
}
function drawLinks() {
  const el = document.getElementById('fLinks'); if (!el) return;
  el.innerHTML = form.links.map((u, i) => `<div class="linkrow"><input type="url" inputmode="url" placeholder="https://…" value="${esc(u)}" data-link="${i}" autocomplete="off" aria-label="Link ${i + 1}"><button type="button" data-rml="${i}" aria-label="Link entfernen">×</button></div>`).join('');
}
async function shrink(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, no) => { const im = new Image(); im.onload = () => ok(im); im.onerror = no; im.src = url; });
    const s = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s);
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
    return await new Promise(ok => c.toBlob(b => ok(b), 'image/jpeg', 0.82));
  } catch (e) { return null; } finally { URL.revokeObjectURL(url); }
}
async function onFiles(input) {
  const files = [...(input.files || [])]; input.value = '';
  const room = MAX_PHOTOS - form.pics.length;
  if (files.length > room) toast('Maximal ' + MAX_PHOTOS + ' Fotos pro Spot. Die ersten ' + room + ' werden übernommen.');
  for (const f of files.slice(0, room)) {
    const b = await shrink(f);
    if (!b) { toast('Dieses Bildformat geht leider nicht. Bitte JPG oder PNG wählen.'); continue; }
    form.pics.push({ blob: b, url: URL.createObjectURL(b) });
  }
  drawPics();
}
async function trashPhoto(id) {
  await Store.removePhoto(id); if (urls.has(id)) { URL.revokeObjectURL(urls.get(id)); urls.delete(id); }
  const t = (await Store.getMeta('photoTrash')) || []; t.push(id); await Store.setMeta('photoTrash', t);
}
async function saveForm(ev) {
  ev.preventDefault();
  if (saving) return;
  const name = $('fName').value.trim();
  if (!name) { $('fName').focus(); toast('Bitte gib dem Spot einen Namen.'); return; }
  saving = true; $('fSave').disabled = true;
  try {
    const old = form.id ? await Store.get(form.id) : null;
    const photoIds = [];
    for (const p of form.pics) {
      if (p.id) { photoIds.push(p.id); continue; }
      const pid = Store.uuid();
      await Store.putPhoto({ id: pid, blob: p.blob, uploaded: false });
      urls.set(pid, p.url); photoIds.push(pid);
    }
    for (const pid of form.drop) if (!photoIds.includes(pid)) await trashPhoto(pid);
    const tips = {};
    document.querySelectorAll('[data-tip]').forEach(t => { const v = t.value.trim(); if (v) tips[t.dataset.tip] = v; });
    const links = [...document.querySelectorAll('[data-link]')].map(i => normLink(i.value)).filter(Boolean);
    const b = form.base, now = Date.now();
    const data = { name, cat: form.cat, lat: +b.lat, lon: +b.lon, cc: b.cc || '', place: b.place || '', osm: b.osm || '',
      desc: $('fDesc').value.trim(), months: [...form.months].sort((x, y) => x - y), dur: $('fDur').value, tips, links };
    const rec = old ? { ...old, data, photoIds, updatedAt: now, dirty: true } : newRow('spot', data, { photoIds });
    await Store.put(rec);
    form = null; cand = null;
    await load();
    location.replace('#spot-' + rec.id); toast('Gespeichert');
    Sync.soon();
  } catch (e) { toast('Speichern fehlgeschlagen: ' + (e?.message || e)); }
  finally { saving = false; const b = document.getElementById('fSave'); if (b) b.disabled = false; }
}
async function delSpot() {
  $('dlg').hidden = true;
  const r = form && form.id && await Store.get(form.id); if (!r) return;
  await Store.put({ ...r, deleted: true, dirty: true, updatedAt: Date.now() });
  for (const pid of r.photoIds || []) { await Store.removePhoto(pid); urls.delete(pid); }
  form = null; selId = null; location.replace('#'); await load(); toast('Spot gelöscht'); Sync.soon();
}

/* ---------- Export für Claude ---------- */
let expCc = '', expVisited = true;
function exportText() {
  const v = visited(), list = spots.filter(s => !expCc || s.data.cc === expCc);
  const byCc = new Map();
  for (const s of list) { const k = s.data.cc || ''; if (!byCc.has(k)) byCc.set(k, []); byCc.get(k).push(s); }
  const date = new Date().toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' });
  const L = [];
  L.push('# Meine Reisespots' + (expCc ? ': ' + countryName(expCc) : ''), '', 'Export aus meiner Reise-App vom ' + date + '. ' + list.length + (list.length === 1 ? ' Spot.' : ' Spots.'), '');
  L.push('## Auftrag', '', 'Plane mir auf Basis dieser Spots eine Reiseroute. Berücksichtige die beste Reisezeit, die empfohlene Dauer vor Ort und die Lage (Koordinaten). Schlag eine sinnvolle Reihenfolge, Transportmittel zwischen den Stationen und eine grobe Tagesplanung vor. Ich bin Vegetarier.', '');
  L.push('Rahmen (bitte ergänzen):', '- Reisezeitraum: ', '- Gesamtdauer: ', '- Start und Ende: ', '- Budget: ', '- Reisestil: ', '');
  for (const [cc, ss] of [...byCc.entries()].sort((a, b) => countryName(a[0]).localeCompare(countryName(b[0]), 'de'))) {
    L.push('## ' + countryName(cc) + (v.has(cc) ? ' (schon bereist)' : ''), '');
    for (const s of ss) {
      const d = s.data;
      L.push('### ' + (d.name || 'Ohne Namen'));
      L.push('- Kategorie: ' + catOf(d.cat).l);
      const cn = countryName(d.cc);
      L.push('- Lage: ' + (d.place ? d.place + (d.place.includes(cn) ? '' : ', ' + cn) : cn) + ' (' + (+d.lat).toFixed(4) + ', ' + (+d.lon).toFixed(4) + ')');
      if ((d.months || []).length) L.push('- Beste Reisezeit: ' + monthsText(d.months));
      if (d.dur) L.push('- Empfohlene Dauer: ' + durLabel(d.dur));
      if ((d.desc || '').trim()) L.push('- Beschreibung: ' + d.desc.trim().replace(/\s*\n+\s*/g, ' '));
      const tips = TIPS.filter(t => d.tips && d.tips[t.k]);
      if (tips.length) { L.push('- Tipps:'); for (const t of tips) L.push('  - ' + t.l + ': ' + d.tips[t.k].trim().replace(/\s*\n+\s*/g, ' ')); }
      if ((d.links || []).length) L.push('- Quellen: ' + d.links.join(', '));
      L.push('');
    }
  }
  if (expVisited && v.size) L.push('## Schon bereiste Länder', '', [...v].map(countryName).sort((a, b) => a.localeCompare(b, 'de')).join(', '), '');
  return L.join('\n');
}
function renderExport() {
  const ccs = [...new Set(spots.map(s => s.data.cc).filter(Boolean))].sort((a, b) => countryName(a).localeCompare(countryName(b), 'de'));
  if (expCc && !ccs.includes(expCc)) expCc = '';
  openSheet(`<div class="exp"><h2>Für Claude exportieren</h2>
    <p class="lead">Einmalige Ausgabe deiner Spots als Text. Kopieren, in den Chat mit Claude einfügen und den Rahmen ergänzen.</p>
    <label class="f" style="margin-top:14px"><span class="lab">Welche Spots?</span><select id="eCc"><option value="">Alle Länder (${spots.length} Spots)</option>${ccs.map(cc => `<option value="${cc}"${cc === expCc ? ' selected' : ''}>${esc(countryName(cc))} (${spots.filter(s => s.data.cc === cc).length})</option>`).join('')}</select></label>
    <label class="chk"><input type="checkbox" id="eVis"${expVisited ? ' checked' : ''}> Bereiste Länder mitschicken</label>
    <textarea id="eTxt" readonly aria-label="Exporttext">${esc(exportText())}</textarea>
    <div class="acts"><button class="btn" type="button" data-a="copy">Kopieren</button>${navigator.share ? '<button class="btn ghost" type="button" data-a="share">Teilen</button>' : ''}<button class="btn ghost" type="button" data-a="file">Als Datei</button></div></div>`, true);
}

/* ---------- Klicks im Blatt ---------- */
$('sBody').addEventListener('click', async e => {
  const b = e.target.closest('[data-a],[data-cat],[data-m],[data-rm],[data-rml],#fAddLink,#fDel'); if (!b) return;
  const a = b.dataset.a;
  if (a === 'edit') location.hash = 'bearbeiten-' + selId;
  else if (a === 'open') location.hash = 'spot-' + b.dataset.id;
  else if (a === 'land') location.hash = 'land-' + (b.dataset.cc || (selId && spots.find(s => s.id === selId)?.data.cc) || (cand && cand.cc));
  else if (a === 'new') location.hash = 'neu';
  else if (a === 'here') { const c = here.list[+b.dataset.i]; here = null; pick(c); }
  else if (a === 'vis') setVisited(b.dataset.cc, b.getAttribute('aria-checked') !== 'true');
  else if (a === 'cat') toggleCat(b.dataset.k);
  else if (a === 'wholeland') {
    const cc = b.dataset.cc, f = countries && countries.features.find(x => x.properties.c === cc);
    const [w, s, ea, n] = f ? f.bbox : [0, 0, 0, 0];
    cand = { name: countryName(cc), cat: 'land', lon: (w + ea) / 2, lat: (s + n) / 2, cc, place: '', osm: '', extent: f ? [w, n, ea, s] : null };
    location.hash = 'neu';
  }
  else if (a === 'copy') {
    const t = $('eTxt');
    try { await navigator.clipboard.writeText(t.value); toast('Kopiert. Jetzt bei Claude einfügen.'); }
    catch (err) { t.select(); document.execCommand('copy'); toast('Kopiert'); }
  }
  else if (a === 'share') { try { await navigator.share({ title: 'Meine Reisespots', text: $('eTxt').value }); } catch (err) {} }
  else if (a === 'file') {
    const blob = new Blob([$('eTxt').value], { type: 'text/markdown;charset=utf-8' }), u = URL.createObjectURL(blob);
    const l = document.createElement('a'); l.href = u; l.download = 'reisespots-' + new Date().toISOString().slice(0, 10) + '.md'; document.body.appendChild(l); l.click(); l.remove();
    setTimeout(() => URL.revokeObjectURL(u), 2000);
  }
  else if (b.dataset.cat) { form.cat = b.dataset.cat; document.querySelectorAll('[data-cat]').forEach(x => x.setAttribute('aria-pressed', x.dataset.cat === form.cat)); }
  else if (b.dataset.m) { const m = +b.dataset.m, i = form.months.indexOf(m); if (i < 0) form.months.push(m); else form.months.splice(i, 1); b.setAttribute('aria-pressed', i < 0); }
  else if (b.dataset.rm) { const p = form.pics.splice(+b.dataset.rm, 1)[0]; if (p && p.id) form.drop.push(p.id); drawPics(); }
  else if (b.dataset.rml) { syncLinks(); form.links.splice(+b.dataset.rml, 1); if (!form.links.length) form.links.push(''); drawLinks(); }
  else if (b.id === 'fAddLink') { syncLinks(); form.links.push(''); drawLinks(); const all = document.querySelectorAll('[data-link]'); all[all.length - 1].focus(); }
  else if (b.id === 'fDel') { $('dlgP').textContent = '„' + ($('fName').value || 'Ohne Namen') + '“ samt Fotos ist danach auf allen Geräten weg.'; $('dlg').hidden = false; $('dlgNo').focus(); }
});
const syncLinks = () => document.querySelectorAll('[data-link]').forEach(i => form.links[+i.dataset.link] = i.value);
$('sBody').addEventListener('change', e => {
  if (e.target.matches('[data-file]')) onFiles(e.target);
  else if (e.target.id === 'eCc') { expCc = e.target.value; $('eTxt').value = exportText(); }
  else if (e.target.id === 'eVis') { expVisited = e.target.checked; $('eTxt').value = exportText(); }
});
$('sBody').addEventListener('submit', e => { if (e.target.id === 'form') saveForm(e); });
$('sClose').addEventListener('click', closeSheet);
$('dlgNo').addEventListener('click', () => $('dlg').hidden = true);
$('dlgYes').addEventListener('click', delSpot);
document.addEventListener('keydown', e => { if (e.key === 'Escape') { if (!$('dlg').hidden) $('dlg').hidden = true; else if (!$('sheet').hidden) closeSheet(); } });
$('bList').addEventListener('click', () => { location.hash = 'liste'; });
$('bExp').addEventListener('click', () => { if (!spots.length) { toast('Noch keine Spots zum Exportieren.'); return; } location.hash = 'export'; });
$('offList').addEventListener('click', () => { location.hash = 'liste'; });

/* ---------- Hinweis ---------- */
function hideHint() { $('hint').classList.add('gone'); localStorage.setItem('reisen-hint', '1'); }
if (localStorage.getItem('reisen-hint')) $('hint').hidden = true; else setTimeout(() => $('hint').classList.add('gone'), 9000);

/* ---------- Navigation über #, damit die Zurück-Taste des Handys funktioniert ---------- */
let curH = '';
function route(refresh) {
  const h = decodeURIComponent(location.hash.slice(1)); let m;
  const prevSel = selId; selId = null; curH = h;
  const keepScroll = refresh ? $('sBody').scrollTop : 0;
  if (h === 'hier') cand = null;
  if ((m = h.match(/^spot-([\w-]+)$/))) {
    selId = m[1]; renderSpot(selId);
    const s = spots.find(x => x.id === selId);
    if (s && !refresh && mapReady && prevSel !== selId) focusOn(s.data.lon, s.data.lat, catOf(s.data.cat).z);
  }
  else if ((m = h.match(/^bearbeiten-([\w-]+)$/))) { selId = m[1]; if (!refresh || !form || form.id !== m[1]) { if (loaded) openForm(m[1]); } }
  else if (h === 'neu') { if (!refresh || !form) openForm(null); }
  else if (h === 'ort') renderCand();
  else if (h === 'hier') { if (here) renderHere(); else location.replace('#'); }
  else if ((m = h.match(/^land-([A-Z]{2})$/))) {
    renderLand(m[1]);
    if (!refresh && mapReady && countries) { const f = countries.features.find(x => x.properties.c === m[1]); if (f) { const [w, s, e, n] = f.bbox; if (e - w < 90) map.fitBounds([[w, s], [e, n]], { padding: sheetPad(), maxZoom: 6, duration: 800 }); } }
  }
  else if (h === 'liste') renderList();
  else if (h === 'export') { if (!refresh) renderExport(); }
  else { $('sheet').hidden = true; $('sBody').innerHTML = ''; form = null; if (h !== 'ort') cand = null; }
  if (!h.startsWith('bearbeiten-') && h !== 'neu') form = null;
  if (keepScroll) $('sBody').scrollTop = keepScroll;
  paintMap();
}
window.addEventListener('hashchange', () => { backable = true; route(false); });

Sync.on(s => { $('syncBtn').dataset.s = s.state; $('syncT').textContent = s.text; }, load);
window.addEventListener('online', () => Sync.now());
window.addEventListener('offline', () => Sync.now());
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') Sync.now(); });
setInterval(() => { if (document.visibilityState === 'visible') Sync.now(); }, 120000);

(async () => {
  try { await loadCountries(); } catch (e) {}
  try { await load(); } catch (e) { toast('Lokaler Speicher nicht verfügbar.'); }
  initMap();
  Sync.now();
  registerApp('../');
})();
}
