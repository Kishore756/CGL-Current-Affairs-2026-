import { esc, pct, bar } from '../util.js';
import { D, catName, catIcon, monthLabel } from '../data.js';
import { S } from '../store.js';
import { STATUS } from '../progress.js';

export const st = (id) => S().topics[id]?.s || 'new';
export const isDone = (id) => { const r = S().topics[id]; return !!(r && r.doneAt); };
export function topicRow(t, { month = true, extra = '' } = {}) {
  const s = st(t.id), r = S().topics[t.id];
  return `<a class="titem" href="#/topic/${t.id}">
    ${t._img ? `<img class="thumb" loading="lazy" src="${t._img}" alt="">` : `<span class="thumb" style="display:grid;place-items:center;font-size:1.3rem">${catIcon(t.c)}</span>`}
    <div style="min-width:0;flex:1"><div class="tt">${esc(t.t)}</div>
    <div class="ts">${esc(catName(t.c))}${month ? ' · ' + esc(monthLabel(t.m)) : ''}${t.imp >= 3 ? ' · <span style="color:var(--warn)">★ High priority</span>' : ''}${t.pyq?.length ? ' · <span style="color:var(--ok)">seen in PYQ</span>' : ''}${extra}</div></div>
    ${r?.bm ? '<span title="Bookmarked">🔖</span>' : ''}<span class="chip" title="Status"><i class="dot ${s}"></i>${STATUS[s]}</span></a>`;
}
export function statusCounts(list) {
  const c = { new: 0, learning: 0, completed: 0, revision: 0, mastered: 0 };
  for (const t of list) c[st(t.id)]++;
  return { ...c, done: c.completed + c.mastered + c.revision, total: list.length };
}
export function progressRing(p, label) { return `<div class="ring" style="--p:${p}" data-t="${label ?? p + '%'}"></div>`; }
export function empty(msg, cta = '') { return `<div class="empty">${msg}${cta ? `<div style="margin-top:12px">${cta}</div>` : ''}</div>`; }
export function pager(total, page, per, base) {
  const pages = Math.ceil(total / per); if (pages <= 1) return '';
  return `<div class="row" style="justify-content:center;margin:16px 0"><button class="btn sm" data-pg="${page - 1}" ${page <= 1 ? 'disabled' : ''}>← Prev</button><span class="mut small">Page ${page} of ${pages}</span><button class="btn sm" data-pg="${page + 1}" ${page >= pages ? 'disabled' : ''}>Next →</button></div>`;
}
export function bindPager(root, fn) { root.querySelectorAll('[data-pg]').forEach((b) => b.addEventListener('click', () => fn(+b.dataset.pg))); }
export const catOptions = (sel = '') => `<option value="">All categories</option>` + D.cats.map((c) => `<option value="${c.id}" ${sel === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('');
export const monthOptions = (sel = '') => `<option value="">All months</option>` + D.months.map((m) => `<option value="${m.id}" ${sel === m.id ? 'selected' : ''}>${esc(m.label)}</option>`).join('');
export const bookmarkBtn = (id) => `<button class="btn sm ghost" data-bm="${id}">${S().topics[id]?.bm ? '🔖 Bookmarked' : '🔖 Bookmark'}</button>`;
