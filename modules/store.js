// Persistent user progress. IndexedDB first, localStorage fallback. Never touched by content updates.
import { dayKey } from './util.js';
const DB_NAME = 'cgl-ca-lab', STORE = 'kv', KEY = 'state', LS_KEY = 'cglca.state.v1', SCHEMA = 2;
let state = null, db = null, timer = null, listeners = [];

export const defaultState = () => ({
  schema: SCHEMA, created: Date.now(),
  settings: { theme: 'dark', quizLen: 5, difficulty: 'medium', hideFacts: false, lastMode: 'learn' },
  topics: {},               // id -> { s, t, last, doneAt, qc, qw, best, att, recent:[], bm, srs:{step,due,ease,lapses,reps,hist:[]}, notes }
  q: { log: [], mistakes: {}, seen: {} },
  flash: {},                // cardId -> { r, n, forgot, last }
  factBm: {},               // key -> { topic, text }
  pyq: { att: {}, bm: {}, flags: {}, tests: [] },
  xp: { total: 0, log: [] },
  streak: { days: {}, best: 0 },
  ach: {}, daily: { date: '', missions: [] }, monthly: {}, cat: {}, time: {}, boss: {}, games: { match: 0, image: 0, cloze: 0 },
});

function migrate(s) {
  const d = defaultState();
  for (const k of Object.keys(d)) if (!(k in s)) s[k] = d[k];
  for (const k of Object.keys(d.settings)) if (!(k in s.settings)) s.settings[k] = d.settings[k];
  for (const k of Object.keys(d.q)) if (!(k in s.q)) s.q[k] = d.q[k];
  for (const k of Object.keys(d.pyq)) if (!(k in s.pyq)) s.pyq[k] = d.pyq[k];
  s.schema = SCHEMA; return s;   // additive only: never deletes or resets progress
}
const idb = () => new Promise((res, rej) => {
  if (!('indexedDB' in window)) return rej(new Error('no idb'));
  const r = indexedDB.open(DB_NAME, 1);
  r.onupgradeneeded = () => r.result.createObjectStore(STORE);
  r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
});
const idbGet = (k) => new Promise((res, rej) => { const t = db.transaction(STORE).objectStore(STORE).get(k); t.onsuccess = () => res(t.result); t.onerror = () => rej(t.error); });
const idbSet = (k, v) => new Promise((res, rej) => { const t = db.transaction(STORE, 'readwrite').objectStore(STORE).put(v, k); t.onsuccess = () => res(); t.onerror = () => rej(t.error); });

export async function initStore() {
  let loaded = null;
  try { db = await idb(); loaded = await idbGet(KEY); } catch { db = null; }
  if (!loaded) { try { const raw = localStorage.getItem(LS_KEY); if (raw) loaded = JSON.parse(raw); } catch { /* ignore */ } }
  state = migrate(loaded || defaultState());
  if (!loaded) await flush();
  try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch { /* ignore */ }
  return state;
}
export const S = () => state;
export function onChange(fn) { listeners.push(fn); }
export function save() { clearTimeout(timer); timer = setTimeout(flush, 250); listeners.forEach((f) => f(state)); }
export async function flush() {
  const snap = state; if (!snap) return;
  try { if (db) await idbSet(KEY, snap); } catch { /* fall through */ }
  try { localStorage.setItem(LS_KEY, JSON.stringify(snap)); } catch { /* quota: IndexedDB copy remains */ }
}
window.addEventListener('beforeunload', () => { try { localStorage.setItem(LS_KEY, JSON.stringify(state)); } catch { /* ignore */ } flush(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });

export function T(id) { // topic progress record (created lazily)
  return state.topics[id] || (state.topics[id] = { s: 'new', t: 0, last: 0, doneAt: 0, qc: 0, qw: 0, best: 0, att: 0, recent: [], bm: false, srs: null, notes: '' });
}
export function exportJSON() { return JSON.stringify({ app: 'cgl-ca-lab', exported: new Date().toISOString(), state }, null, 1); }
export async function importJSON(text, mode = 'merge') {
  const o = JSON.parse(text); const inc = o.state || o; if (!inc || typeof inc !== 'object' || !inc.topics) throw new Error('Not a valid backup file');
  if (mode === 'replace') { state = migrate(inc); }
  else { // merge: keep whichever record has more activity; never lose existing progress
    for (const [id, r] of Object.entries(inc.topics)) { const cur = state.topics[id]; if (!cur || (r.att || 0) + (r.doneAt ? 1 : 0) > (cur.att || 0) + (cur.doneAt ? 1 : 0)) state.topics[id] = r; }
    state.xp.total = Math.max(state.xp.total, inc.xp?.total || 0);
    Object.assign(state.ach, inc.ach || {}); Object.assign(state.monthly, inc.monthly || {});
    for (const [k, v] of Object.entries(inc.streak?.days || {})) state.streak.days[k] = Math.max(state.streak.days[k] || 0, v);
    Object.assign(state.flash, inc.flash || {}); Object.assign(state.factBm, inc.factBm || {});
    Object.assign(state.pyq.att, inc.pyq?.att || {}); Object.assign(state.pyq.bm, inc.pyq?.bm || {});
  }
  await flush(); save();
}
export function touchActivity(n = 1) { const k = dayKey(); state.streak.days[k] = (state.streak.days[k] || 0) + n; const s = currentStreak(); if (s > state.streak.best) state.streak.best = s; }
export function currentStreak() {
  let d = dayKey(), n = 0; const days = state.streak.days;
  if (!days[d]) { const y = new Date(); y.setDate(y.getDate() - 1); d = dayKey(y); if (!days[d]) return 0; }
  while (days[d]) { n++; const [yy, mm, dd] = d.split('-').map(Number); d = dayKey(new Date(yy, mm - 1, dd - 1)); }
  return n;
}
