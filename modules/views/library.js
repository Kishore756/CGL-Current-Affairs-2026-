import { esc, pct, bar, modal, toast } from '../util.js';
import { D, catName, catIcon, monthLabel, search } from '../data.js';
import { S, save } from '../store.js';
import { topicRow, statusCounts, st, pager, bindPager, catOptions, monthOptions } from './common.js';
import { STATUS } from '../progress.js';

export function libraryView(root, cat = '', q = {}) {
  const stf = q.st || '', mon = q.m || '', sort = q.sort || 'imp', page = +(q.page || 1), PER = 40, term = q.q || '';
  if (q.tab === 'collections') return collectionsView(root, q);
  let base = cat ? D.topics.filter((t) => t.c === cat) : D.topics;
  let list = base.filter((t) => (!stf || st(t.id) === stf) && (!mon || t.m === mon));
  if (term) { const hit = new Set(search(term, { cat, month: mon }).map((t) => t.id)); list = list.filter((t) => hit.has(t.id)); }
  const cmp = { imp: (a, b) => (b.imp || 1) - (a.imp || 1) || a.id.localeCompare(b.id), month: (a, b) => a.m.localeCompare(b.m) || a.id.localeCompare(b.id), az: (a, b) => a.t.localeCompare(b.t) }[sort];
  list = [...list].sort(cmp);
  const pg = list.slice((page - 1) * PER, page * PER), k = statusCounts(base);
  const counts = {}; D.topics.forEach((t) => (counts[t.c] = (counts[t.c] || 0) + 1));
  const link = (extra) => '#/library' + (cat ? '/' + cat : '') + '?' + new URLSearchParams({ st: stf, m: mon, sort, q: term, ...extra });
  root.innerHTML = `<h1>${cat ? catIcon(cat) + ' ' + esc(catName(cat)) : 'Topic Library'}</h1>
  <p class="mut">${cat ? `${k.total} topics · ${k.done} completed` : 'Every topic is stored once and shown here by category — the same topics appear in the month-wise view.'}</p>
  <div class="pill-row" style="margin:12px 0"><a class="pill ${!cat ? 'on' : ''}" href="#/library">All · ${D.topics.length}</a>${D.cats.filter((c) => counts[c.id]).map((c) => `<a class="pill ${cat === c.id ? 'on' : ''}" href="#/library/${c.id}">${c.icon} ${esc(c.name)} · ${counts[c.id]}</a>`).join('')}<a class="pill" href="#/library?tab=collections">📁 My collections</a></div>
  ${cat ? `<div class="card flat row" style="margin-bottom:12px"><div style="flex:1"><b>${esc(catName(cat))} Master Test</b><div class="mut small">${k.done === k.total ? 'Unlocked — you completed the whole category.' : `Draws from your ${k.done} completed topics (full test unlocks at 100%).`} Best: ${S().boss['cat:' + cat] ?? '—'}${S().boss['cat:' + cat] != null ? '%' : ''}</div></div><a class="btn pri ${k.done < 3 ? 'disabled' : ''}" ${k.done < 3 ? 'style="opacity:.5;pointer-events:none"' : ''} href="#/quiz/category/${cat}">Start test</a></div>` : ''}
  <div class="row" style="margin-bottom:12px"><input type="text" id="lq" placeholder="Filter within list…" value="${esc(term)}" style="min-width:200px"><select id="lm">${monthOptions(mon)}</select><select id="ls"><option value="">Any status</option>${Object.entries(STATUS).map(([a, b]) => `<option value="${a}" ${stf === a ? 'selected' : ''}>${b}</option>`).join('')}</select><select id="lo"><option value="imp" ${sort === 'imp' ? 'selected' : ''}>Sort: importance</option><option value="month" ${sort === 'month' ? 'selected' : ''}>Sort: month</option><option value="az" ${sort === 'az' ? 'selected' : ''}>Sort: A–Z</option></select><span class="mut small">${list.length} topics</span></div>
  <div class="tlist">${pg.map((t) => topicRow(t)).join('') || '<div class="empty">No topics match these filters.</div>'}</div>${pager(list.length, page, PER)}`;
  const go = (extra) => { location.hash = link(extra); };
  root.querySelector('#lm').addEventListener('change', (e) => go({ m: e.target.value, page: 1 }));
  root.querySelector('#ls').addEventListener('change', (e) => go({ st: e.target.value, page: 1 }));
  root.querySelector('#lo').addEventListener('change', (e) => go({ sort: e.target.value, page: 1 }));
  root.querySelector('#lq').addEventListener('keydown', (e) => { if (e.key === 'Enter') go({ q: e.target.value, page: 1 }); });
  bindPager(root, (p) => go({ page: p }));
}

function collectionsView(root, q) {
  const s = S(); s.collections = s.collections || {};
  const names = Object.keys(s.collections); const open = q.c || names[0];
  root.innerHTML = `<h1>📁 My collections</h1><p class="mut">Build your own groups of topics (e.g. “Revise before exam”, “Confusing appointments”). Add topics from any topic page.</p>
  <div class="row" style="margin:12px 0"><input type="text" id="nc" placeholder="New collection name"><button class="btn pri" id="mk">Create</button><a class="btn ghost" href="#/library">← Library</a></div>
  <div class="pill-row">${names.map((n) => `<a class="pill ${n === open ? 'on' : ''}" href="#/library?tab=collections&c=${encodeURIComponent(n)}">${esc(n)} · ${s.collections[n].length}</a>`).join('') || '<span class="mut">No collections yet.</span>'}</div>
  ${open && s.collections[open] ? `<div class="row" style="margin:14px 0"><h2 style="margin:0">${esc(open)}</h2><span class="sp"></span><button class="btn sm bad" id="del">Delete collection</button></div><div class="tlist">${s.collections[open].map((id) => D.byId.get(id)).filter(Boolean).map((t) => topicRow(t)).join('') || '<div class="empty">Empty.</div>'}</div>` : ''}`;
  root.querySelector('#mk').addEventListener('click', () => { const v = root.querySelector('#nc').value.trim(); if (!v) return; s.collections[v] = s.collections[v] || []; save(); location.hash = '#/library?tab=collections&c=' + encodeURIComponent(v); });
  root.querySelector('#del')?.addEventListener('click', () => { delete s.collections[open]; save(); location.hash = '#/library?tab=collections'; });
}
