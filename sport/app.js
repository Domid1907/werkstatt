// Sport: Wochenplan zum Abhaken, Trainingsplan, Intervall-Timer und Ernährung.
// Alles liegt lokal (IndexedDB) und wird über die Tabelle "sport" in Supabase abgeglichen.
// Format der Einträge: siehe defaults.js.
{
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const Store = Areas.sport.store, Sync = Areas.sport.sync;
const DAYS = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];
const DS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
const CAT = { team: 'Team', ausdauer: 'Ausdauer', kraft: 'Kraft', dehnen: 'Dehnen', frei: 'Frei', extra: 'Extra' };
const PLAY = '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13a1 1 0 001.5.86l10.5-6.5a1 1 0 000-1.72L9.5 4.64A1 1 0 008 5.5z"/></svg>';

let items = [], loaded = false, weekOffset = 0;
function toast(t) { const el = $('toast'); el.textContent = t; el.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => el.hidden = true, 3000); }

/* ---------- Daten ---------- */
const byKind = k => items.filter(i => i.kind === k && !i.deleted);
const byId = id => items.find(i => i.id === id && !i.deleted);
const settings = () => (byId(SportDefaults.ID.settings) || { data: {} }).data;
const plans = () => byKind('plan').sort((a, b) => (a.data.order || 99) - (b.data.order || 99));
const activePlan = () => byId(settings().activePlan) || plans()[0];
const ORDER = Object.values(SportDefaults.ID);
const circuitsSorted = () => byKind('circuit').sort((a, b) => (ORDER.indexOf(a.id) + 1 || 99) - (ORDER.indexOf(b.id) + 1 || 99));
const circuit = id => {
  const c = byId(id); if (!c || c.kind !== 'circuit') return null;
  if (!Array.isArray(c.data.exercises)) c.data = { ...c.data, exercises: [] };
  return c;
};

async function seed() {
  // Startinhalte anlegen bzw. auf neue Version bringen. Einträge, die du oder Claude geändert habt
  // (updatedAt größer als die Startversion), bleiben unangetastet. Jede neuere Cloud-Version gewinnt.
  const V = SportDefaults.version || 1;
  if ((await Store.getMeta('seedV') || 0) >= V) return;
  for (const d of SportDefaults.items) {
    const local = await Store.get(d.id);
    if (!local || (local.updatedAt || 0) < V) await Store.put({ id: d.id, kind: d.kind, data: d.data, createdAt: 1, updatedAt: V, deleted: false, dirty: true });
  }
  await Store.setMeta('seedV', V);
}
async function load() { items = await Store.all(); loaded = true; render(); }
async function save(item) {
  const now = Date.now();
  const rec = { ...item, createdAt: item.createdAt || now, updatedAt: Math.max(now, (item.updatedAt || 0) + 1), deleted: false, dirty: true };
  await Store.put(rec);
  const i = items.findIndex(x => x.id === rec.id); if (i >= 0) items[i] = rec; else items.push(rec);
  Sync.soon(); return rec;
}

/* ---------- Kalender ---------- */
const pad = n => String(n).padStart(2, '0');
const dkey = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
function monday(d) { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - (x.getDay() + 6) % 7); return x; }
function isoWeek(d) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7));
  const y = t.getUTCFullYear(), w = Math.ceil(((t - Date.UTC(y, 0, 1)) / 864e5 + 1) / 7);
  return { y, w, key: y + '-W' + pad(w) };
}
// Feste ID pro Woche, damit Handy und PC denselben Eintrag bearbeiten
function weekUuid(key) {
  let h1 = 0x811c9dc5, h2 = 0x01000193, h3 = 0x2545f491, h4 = 0x9e3779b9;
  const s = 'sport-week-' + key;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 16777619); h2 = Math.imul(h2 ^ c, 2246822507); h3 = Math.imul(h3 ^ c, 3266489909); h4 = Math.imul(h4 ^ c, 668265263);
  }
  const hex = [h1, h2, h3, h4].map(h => (h >>> 0).toString(16).padStart(8, '0')).join('');
  return hex.slice(0, 8) + '-' + hex.slice(8, 12) + '-4' + hex.slice(13, 16) + '-' + ((parseInt(hex[16], 16) & 3) | 8).toString(16) + hex.slice(17, 20) + '-' + hex.slice(20, 32);
}
function weekOf(offset) {
  const mon = monday(new Date()); mon.setDate(mon.getDate() + offset * 7);
  const wk = isoWeek(mon), id = weekUuid(wk.key);
  const rec = byId(id);
  const data = { week: wk.key, done: {}, skipped: {}, extra: [], ...(rec ? rec.data : {}) };
  const dates = [...Array(7)].map((_, i) => { const d = new Date(mon); d.setDate(mon.getDate() + i); return d; });
  return { id, rec, data, wk, dates };
}
async function saveWeek(W) { W.rec = await save({ ...(W.rec || { id: W.id, kind: 'week' }), id: W.id, kind: 'week', data: W.data }); }

/* ---------- Woche ---------- */
function renderWeek() {
  const W = weekOf(weekOffset), plan = activePlan();
  const days = W.data.days || (plan ? plan.data.days : []) || [];
  const today = dkey(new Date());
  const f = d => d.getDate() + '.' + (d.getMonth() + 1) + '.';
  $('wKw').textContent = 'KW ' + W.wk.w + (weekOffset === 0 ? ' · jetzt' : '');
  $('wRange').textContent = f(W.dates[0]) + ' bis ' + f(W.dates[6]);
  $('kicker').textContent = plan ? 'Sport · ' + plan.data.name + (W.data.days ? ' · angepasst' : '') : 'Sport';
  let total = 0, done = 0;
  const html = W.dates.map((d, i) => {
    const k = dkey(d), list = days[i] || [];
    const rows = list.map(s => {
      const key = k + '|' + s.id, isDone = !!W.data.done[key], sk = W.data.skipped[key];
      if (s.cat !== 'frei') { total++; if (isDone) done++; }
      const c = s.circuit && circuit(s.circuit);
      const sub = sk ? 'Ausgefallen' + (sk === true ? '' : ': ' + sk) : s.detail || (c ? c.data.short + ' · ' + fmtDur(totalSecs(c.data, s.rounds)) : '');
      if (s.cat === 'frei') return `<div class="ses cat-frei"><span class="chk" aria-hidden="true"><i style="border-style:dotted"></i></span><button class="sbody" data-s="${esc(s.id)}" data-d="${k}"><b>${esc(s.title)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</button></div>`;
      return `<div class="ses cat-${esc(s.cat)}${isDone ? ' done' : ''}${sk ? ' skipped' : ''}">
        <button class="chk${sk ? ' skip' : ''}" role="checkbox" aria-checked="${isDone}" data-k="${esc(key)}" aria-label="${esc(s.title)} erledigt"><i></i></button>
        <button class="sbody" data-s="${esc(s.id)}" data-d="${k}"><b>${esc(s.title)}${s.time ? `<span class="time">${esc(s.time)}</span>` : ''}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</button>
        ${c && !sk ? `<button class="play" data-run="${esc(s.id)}" data-d="${k}" aria-label="Timer für ${esc(s.title)} starten">${PLAY}</button>` : ''}
      </div>`;
    }).join('');
    const extras = (W.data.extra || []).map((x, xi) => x.date !== k ? '' : `<div class="ses cat-extra done"><button class="chk" role="checkbox" aria-checked="true" data-x="${xi}" aria-label="${esc(x.title)} entfernen"><i></i></button><div class="sbody"><b>${esc(x.title)}</b><small>Zusätzlich</small></div></div>`).join('');
    const cls = k === today ? ' today' : k < today ? ' past' : '';
    return `<article class="day${cls}"><div class="dh"><h3>${DAYS[i]}${k === today ? '<span class="tag">Heute</span>' : ''}</h3><span class="d">${f(d)}</span></div>${rows}${extras}<button class="addx" data-add="${k}">+ Aktivität</button></article>`;
  }).join('');
  $('days').innerHTML = html;
  const pct = total ? Math.round(done / total * 100) : 0;
  $('score').innerHTML = `<span class="num">${done}<small>/${total}</small></span><span class="lab">${done === total && total ? 'Woche komplett. Stark.' : 'Einheiten erledigt'}</span><span class="meter" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100" aria-label="Fortschritt der Woche"><i style="width:${pct}%"></i></span>`;
  $('coachNote').innerHTML = W.data.note ? `<div class="note"><b>Coach</b><p>${esc(W.data.note)}</p></div>` : '';
}
function sessionAt(W, date, sid) {
  const plan = activePlan(), days = W.data.days || (plan ? plan.data.days : []);
  const i = W.dates.findIndex(d => dkey(d) === date);
  return i < 0 ? null : (days[i] || []).find(s => s.id === sid) || null;
}
async function toggle(key) {
  const W = weekOf(weekOffset);
  if (W.data.done[key]) delete W.data.done[key]; else { W.data.done[key] = true; delete W.data.skipped[key]; }
  W.data = { ...W.data, done: { ...W.data.done }, skipped: { ...W.data.skipped } };
  await saveWeek(W); renderWeek();
}

/* ---------- Blatt: Einheit / Aktivität ---------- */
function openSheet(html) { $('shBody').innerHTML = html; $('sheet').hidden = false; const f = $('shBody').querySelector('input,button'); if (f) f.focus(); }
const closeSheet = () => { $('sheet').hidden = true; };
function sessionSheet(date, sid) {
  const W = weekOf(weekOffset), s = sessionAt(W, date, sid); if (!s) return;
  const key = date + '|' + sid, c = s.circuit && circuit(s.circuit), sk = W.data.skipped[key];
  const d = new Date(date + 'T12:00:00');
  openSheet(`<p>${DAYS[(d.getDay() + 6) % 7]}, ${d.getDate()}.${d.getMonth() + 1}. · ${esc(CAT[s.cat] || '')}</p>
    <h3 id="shT">${esc(s.title)}</h3>
    ${s.detail ? `<p>${esc(s.detail)}</p>` : ''}
    ${c ? `<p>${esc(c.data.name)}: ${c.data.work}/${c.data.rest} s, ${fmtDur(totalSecs(c.data, s.rounds))}</p><ol class="exlist">${c.data.exercises.map(e => `<li>${esc(e.name)}</li>`).join('')}</ol>` : ''}
    ${s.cat === 'frei' ? '' : `${c ? `<button class="btn" data-a="run">${PLAY} Timer starten</button>` : ''}
    <button class="btn ${c ? 'ghost' : ''}" data-a="done">${W.data.done[key] ? 'Doch nicht erledigt' : 'Erledigt'}</button>
    ${sk ? `<button class="btn ghost" data-a="unskip">Nicht mehr ausgefallen</button>` : `<label class="f"><input type="text" id="shWhy" maxlength="80" placeholder="Grund, z. B. Wanderung" aria-label="Grund für den Ausfall"></label><button class="btn ghost" data-a="skip">Als ausgefallen markieren</button>`}`}
    <button class="btn ghost" data-a="close">Schließen</button>`);
  $('shBody').onclick = async e => {
    const a = e.target.closest('[data-a]'); if (!a) return;
    const W2 = weekOf(weekOffset);
    W2.data = { ...W2.data, done: { ...W2.data.done }, skipped: { ...W2.data.skipped } };
    if (a.dataset.a === 'run') { closeSheet(); startRun(s.circuit, { rounds: s.rounds, date, sid, title: s.title }); return; }
    if (a.dataset.a === 'done') { if (W2.data.done[key]) delete W2.data.done[key]; else { W2.data.done[key] = true; delete W2.data.skipped[key]; } }
    if (a.dataset.a === 'skip') { W2.data.skipped[key] = ($('shWhy').value || '').trim() || true; delete W2.data.done[key]; }
    if (a.dataset.a === 'unskip') delete W2.data.skipped[key];
    if (a.dataset.a !== 'close') { await saveWeek(W2); renderWeek(); }
    closeSheet();
  };
}
function extraSheet(date) {
  const quick = ['Beachvolleyball', 'Fußball', 'Wandern', 'Schwimmen', 'Basketball', 'Laufen', 'Radfahren'];
  openSheet(`<h3 id="shT">Zusätzliche Aktivität</h3><p>Zählt nicht in den Plan, steht aber in deiner Woche.</p>
    <div class="chips">${quick.map(q => `<button class="chip" data-q="${esc(q)}">${esc(q)}</button>`).join('')}</div>
    <input type="text" id="shX" maxlength="60" placeholder="Oder selbst eintragen" aria-label="Aktivität">
    <button class="btn" data-a="add">Eintragen</button><button class="btn ghost" data-a="close">Abbrechen</button>`);
  $('shBody').onclick = async e => {
    const q = e.target.closest('[data-q]'); if (q) { $('shX').value = q.dataset.q; return; }
    const a = e.target.closest('[data-a]'); if (!a) return;
    if (a.dataset.a === 'add') {
      const t = $('shX').value.trim(); if (!t) { $('shX').focus(); return; }
      const W = weekOf(weekOffset); W.data = { ...W.data, extra: [...(W.data.extra || []), { date, title: t }] };
      await saveWeek(W); renderWeek(); toast(t + ' eingetragen');
    }
    closeSheet();
  };
}

/* ---------- Plan ---------- */
function renderPlan() {
  const act = activePlan();
  $('plans').innerHTML = plans().map(p => `<button class="pl" aria-pressed="${act && p.id === act.id}" data-p="${esc(p.id)}"><small>${esc(p.data.tag || '')}${act && p.id === act.id ? ' · aktiv' : ''}</small><b>${esc(p.data.name)}</b></button>`).join('');
  $('why').innerHTML = act && act.data.why && act.data.why.length ? `<div class="why"><b>Warum so</b><ul>${act.data.why.map(w => `<li>${esc(w)}</li>`).join('')}</ul></div>` : '';
  $('planWeek').innerHTML = act ? `<div class="pw">${(act.data.days || []).map((list, i) => `<div class="r"><b>${DS[i]}</b><div class="pills">${list.map(s => `<span class="pill cat-${esc(s.cat)}">${esc(s.title)}</span>`).join('')}</div></div>`).join('')}</div>` : '';
  $('circuits').innerHTML = circuitsSorted().map(c => {
    const d = circuit(c.id).data;
    return `<details class="circ col-${esc(d.color || 'lime')}"><summary><span class="sw"></span><div><h3>${esc(d.name)}</h3><small>${d.work}/${d.rest} s · ${d.exercises.length || d.rounds + ' Intervalle'}${d.exercises.length ? ' Übungen' : ''} · ${fmtDur(totalSecs(d))}</small></div></summary>
      <div class="in">${d.note ? `<p>${esc(d.note)}</p>` : ''}${d.exercises.length ? `<ol class="exs">${d.exercises.map(e => `<li><span><b>${esc(e.name)}</b>${e.cue ? `<small>${esc(e.cue)}</small>` : ''}</span></li>`).join('')}</ol>` : ''}
      <button class="btn" data-c="${esc(c.id)}">${PLAY} Im Timer öffnen</button></div></details>`;
  }).join('');
}

/* ---------- Ernährung ---------- */
function renderFood() {
  const n = byKind('nutrition')[0];
  if (!n) { $('food').innerHTML = '<p class="hint">Noch keine Ernährungsdaten.</p>'; return; }
  const d = n.data;
  $('food').innerHTML = `${d.intro ? `<p class="intro">${esc(d.intro)}</p>` : ''}
    <div class="targets">${(d.targets || []).map(t => `<div class="tg"><small>${esc(t.label)}</small><b>${esc(t.value)}</b><span>${esc(t.note || '')}</span></div>`).join('')}</div>
    ${(d.sections || []).map(s => `<section class="fs"><h3>${esc(s.title)}</h3><ul>${(s.items || []).map(x => `<li>${esc(x)}</li>`).join('')}</ul></section>`).join('')}`;
}

/* ---------- Timer: Einstellungen ---------- */
const OPT_KEY = 'sport-timer';
let opt = { circuit: SportDefaults.ID.quick, beep: true, voice: false, vib: true, custom: {} };
try { opt = { ...opt, ...JSON.parse(localStorage.getItem(OPT_KEY) || '{}') }; } catch (e) {}
const saveOpt = () => localStorage.setItem(OPT_KEY, JSON.stringify(opt));
function cfg(id, rounds) {
  const c = circuit(id); if (!c) return null;
  const o = opt.custom[id] || {};
  return { ...c.data, work: o.work || c.data.work, rest: o.rest ?? c.data.rest, rounds: rounds || o.rounds || c.data.rounds };
}
function fmtDur(s) { const m = Math.floor(s / 60), r = Math.round(s % 60); return m ? m + ' min' + (r ? ' ' + r + ' s' : '') : r + ' s'; }
const clock = s => Math.floor(s / 60) + ':' + pad(Math.floor(s % 60));

// Ablauf: Vorbereitung, dann Übung/Pause. Zirkel: Übungen der Reihe nach, "rounds" Durchgänge mit längerer Pause dazwischen.
// Serie: jede Übung "rounds" mal am Stück.
function phases(d) {
  const ex = d.exercises && d.exercises.length ? d.exercises : null;
  const list = [];
  if (d.mode === 'serie' && ex) ex.forEach((e, ei) => { for (let r = 0; r < d.rounds; r++) list.push({ ex: e, label: e.name + ' · ' + (r + 1) + '/' + d.rounds, last: r === d.rounds - 1 }); });
  else if (ex) for (let r = 0; r < d.rounds; r++) ex.forEach((e, ei) => list.push({ ex: e, label: (d.rounds > 1 ? 'Runde ' + (r + 1) + '/' + d.rounds + ' · ' : 'Übung ') + (ei + 1) + '/' + ex.length, last: ei === ex.length - 1 && r < d.rounds - 1 }));
  else for (let r = 0; r < d.rounds; r++) list.push({ ex: { name: 'Übung' }, label: 'Intervall ' + (r + 1) + '/' + d.rounds });
  const out = [{ type: 'prep', dur: d.prep ?? 10, ex: list[0].ex, n: -1 }];
  list.forEach((w, i) => {
    out.push({ type: 'work', dur: d.work, ex: w.ex, label: w.label, n: i, of: list.length });
    if (i < list.length - 1) {
      const long = d.mode !== 'serie' && w.last && d.blockRest;
      const dur = long ? d.blockRest : d.rest;
      if (dur > 0) out.push({ type: 'rest', dur, next: list[i + 1].ex, n: i, long });
    }
  });
  return out;
}
const totalSecs = (d, rounds) => phases({ ...d, rounds: rounds || d.rounds }).reduce((a, p) => a + p.dur, 0);

function renderTimer() {
  const cs = circuitsSorted();
  if (!circuit(opt.circuit) && cs.length) opt.circuit = cs[0].id;
  $('tPick').innerHTML = cs.map(c => `<button class="chip" aria-pressed="${c.id === opt.circuit}" data-c="${esc(c.id)}">${esc(c.data.short || c.data.name)}</button>`).join('');
  const d = cfg(opt.circuit); if (!d) return;
  $('tWork').textContent = d.work + 's'; $('tRest').textContent = d.rest + 's'; $('tRounds').textContent = d.rounds;
  $('tRoundsL').textContent = d.mode === 'serie' ? 'Runden je Übung' : d.exercises.length ? 'Durchgänge' : 'Intervalle';
  $('tTotal').textContent = 'Gesamt ' + fmtDur(totalSecs(d)) + ' inkl. ' + (d.prep ?? 10) + ' s Vorlauf';
  $('tEx').innerHTML = d.exercises.map(e => `<li>${esc(e.name)}</li>`).join('');
  $('oBeep').checked = opt.beep; $('oVoice').checked = opt.voice; $('oVib').checked = opt.vib;
}

/* ---------- Timer: Töne ---------- */
// Kurze Töne als WAV-Dateien: Android behandelt Audio unter 5 s als kurzen Hinweis
// und senkt andere Musik (Spotify) nur kurz ab, statt sie anzuhalten.
function wav(notes, vol = 0.6) {
  const rate = 22050, parts = [];
  for (const [f, ms, gap] of notes) {
    const n = Math.round(rate * ms / 1000), g = Math.round(rate * (gap || 0) / 1000);
    for (let i = 0; i < n; i++) {
      const env = Math.min(1, i / 200, (n - i) / 400);
      parts.push(Math.sin(2 * Math.PI * f * i / rate) * env * vol);
    }
    for (let i = 0; i < g; i++) parts.push(0);
  }
  const buf = new ArrayBuffer(44 + parts.length * 2), v = new DataView(buf);
  const str = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF'); v.setUint32(4, 36 + parts.length * 2, true); str(8, 'WAVE'); str(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, parts.length * 2, true);
  parts.forEach((x, i) => v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, x)) * 32767, true));
  return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
}
const SND = {};
function sounds() {
  if (SND.tick) return;
  const mk = notes => { const a = new Audio(wav(notes)); a.preload = 'auto'; return a; };
  SND.tick = mk([[880, 120]]);
  SND.go = mk([[1320, 450]]);
  SND.rest = mk([[660, 160, 80], [520, 260]]);
  SND.end = mk([[880, 160, 60], [1100, 160, 60], [1320, 500]]);
}
function play(name) {
  if (!opt.beep) return;
  const a = SND[name]; if (!a) return;
  try { a.currentTime = 0; const p = a.play(); if (p && p.catch) p.catch(() => {}); } catch (e) {}
}
function vib(p) { if (opt.vib && navigator.vibrate) try { navigator.vibrate(p); } catch (e) {} }
function say(t) {
  if (!opt.voice || !window.speechSynthesis) return;
  try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t); u.lang = 'de-DE'; u.rate = 1.05; speechSynthesis.speak(u); } catch (e) {}
}

/* ---------- Timer: Ablauf ---------- */
let R = null, wake = null;
async function lockScreen() {
  try { if ('wakeLock' in navigator && document.visibilityState === 'visible') { wake = await navigator.wakeLock.request('screen'); } } catch (e) { wake = null; }
}
function releaseScreen() { try { wake && wake.release(); } catch (e) {} wake = null; }

function startRun(cid, ctx) {
  const d = cfg(cid, ctx && ctx.rounds); if (!d) return;
  sounds();
  // Im Klick freischalten, damit spätere Töne abgespielt werden dürfen
  for (const a of Object.values(SND)) { a.muted = true; const p = a.play(); if (p && p.then) p.then(() => { a.pause(); a.currentTime = 0; a.muted = false; }).catch(() => { a.muted = false; }); else a.muted = false; }
  const ph = phases(d);
  R = { d, ph, total: ph.reduce((a, p) => a + p.dur, 0), start: Date.now(), paused: 0, pausedAt: 0, idx: -1, beeped: '', ctx: ctx || null };
  $('rBar').innerHTML = ph.filter(p => p.type === 'work').map(() => '<i></i>').join('');
  $('rDone').hidden = true; $('run').hidden = false; $('rPause').textContent = 'Pause';
  document.body.style.overflow = 'hidden';
  lockScreen();
  clearInterval(R.iv); R.iv = setInterval(tick, 100); tick();
}
function elapsed() { return ((R.pausedAt || Date.now()) - R.start - R.paused) / 1000; }
function tick() {
  if (!R) return;
  let t = elapsed(), i = 0;
  if (t >= R.total) return finish();
  while (i < R.ph.length - 1 && t >= R.ph[i].dur) { t -= R.ph[i].dur; i++; }
  const p = R.ph[i], left = Math.ceil(p.dur - t);
  if (i !== R.idx) {
    R.idx = i; R.beeped = '';
    $('run').dataset.p = p.type;
    if (p.type === 'work') { play('go'); vib(400); }
    if (p.type === 'rest') { play('rest'); vib([150, 100, 150]); say('Pause. Als Nächstes: ' + p.next.name); }
    if (p.type === 'prep') say('Gleich geht es los mit ' + p.ex.name);
    $('rPhase').textContent = p.type === 'work' ? 'Los' : p.type === 'rest' ? (p.long ? 'Lange Pause' : 'Pause') : 'Bereit';
    const ex = p.type === 'rest' ? p.next : p.ex;
    $('rEx').textContent = p.type === 'rest' ? 'Gleich: ' + ex.name : ex.name;
    $('rCue').textContent = ex.cue || '';
    const nx = R.ph.slice(i + 1).find(q => q.type === 'work');
    $('rNext').textContent = p.type === 'work' && nx ? 'Danach: ' + nx.ex.name : '';
    $('rInfo').textContent = p.type === 'prep' ? R.d.short || R.d.name : (R.ph.find((q, j) => j >= i && q.type === 'work') || p).label || '';
    const done = p.type === 'work' ? p.n : p.type === 'rest' ? p.n + 1 : 0;
    [...$('rBar').children].forEach((el, j) => { el.className = j < done ? 'on' : j === done && p.type === 'work' ? 'now' : ''; });
  }
  if (left <= 3 && left >= 1 && R.beeped !== i + ':' + left && !R.pausedAt) { R.beeped = i + ':' + left; play('tick'); }
  $('rSecs').textContent = left;
  $('rLeft').textContent = 'Noch ' + clock(Math.max(0, R.total - elapsed()));
}
function finish() {
  clearInterval(R.iv); play('end'); vib([200, 100, 200, 100, 400]); say('Geschafft');
  $('rDoneT').textContent = clock(R.total);
  const c = R.ctx;
  $('rCheck').hidden = !(c && c.date && c.sid);
  $('rDone').hidden = false; releaseScreen();
  R.finished = true;
}
function stopRun() {
  if (R) clearInterval(R.iv);
  R = null; $('run').hidden = true; $('toast').hidden = true; document.body.style.overflow = ''; releaseScreen();
  try { window.speechSynthesis && speechSynthesis.cancel(); } catch (e) {}
}
$('rPause').addEventListener('click', () => {
  if (!R || R.finished) return;
  if (R.pausedAt) { R.paused += Date.now() - R.pausedAt; R.pausedAt = 0; $('rPause').textContent = 'Pause'; lockScreen(); }
  else { R.pausedAt = Date.now(); $('rPause').textContent = 'Weiter'; }
  tick();
});
$('rSkip').addEventListener('click', () => {
  if (!R || R.finished) return;
  let t = elapsed(), acc = 0;
  for (let i = 0; i < R.ph.length; i++) { acc += R.ph[i].dur; if (acc > t) { R.start -= (acc - t) * 1000; break; } }
  tick();
});
$('rStop').addEventListener('click', () => { if (!R || R.finished || confirmStop()) stopRun(); });
function confirmStop() { if (R.stopAsk && Date.now() - R.stopAsk < 2500) return true; R.stopAsk = Date.now(); toast('Nochmal tippen zum Beenden'); return false; }
$('rClose').addEventListener('click', stopRun);
$('rCheck').addEventListener('click', async () => {
  const c = R && R.ctx; stopRun(); if (!c) return;
  const W = weekOf(weekOffset), key = c.date + '|' + c.sid;
  W.data = { ...W.data, done: { ...W.data.done, [key]: true }, skipped: { ...W.data.skipped } }; delete W.data.skipped[key];
  await saveWeek(W); renderWeek(); toast(c.title + ' abgehakt');
});
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && R && !R.finished && !R.pausedAt) { lockScreen(); tick(); } });

/* ---------- Navigation ---------- */
const VIEWS = { woche: ['vWoche', 'Diese Woche'], plan: ['vPlan', 'Trainingsplan'], timer: ['vTimer', 'Timer'], essen: ['vEssen', 'Ernährung'] };
function view() { const h = location.hash.slice(1); return VIEWS[h] ? h : 'woche'; }
function render() {
  const v = view();
  for (const [k, [id]] of Object.entries(VIEWS)) $(id).hidden = k !== v;
  document.querySelectorAll('.tabs a').forEach(a => a.setAttribute('aria-current', a.dataset.v === v ? 'page' : 'false'));
  $('title').textContent = v === 'woche' && weekOffset !== 0 ? (weekOffset < 0 ? 'Rückblick' : 'Vorschau') : VIEWS[v][1];
  if (!loaded) return;
  if (v === 'woche') renderWeek(); else $('kicker').textContent = 'Sport';
  if (v === 'plan') renderPlan();
  if (v === 'timer') renderTimer();
  if (v === 'essen') renderFood();
}
window.addEventListener('hashchange', () => { render(); window.scrollTo(0, 0); });

$('wPrev').addEventListener('click', () => { weekOffset--; render(); });
$('wNext').addEventListener('click', () => { weekOffset++; render(); });
$('days').addEventListener('click', async e => {
  const c = e.target.closest('.chk[data-k]'); if (c) return toggle(c.dataset.k);
  const x = e.target.closest('.chk[data-x]');
  if (x) { const W = weekOf(weekOffset), ex = [...(W.data.extra || [])]; const [gone] = ex.splice(Number(x.dataset.x), 1); W.data = { ...W.data, extra: ex }; await saveWeek(W); renderWeek(); toast((gone ? gone.title : 'Aktivität') + ' entfernt'); return; }
  const r = e.target.closest('[data-run]');
  if (r) { const W = weekOf(weekOffset), s = sessionAt(W, r.dataset.d, r.dataset.run); if (s) startRun(s.circuit, { rounds: s.rounds, date: r.dataset.d, sid: s.id, title: s.title }); return; }
  const b = e.target.closest('.sbody[data-s]'); if (b) return sessionSheet(b.dataset.d, b.dataset.s);
  const a = e.target.closest('[data-add]'); if (a) extraSheet(a.dataset.add);
});
$('plans').addEventListener('click', async e => {
  const b = e.target.closest('[data-p]'); if (!b) return;
  const s = byId(SportDefaults.ID.settings) || { id: SportDefaults.ID.settings, kind: 'settings', data: {} };
  await save({ ...s, data: { ...s.data, activePlan: b.dataset.p } });
  renderPlan(); toast('Plan „' + (byId(b.dataset.p)?.data.name || '') + '“ ist aktiv');
});
$('circuits').addEventListener('click', e => { const b = e.target.closest('[data-c]'); if (b) { opt.circuit = b.dataset.c; saveOpt(); location.hash = 'timer'; } });
$('tPick').addEventListener('click', e => { const b = e.target.closest('[data-c]'); if (b) { opt.circuit = b.dataset.c; saveOpt(); renderTimer(); } });
document.querySelector('.steps').addEventListener('click', e => {
  const b = e.target.closest('button[data-k]'); if (!b) return;
  const d = cfg(opt.circuit), k = b.dataset.k, o = { ...(opt.custom[opt.circuit] || {}) };
  const lim = { work: [5, 300], rest: [0, 180], rounds: [1, 30] }[k];
  o[k] = Math.max(lim[0], Math.min(lim[1], d[k] + Number(b.dataset.d)));
  opt.custom = { ...opt.custom, [opt.circuit]: o }; saveOpt(); renderTimer();
});
for (const [id, k] of [['oBeep', 'beep'], ['oVoice', 'voice'], ['oVib', 'vib']]) $(id).addEventListener('change', e => { opt[k] = e.target.checked; saveOpt(); });
$('tStart').addEventListener('click', () => startRun(opt.circuit));
$('tTest').addEventListener('click', () => { sounds(); const b = opt.beep; opt.beep = true; play('go'); setTimeout(() => play('rest'), 700); opt.beep = b; vib(200); say('Test. Als Nächstes: Squat Jumps'); });
$('sheet').addEventListener('click', e => { if (e.target === $('sheet')) closeSheet(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('sheet').hidden) closeSheet(); });

Sync.on(s => { $('syncBtn').dataset.s = s.state; $('syncT').textContent = s.text; }, load);
window.addEventListener('online', () => Sync.now());
window.addEventListener('offline', () => Sync.now());
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && !R) Sync.now(); });
setInterval(() => { if (document.visibilityState === 'visible' && !R) Sync.now(); }, 120000);

(async () => {
  render();
  try { await seed(); await load(); } catch (e) { toast('Lokaler Speicher nicht verfügbar.'); }
  Sync.now();
  registerApp('../');
})();
}
