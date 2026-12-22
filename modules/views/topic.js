import { esc, toast, modal, shuffle, bar, pct } from '../util.js';
import { D, topic, catName, catIcon, monthLabel, topicsOfMonth } from '../data.js';
import { S, T, save, touchActivity } from '../store.js';
import { STATUS, setStatus, addXP, masteryScore, recentAcc, STAGES, checkAchievements } from '../progress.js';
import { topicRow } from './common.js';
import { flashDeck } from './flashdeck.js';


export function topicView(root, id, q = {}) {
  const t = topic(id); if (!t) { root.innerHTML = '<div class="empty">Topic not found. It may have been renamed — try search.</div>'; return; }
  const r = T(id), mode = q.mode === 'revise' ? 'revise' : 'learn';
  if (r.s === 'new') { r.s = 'learning'; r.last = Date.now(); touchActivity(1); save(); } else { r.last = Date.now(); }
  const sibs = topicsOfMonth(t.m), idx = sibs.findIndex((x) => x.id === id), prev = sibs[idx - 1], next = sibs[idx + 1];
  const imgs = (t.img || []).slice(0, 1).map((i) => `<figure><img loading="lazy" src="assets/images/${i.f}" alt="${esc(t.t)}"></figure>`).join('');
  const hide = S().settings.hideFacts;
  const st = r.s;
  const factsHtml = (t.facts || []).map((f, i) => `<li class="${hide ? 'hide' : ''}" data-f="${i}"><span>${esc(f)}</span> <button class="btn sm ghost" data-fbm="${i}" title="Bookmark fact" style="float:right;padding:0 6px">${S().factBm[id + ':' + i] ? '★' : '☆'}</button></li>`).join('');
  const learn = `
    ${t.story ? `<section class="sect"><h3><span class="n">1</span> The story — what happened?</h3><div class="reading"><p>${esc(t.story)}</p>${t.why ? `<p class="mut"><b>Why it matters:</b> ${esc(t.why)}</p>` : ''}</div>${imgs ? `<div class="gal" style="margin-top:12px">${imgs}</div>` : ''}</section>` : imgs ? `<section class="sect"><div class="gal">${imgs}</div></section>` : ''}
    ${t.bg ? `<section class="sect"><h3><span class="n">2</span> Understand the background</h3><div class="reading"><p>${esc(t.bg)}</p></div></section>` : ''}
    ${(t.facts || []).length ? `<section class="sect"><h3><span class="n">3</span> SSC CGL exam facts</h3><div class="row" style="margin-bottom:8px"><label class="small mut"><input type="checkbox" id="hidef" ${hide ? 'checked' : ''}> Recall mode — hide facts until tapped</label></div><ul class="facts">${factsHtml}</ul></section>` : ''}
    ${(t.static || []).length ? `<section class="sect"><h3><span class="n">4</span> Static GK connection</h3><div class="sgk">${t.static.map((s) => `<div class="e"><b>${esc(s.about)}</b><ul>${(s.pts || []).map((p) => `<li>${esc(p)}</li>`).join('')}</ul></div>`).join('')}</div></section>` : ''}
    ${(t.mem || []).length ? `<section class="sect"><h3><span class="n">5</span> Remember this</h3><div class="mem">${t.mem.map((m) => `<div class="m">${esc(m)}</div>`).join('')}</div></section>` : ''}`;
  const rev = `
    ${(t.ones || []).length ? `<section class="sect"><h3><span class="n">6</span> Quick revision</h3><ul class="reading" style="padding-left:1.1rem">${t.ones.map((o) => `<li>${esc(o)}</li>`).join('')}</ul>${entBlock(t)}</section>` : ''}
    ${(t.flash || []).length ? `<section class="sect"><h3>🃏 Flashcards</h3><div id="deck"></div></section>` : ''}`;
  const pyqs = (t.pyq || []).map((p) => D.pyqById.get(p)).filter(Boolean);
  const flagged = t.ver?.status === 'check';
  const pyqBox = pyqs.length ? `<details open><summary>Asked in actual SSC CGL PYQs (${pyqs.length})</summary><div class="in">${pyqs.map((p) => `<p><b>${esc(p.q)}</b><br><span class="small mut">${esc(p.date)} · ${esc(p.sh)} — answer: ${esc(p.o[p.a])}</span></p>`).join('')}</div></details>` : '';
  // The PDFs are the base of every topic, so sources are not repeated on each page; we only speak up when something needs a second look.
  const srcBlock = `${flagged ? `<section class="sect verify"><h3>⚠ Needs verification</h3><p>${esc(t.ver.note || 'The source material for this item looks inconsistent.')}</p><details><summary>What the PDF says</summary><div class="in">${(t.src || []).map((b) => `<h4>${esc(b.label)} · p.${b.pages.join(', ')}</h4>${b.paras.map((p) => p.startsWith('## ') ? `<p><b>${esc(p.slice(3))}</b></p>` : `<p class="srcp">${esc(p)}</p>`).join('')}`).join('')}</div></details></section>` : ''}${pyqBox}`;
  root.innerHTML = `<div class="crumbs"><a href="#/months">Months</a> › <a href="#/month/${t.m}">${esc(monthLabel(t.m))}</a> › <a href="#/library/${t.c}">${esc(catName(t.c))}</a></div>
  <div class="topic-head"><div style="flex:1;min-width:260px"><h1>${esc(t.t)}</h1>
    <div class="row"><span class="chip">${catIcon(t.c)} ${esc(catName(t.c))}</span><span class="chip">${esc(monthLabel(t.m))}</span><span class="chip ${t.imp >= 3 ? 'warn' : t.imp === 2 ? 'info' : ''}" title="${esc(t.prw || '')}">${t.imp >= 3 ? '★ High priority' : t.imp === 2 ? 'Medium priority' : 'Low priority'}</span>${pyqs.length ? '<span class="chip ok">seen in PYQ</span>' : ''}${st === 'mastered' || r.att ? `<span class="chip pri">Mastery ${masteryScore(id)}%</span>` : ''}</div>${t.prw ? `<p class="small dim" style="margin:6px 0 0">Why ${t.imp >= 3 ? 'high' : t.imp === 2 ? 'medium' : 'low'} priority: ${esc(t.prw)}.</p>` : ''}</div>
    <div class="mode-sw"><button data-mode="learn" class="${mode === 'learn' ? 'on' : ''}">Learn</button><button data-mode="revise" class="${mode === 'revise' ? 'on' : ''}">Revision</button></div></div>
  <div class="row" style="margin:14px 0"><span class="mut small">Status</span><div class="pill-row" id="stat">${Object.entries(STATUS).map(([k, v]) => `<button class="pill ${st === k ? 'on' : ''}" data-st="${k}">${v}</button>`).join('')}</div><span class="sp"></span><span id="bmw">${bm(id)}</span><button class="btn sm ghost" id="addc">📁 Collection</button></div>
  ${mode === 'learn' ? learn + rev + srcBlock : rev + `<section class="sect"><h3><span class="n">3</span> Key facts</h3><ul class="facts">${factsHtml}</ul></section>${(t.static || []).length ? `<section class="sect"><h3>Static GK</h3><div class="sgk">${t.static.map((s) => `<div class="e"><b>${esc(s.about)}</b><ul>${(s.pts || []).map((p) => `<li>${esc(p)}</li>`).join('')}</ul></div>`).join('')}</div></section>` : ''}${(t.mem || []).length ? `<section class="sect"><h3>Remember</h3><div class="mem">${t.mem.map((m) => `<div class="m">${esc(m)}</div>`).join('')}</div></section>` : ''}${imgs ? `<div class="gal">${imgs}</div>` : ''}` + srcBlock}
  <div class="stickybar"><button class="btn ok" id="done">${r.doneAt ? '✓ Completed' : '✓ Mark as completed'}</button><a class="btn pri" href="#/quiz/topic/${id}">📝 Topic quiz (${(t.quiz || []).length + (t.mcq || []).length} Qs)</a>${prev ? `<a class="btn ghost" href="#/topic/${prev.id}">← Prev</a>` : ''}${next ? `<a class="btn ghost" href="#/topic/${next.id}">Next in ${esc(monthLabel(t.m))} →</a>` : ''}</div>`;

  root.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => { location.hash = `#/topic/${id}?mode=${b.dataset.mode}`; }));
  root.querySelectorAll('[data-st]').forEach((b) => b.addEventListener('click', () => { if (setStatus(id, b.dataset.st)) topicView(root, id, q); }));
  root.querySelector('#done').addEventListener('click', () => { if (!r.doneAt) { setStatus(id, 'completed'); toast('Completed! Revision is scheduled — now test yourself with the topic quiz.'); } topicView(root, id, q); });
  root.querySelector('#bmw').addEventListener('click', () => { r.bm = !r.bm; save(); root.querySelector('#bmw').innerHTML = bm(id); });
  root.querySelector('#hidef')?.addEventListener('change', (e) => { S().settings.hideFacts = e.target.checked; save(); topicView(root, id, q); });
  root.querySelectorAll('.facts li.hide').forEach((li) => li.addEventListener('click', () => li.classList.remove('hide')));
  root.querySelectorAll('[data-fbm]').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); const k = id + ':' + b.dataset.fbm; if (S().factBm[k]) delete S().factBm[k]; else S().factBm[k] = { topic: id, text: t.facts[+b.dataset.fbm] }; save(); b.textContent = S().factBm[k] ? '★' : '☆'; }));
  root.querySelector('#addc').addEventListener('click', () => {
    const s = S(); s.collections = s.collections || {}; const names = Object.keys(s.collections);
    const m = modal(`<h3>Add to collection</h3><div class="pill-row">${names.map((n) => `<button class="pill" data-n="${esc(n)}">${esc(n)} ${s.collections[n].includes(id) ? '✓' : ''}</button>`).join('') || '<span class="mut">No collections yet.</span>'}</div><div class="row" style="margin-top:12px"><input type="text" id="cn" placeholder="New collection"><button class="btn pri" id="cm">Add</button></div>`);
    const add = (n) => { s.collections[n] = s.collections[n] || []; if (!s.collections[n].includes(id)) s.collections[n].push(id); save(); toast(`Added to “${n}”`); m.close(); };
    m.el.querySelectorAll('[data-n]').forEach((b) => b.addEventListener('click', () => add(b.dataset.n)));
    m.el.querySelector('#cm').addEventListener('click', () => { const v = m.el.querySelector('#cn').value.trim(); if (v) add(v); });
  });
  if ((t.flash || []).length) flashDeck(root.querySelector('#deck'), t);
}
const bm = (id) => `<button class="btn sm ghost">${S().topics[id]?.bm ? '🔖 Bookmarked' : '🔖 Bookmark'}</button>`;
function entBlock(t) {
  const e = t.ent || {}; const parts = [['People', e.people], ['Organisations', e.orgs], ['Dates', e.dates]].filter(([, a]) => a && a.length);
  return parts.length ? `<div style="margin-top:14px">${parts.map(([n, a]) => `<div class="row" style="margin:4px 0"><span class="mut small" style="width:110px">${n}</span>${a.slice(0, 10).map((x) => `<span class="chip">${esc(x)}</span>`).join('')}</div>`).join('')}</div>` : '';
}
