// Content loading + indices. Content is read-only here; user progress lives in store.js.
import { esc } from './util.js';
export const D = { manifest: null, months: [], cats: [], topics: [], byId: new Map(), pyq: [], pyqById: new Map(), sources: [], updates: [], trends: null, ready: false };

async function j(url) { const r = await fetch(url, { cache: 'no-cache' }); if (!r.ok) throw new Error(`${url}: ${r.status}`); return r.json(); }

export async function loadAll(progress = () => {}) {
  const man = await j('data/manifest.json'); D.manifest = man; D.cats = man.cats; D.months = man.months;
  let done = 0; const total = man.months.length + 3;
  const tick = (msg) => progress(++done / total, msg);
  const parts = await Promise.all(man.months.map(async (m) => { const arr = await j(m.file); tick(`Loaded ${m.label}`); return arr; }));
  D.topics = parts.flat(); D.byId = new Map(D.topics.map((t) => [t.id, t]));
  for (const t of D.topics) for (const a of t.alias || []) if (!D.byId.has(a)) D.byId.set(a, t);   // ids of same-event topics folded into this one keep working
  for (const t of D.topics) {
    t._s = [t.t, t.story, t.bg, (t.facts || []).join(' '), (t.ones || []).join(' '), (t.src || []).map((b) => (b.heading || '') + ' ' + b.paras.join(' ')).join(' '), (t.ent?.people || []).join(' '), (t.ent?.orgs || []).join(' ')].join(' \n').toLowerCase();
    t._m = t.m; t._img = t.img && t.img[0] ? 'assets/images/' + t.img[0].f : null;
  }
  const [pyq, trends, updates] = await Promise.all([
    j(man.files.pyq).then((x) => { tick('Loaded PYQ bank'); return x; }),
    j(man.files.trends).catch(() => null).then((x) => { tick('Loaded exam trends'); return x; }),
    j(man.files.updates).catch(() => []).then((x) => { tick('Loaded update log'); return x; }),
  ]);
  D.pyq = pyq; D.pyqById = new Map(pyq.map((q) => [q.id, q])); D.trends = trends; D.updates = updates; D.ready = true;
}
export const catName = (id) => (D.cats.find((c) => c.id === id) || { name: id }).name;
export const catIcon = (id) => (D.cats.find((c) => c.id === id) || { icon: '•' }).icon;
export const monthMeta = (id) => D.months.find((m) => m.id === id);
export const monthLabel = (id) => (monthMeta(id) || { label: id }).label;
export const topicsOfMonth = (m) => D.topics.filter((t) => t.m === m);
export const topicsOfCat = (c) => D.topics.filter((t) => t.c === c);
export const topic = (id) => D.byId.get(id);
export const sourcesOf = (t) => (t.src || []).map((b) => ({ label: b.label, pdf: b.pdf, pages: b.pages }));

// ---------------- search ----------------
const STOP = new Set('the a an of in on at to for and or by with from is are was were be as it its this that'.split(' '));
export const tokenize = (q) => q.toLowerCase().split(/[^a-z0-9₹%.]+/).filter((w) => w && !STOP.has(w));
export function search(q, { cat = '', month = '', field = 'all', limit = 150 } = {}) {
  const toks = tokenize(q); if (!toks.length) return [];
  const out = [];
  for (const t of D.topics) {
    if (cat && t.c !== cat) continue; if (month && t.m !== month) continue;
    let hay = t._s, wTitle = t.t.toLowerCase();
    if (field === 'people') hay = (t.ent?.people || []).join(' ').toLowerCase();
    else if (field === 'orgs') hay = (t.ent?.orgs || []).join(' ').toLowerCase();
    else if (field === 'dates') hay = ((t.ent?.dates || []).join(' ') + ' ' + t.t).toLowerCase();
    else if (field === 'keywords') hay = (t.t + ' ' + (t.facts || []).join(' ')).toLowerCase();
    let score = 0, ok = true;
    for (const w of toks) {
      const inTitle = wTitle.includes(w), idx = hay.indexOf(w);
      if (idx < 0 && !inTitle) { ok = false; break; }
      score += (inTitle ? 6 : 0) + (idx >= 0 ? 2 + Math.min(3, (hay.split(w).length - 1) * 0.3) : 0);
    }
    if (ok) out.push([score + (t.imp || 1) * 0.4, t]);
  }
  out.sort((a, b) => b[0] - a[0]);
  return out.slice(0, limit).map((x) => x[1]);
}
export function snippet(t, q) {
  const w = tokenize(q)[0]; if (!w) return '';
  const all = [...(t.facts || []), ...(t.ones || []), ...(t.src || []).flatMap((b) => b.paras)];
  const hit = all.find((s) => s.toLowerCase().includes(w)); if (!hit) return '';
  const i = hit.toLowerCase().indexOf(w); const a = Math.max(0, i - 50), b = Math.min(hit.length, i + 110);
  return (a ? '…' : '') + esc(hit.slice(a, b)).replace(new RegExp('(' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'ig'), '<mark>$1</mark>') + (b < hit.length ? '…' : '');
}
