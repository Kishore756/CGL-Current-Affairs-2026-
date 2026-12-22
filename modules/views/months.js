import { esc, pct, bar, sparkline, modal, toast, fmtDate } from '../util.js';
import { D, catName, catIcon, monthMeta, monthLabel } from '../data.js';
import { S, T } from '../store.js';
import { topicRow, statusCounts, st, pager, bindPager, catOptions } from './common.js';
import { STATUS } from '../progress.js';

export function monthsView(root) {
  root.innerHTML = `<h1>Month-wise Current Affairs</h1><p class="mut">Learn sequentially month by month, or jump to any topic. New months appear here automatically when their data is added.</p>
  <div class="grid g3" style="margin-top:16px">${D.months.map((m) => {
    const ts = D.topics.filter((t) => t.m === m.id), k = statusCounts(ts), mo = S().monthly[m.id];
    const dist = {}; ts.forEach((t) => (dist[t.c] = (dist[t.c] || 0) + 1));
    const top = Object.entries(dist).sort((a, b) => b[1] - a[1]).slice(0, 4);
    return `<a class="card" href="#/month/${m.id}" style="color:inherit;text-decoration:none"><div class="row"><h2 style="margin:0">${esc(m.label)}</h2><span class="sp"></span>${ts.length ? `<span class="chip">${ts.length} topics</span>` : '<span class="chip warn">No content yet</span>'}</div>
    ${ts.length ? `${bar(pct(k.done, k.total), 'ok')}<div class="row small mut" style="margin:6px 0"><span>✓ ${k.done} done</span><span>• ${k.total - k.done} pending</span><span>★ ${k.mastered} mastered</span></div>
    <div class="pill-row">${top.map(([c, n]) => `<span class="chip">${catIcon(c)} ${esc(catName(c).split(' ')[0])} ${n}</span>`).join('')}</div>
    <div class="small mut" style="margin-top:8px">${mo ? `Monthly test best: <b>${mo.best}%</b>` : 'Monthly test not attempted'}</div>` : '<p class="mut small">Add this month’s PDFs with the update workflow (see Settings → Update guide).</p>'}</a>`;
  }).join('')}</div>`;
}

export function monthView(root, id, q = {}) {
  const m = monthMeta(id); if (!m) { root.innerHTML = '<div class="empty">Unknown month.</div>'; return; }
  const all = D.topics.filter((t) => t.m === id), k = statusCounts(all), mo = S().monthly[id];
  const tab = q.tab || 'topics', cat = q.cat || '', stf = q.st || '', page = +(q.page || 1), PER = 40;
  let list = all.filter((t) => (!cat || t.c === cat) && (!stf || st(t.id) === stf));
  const dist = {}; all.forEach((t) => (dist[t.c] = (dist[t.c] || 0) + 1));
  const first = all.find((t) => st(t.id) === 'new' || st(t.id) === 'learning');
  const bossOpen = id === 'ref' ? true : (new Date() >= new Date(+id.slice(0, 4), +id.slice(5, 7), 1) || pct(k.done, k.total) >= 60);
  const nav = (t, label) => `<a class="pill ${tab === t ? 'on' : ''}" href="#/month/${id}?tab=${t}">${label}</a>`;
  let body = '';
  if (!all.length) body = '<div class="empty">No topics for this month yet. Add the PDFs using the incremental update workflow — existing months and your progress stay untouched.</div>';
  else if (tab === 'topics') {
    const pg = list.slice((page - 1) * PER, page * PER);
    body = `<div class="row" style="margin:14px 0"><select id="f-cat">${catOptions(cat)}</select><select id="f-st"><option value="">Any status</option>${Object.entries(STATUS).map(([a, b]) => `<option value="${a}" ${stf === a ? 'selected' : ''}>${b}</option>`).join('')}</select><span class="mut small">${list.length} topics</span></div>
    <div class="pill-row" style="margin-bottom:12px">${Object.entries(dist).sort((a, b) => b[1] - a[1]).map(([c, n]) => `<a class="pill ${cat === c ? 'on' : ''}" href="#/month/${id}?cat=${cat === c ? '' : c}">${catIcon(c)} ${esc(catName(c))} · ${n}</a>`).join('')}</div>
    <div class="tlist">${pg.map((t) => topicRow(t, { month: false })).join('') || '<div class="empty">No topics match.</div>'}</div>${pager(list.length, page, PER)}`;
  } else if (tab === 'notes') {
    const byCat = {}; all.filter((t) => (t.imp || 1) >= 2 && (t.ones || []).length).forEach((t) => (byCat[t.c] = byCat[t.c] || []).push(t));
    body = `<p class="mut">Compact revision notes for ${esc(m.label)}: the key one-liners of every high-yield (★★ and above) topic, grouped by category.</p>` +
      Object.entries(byCat).map(([c, ts]) => `<details><summary>${catIcon(c)} ${esc(catName(c))} <span class="chip">${ts.length}</span></summary><div class="in">${ts.map((t) => `<p><a href="#/topic/${t.id}"><b>${esc(t.t)}</b></a></p><ul>${t.ones.slice(0, 3).map((o) => `<li class="small">${esc(o)}</li>`).join('')}</ul>`).join('')}</div></details>`).join('');
  } else if (tab === 'perf') {
    body = `<div class="grid g3"><div class="card"><div class="stat"><b>${mo ? mo.best + '%' : '—'}</b><span>Best monthly test score</span></div></div><div class="card"><div class="stat"><b>${mo ? mo.tries.length : 0}</b><span>Attempts</span></div></div><div class="card"><div class="stat"><b>${mo?.tries.length ? mo.tries[mo.tries.length - 1].p + '%' : '—'}</b><span>Latest</span></div></div></div>
    <div class="card" style="margin-top:14px"><h3>Score trend</h3>${sparkline((mo?.tries || []).map((t) => t.p))}</div>
    <div class="card" style="margin-top:14px"><h3>Category coverage</h3><table class="t"><tr><th>Category</th><th>Topics</th><th>Done</th></tr>${Object.entries(dist).map(([c, n]) => `<tr><td>${esc(catName(c))}</td><td>${n}</td><td>${all.filter((t) => t.c === c && ['completed', 'mastered', 'revision'].includes(st(t.id))).length}</td></tr>`).join('')}</table></div>`;
  }
  root.innerHTML = `<div class="crumbs"><a href="#/months">Months</a> › ${esc(m.label)}</div>
  <div class="row" style="align-items:flex-end"><div><h1>${esc(m.label)}</h1><div class="mut">${all.length} topics · ${k.done} completed · ${all.length - k.done} pending · ${k.mastered} mastered</div></div><span class="sp"></span>
    ${first ? `<a class="btn pri" href="#/topic/${first.id}">▶ ${k.done ? 'Continue' : 'Start'} sequentially</a>` : ''}
    <button class="btn" id="boss" ${all.length && bossOpen ? '' : 'disabled'}>⚔ ${id === 'ref' ? 'Reference test' : 'Monthly Boss Battle'}</button></div>
  ${bar(pct(k.done, k.total), 'ok')}
  <div class="pill-row" style="margin:14px 0">${nav('topics', 'Topics')}${nav('notes', 'Monthly revision notes')}${nav('perf', 'Performance')}</div>
  ${body}`;
  const sel = (id2, key) => root.querySelector(id2)?.addEventListener('change', (e) => { const p = new URLSearchParams({ tab: 'topics', cat, st: stf, [key]: e.target.value }); location.hash = `#/month/${id}?${p}`; });
  sel('#f-cat', 'cat'); sel('#f-st', 'st'); bindPager(root, (p) => { location.hash = `#/month/${id}?${new URLSearchParams({ tab: 'topics', cat, st: stf, page: p })}`; });
  root.querySelector('#boss')?.addEventListener('click', () => {
    const mm = modal(`<h2>${esc(m.label)} — Test</h2><p class="mut">A mixed test: direct facts, Static-GK links and statement-style questions drawn from this month's topics.</p>
    <div class="row"><label>Questions <select id="b-n"><option>15</option><option selected>25</option><option>40</option></select></label><label>Difficulty <select id="b-d"><option value="easy">Easy</option><option value="medium" selected>Medium</option><option value="hard">Hard (weak + advanced)</option></select></label><label><input type="checkbox" id="b-t"> Timed</label></div>
    <div class="row" style="justify-content:flex-end;margin-top:16px"><button class="btn ghost" data-close>Cancel</button><button class="btn pri" id="b-go">Start</button></div>`);
    mm.el.querySelector('#b-go').addEventListener('click', () => { const n = mm.el.querySelector('#b-n').value, d = mm.el.querySelector('#b-d').value, t = mm.el.querySelector('#b-t').checked; mm.close(); location.hash = `#/quiz/month/${id}?n=${n}&d=${d}&timed=${t ? 1 : 0}`; });
  });
}
