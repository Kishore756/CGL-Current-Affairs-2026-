import { esc, toast, modal, shuffle, bar, pct } from '../util.js';
import { D, topic, catName, catIcon, monthLabel, topicsOfMonth } from '../data.js';
import { S, T, save, touchActivity } from '../store.js';
import { STATUS, setStatus, addXP, masteryScore, recentAcc, STAGES, checkAchievements } from '../progress.js';
import { topicRow } from './common.js';

const VER = { ok: ['Source-derived · not externally verified', ''], check: ['Needs verification', 'warn'], verified: ['Externally verified', 'ok'] };

export function topicView(root, id, q = {}) {
  const t = topic(id); if (!t) { root.innerHTML = '<div class="empty">Topic not found. It may have been renamed — try search.</div>'; return; }
  const r = T(id), mode = q.mode === 'revise' ? 'revise' : 'learn';
  if (r.s === 'new') { r.s = 'learning'; r.last = Date.now(); touchActivity(1); save(); } else { r.last = Date.now(); }
  const sibs = topicsOfMonth(t.m), idx = sibs.findIndex((x) => x.id === id), prev = sibs[idx - 1], next = sibs[idx + 1];
  const imgs = (t.img || []).map((i) => `<figure><img loading="lazy" src="assets/images/${i.f}" alt="${esc(t.t)}"><figcaption>${i.desc ? esc(i.desc) + ' · ' : ''}Extracted from ${esc(i.pdf)} p.${i.page}${i.cleaned ? ' · cleaned' : ''}</figcaption></figure>`).join('');
  const hide = S().settings.hideFacts;
  const ver = VER[t.ver?.status] || VER.ok;
  const st = r.s;
  const factsHtml = (t.facts || []).map((f, i) => `<li class="${hide ? 'hide' : ''}" data-f="${i}"><span>${esc(f)}</span> <button class="btn sm ghost" data-fbm="${i}" title="Bookmark fact" style="float:right;padding:0 6px">${S().factBm[id + ':' + i] ? '★' : '☆'}</button></li>`).join('');
  const learn = `
    ${t.story ? `<section class="sect"><h3><span class="n">1</span> The story — what happened? <span class="tag edu">Plain-English summary</span></h3><div class="reading"><p>${esc(t.story)}</p>${t.why ? `<p class="mut"><b>Why it matters:</b> ${esc(t.why)}</p>` : ''}</div>${imgs ? `<div class="gal" style="margin-top:12px">${imgs}</div>` : ''}</section>` : imgs ? `<section class="sect"><div class="gal">${imgs}</div></section>` : ''}
    ${t.bg ? `<section class="sect"><h3><span class="n">2</span> Understand the background <span class="tag edu">Educational explanation</span></h3><div class="reading"><p>${esc(t.bg)}</p></div></section>` : ''}
    ${(t.facts || []).length ? `<section class="sect"><h3><span class="n">3</span> SSC CGL exam facts <span class="tag src">Source-derived</span></h3><div class="row" style="margin-bottom:8px"><label class="small mut"><input type="checkbox" id="hidef" ${hide ? 'checked' : ''}> Recall mode — hide facts until tapped</label></div><ul class="facts">${factsHtml}</ul></section>` : ''}
    ${(t.static || []).length ? `<section class="sect"><h3><span class="n">4</span> Static GK connection <span class="tag edu">Educational explanation</span></h3><div class="sgk">${t.static.map((s) => `<div class="e"><b>${esc(s.about)}</b><ul>${(s.pts || []).map((p) => `<li>${esc(p)}</li>`).join('')}</ul></div>`).join('')}</div><p class="small dim" style="margin-top:8px">Standard reference facts supplied for context — not taken from your PDFs. Confirm against an official source before relying on them in exams.</p></section>` : ''}
    ${(t.mem || []).length ? `<section class="sect"><h3><span class="n">5</span> Remember this <span class="tag edu">Memory aid</span></h3><div class="mem">${t.mem.map((m) => `<div class="m">${esc(m)}</div>`).join('')}</div></section>` : ''}`;
  const rev = `
    ${(t.ones || []).length ? `<section class="sect"><h3><span class="n">6</span> Quick revision</h3><ul class="reading" style="padding-left:1.1rem">${t.ones.map((o) => `<li>${esc(o)}</li>`).join('')}</ul>${entBlock(t)}</section>` : ''}
    ${(t.flash || []).length ? `<section class="sect"><h3>🃏 Flashcards</h3><div id="deck"></div></section>` : ''}`;
  const pyqs = (t.pyq || []).map((p) => D.pyqById.get(p)).filter(Boolean);
  const srcBlock = `<section class="sect"><h3><span class="n">7</span> Sources &amp; verification</h3>
    <p><span class="chip ${ver[1]}">${ver[0]}</span> ${t.ver?.note ? `<span class="small mut">${esc(t.ver.note)}</span>` : ''}</p>
    <table class="t"><tr><th>Original PDF</th><th>Page</th><th>Type</th></tr>${(t.src || []).map((b) => `<tr><td>${esc(b.pdf)}<div class="small dim">${esc(b.label)}</div></td><td>${b.pages.join(', ')}</td><td><span class="tag src">Source-derived</span></td></tr>`).join('')}${(t.img || []).map((i) => `<tr><td>${esc(i.pdf)}<div class="small dim">Image ${esc(i.f.split('/').pop())}</div></td><td>${i.page}</td><td><span class="tag">${i.origin === 'extracted' ? 'Extracted image' : 'External image'}${i.cleaned ? ' · cleaned' : ' · uncleaned original'}</span></td></tr>`).join('')}</table>
    <p class="small dim">Verification date: ${esc(t.ver?.date || 'not yet verified externally')} · Last content update: ${esc(t.add || 'initial import')}</p>
    <details><summary>Full source notes (nothing omitted)</summary><div class="in">${(t.src || []).map((b) => `<h4>${esc(b.label)} · p.${b.pages.join(', ')}</h4>${b.heading ? `<p><b>${esc(b.heading)}</b></p>` : ''}${b.paras.map((p) => p.startsWith('## ') ? `<p><b>${esc(p.slice(3))}</b></p>` : `<p class="srcp">${esc(p)}</p>`).join('')}`).join('') || '<p class="mut">No source text.</p>'}</div></details>
    ${pyqs.length ? `<details open><summary>Seen in actual SSC CGL PYQs (${pyqs.length})</summary><div class="in">${pyqs.map((p) => `<p><b>${esc(p.q)}</b><br><span class="small mut">${esc(p.date)} · ${esc(p.shift)} — answer: ${esc(p.o[p.a])}</span></p>`).join('')}</div></details>` : ''}
  </section>`;
  root.innerHTML = `<div class="crumbs"><a href="#/months">Months</a> › <a href="#/month/${t.m}">${esc(monthLabel(t.m))}</a> › <a href="#/library/${t.c}">${esc(catName(t.c))}</a></div>
  <div class="topic-head"><div style="flex:1;min-width:260px"><h1>${esc(t.t)}</h1>
    <div class="row"><span class="chip">${catIcon(t.c)} ${esc(catName(t.c))}</span><span class="chip">${esc(monthLabel(t.m))}</span>${t.imp >= 3 ? '<span class="chip warn">★ high-yield</span>' : t.imp === 2 ? '<span class="chip info">good for SSC</span>' : ''}${pyqs.length ? '<span class="chip ok">seen in PYQ</span>' : ''}${st === 'mastered' || r.att ? `<span class="chip pri">Mastery ${masteryScore(id)}%</span>` : ''}</div></div>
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
  if ((t.flash || []).length) deck(root.querySelector('#deck'), t);
}
const bm = (id) => `<button class="btn sm ghost">${S().topics[id]?.bm ? '🔖 Bookmarked' : '🔖 Bookmark'}</button>`;
function entBlock(t) {
  const e = t.ent || {}; const parts = [['People', e.people], ['Organisations', e.orgs], ['Dates', e.dates]].filter(([, a]) => a && a.length);
  return parts.length ? `<div style="margin-top:14px">${parts.map(([n, a]) => `<div class="row" style="margin:4px 0"><span class="mut small" style="width:110px">${n}</span>${a.slice(0, 10).map((x) => `<span class="chip">${esc(x)}</span>`).join('')}</div>`).join('')}</div>` : '';
}
export function deck(el, t) {
  const cards = t.flash.map(([f, b], i) => ({ id: `${t.id}:f${i}`, f, b })); let i = 0, flipped = false;
  const draw = () => {
    const c = cards[i], rec = S().flash[c.id];
    el.innerHTML = `<div class="flip ${flipped ? 'on' : ''}" id="fl"><div class="wrap"><div class="face front"><span class="tag" style="margin-bottom:10px">Card ${i + 1}/${cards.length}</span>${esc(c.f)}<small class="mut" style="margin-top:12px">Tap to flip</small></div><div class="face back">${esc(c.b)}</div></div></div>
    <div class="row" style="justify-content:center;margin-top:12px">${flipped ? `<button class="btn ok" data-r="easy">Easy</button><button class="btn warn" data-r="hard">Difficult</button><button class="btn bad" data-r="forgot">Forgot</button>` : '<span class="mut small">Think of the answer first, then flip.</span>'}${rec ? `<span class="chip">last: ${rec.r}</span>` : ''}</div>`;
    el.querySelector('#fl').addEventListener('click', () => { flipped = !flipped; draw(); });
    el.querySelectorAll('[data-r]').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); rate(c, b.dataset.r); }));
  };
  const rate = (c, r) => { const s = S(), x = s.flash[c.id] || (s.flash[c.id] = { r, n: 0, forgot: 0, last: 0 }); x.r = r; x.n++; x.last = Date.now(); if (r === 'forgot') x.forgot++; if (r === 'easy') addXP(1, 'Flashcard recalled'); touchActivity(1); save(); checkAchievements(); flipped = false; i = (i + 1) % cards.length; draw(); };
  draw();
}
