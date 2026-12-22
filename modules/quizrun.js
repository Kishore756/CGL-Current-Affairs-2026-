// Quiz runner + question builders (Level 1-4 quizzes). Generated/book questions are never labelled as PYQs.
import { esc, shuffle, sample, uniq, mmss, pct, toast } from './util.js';
import { D, topic, catName, monthLabel } from './data.js';
import { S, T } from './store.js';
import { recordAnswer, finishQuiz, recentAcc } from './progress.js';

// ---------- builders ----------
export function topicQuestions(t) {
  const qs = (t.quiz || []).map((q, i) => ({ id: `${t.id}#q${i}`, topicId: t.id, cat: t.c, q: q.q, o: q.o, a: q.a, e: q.e, kind: 'practice', d: diffOf(q) }));
  (t.mcq || []).forEach((m, i) => {
    if (m.a == null) return;
    qs.push({ id: `${t.id}#s${i}`, topicId: t.id, cat: t.c, q: m.q, o: m.o, a: m.a, e: `Correct answer: ${m.o[m.a]}. ${(t.facts || [])[0] ? 'Key fact: ' + t.facts[0] : ''}`, kind: 'book', d: 1 });
  });
  return qs;
}
const diffOf = (q) => (/statement|which of the following|correct pair|incorrect/i.test(q.q) ? 3 : /ministry|headquarter|established|article|founded/i.test(q.q) ? 2 : 1);
export const level1 = (t, n = 5) => { const all = topicQuestions(t); const book = all.filter((x) => x.kind === 'book').slice(0, 1), pr = all.filter((x) => x.kind === 'practice'); return shuffle([...pr.slice(0, n - book.length), ...book]).slice(0, n); };
export function completedTopics() {
  return Object.entries(S().topics).filter(([id, r]) => r.doneAt && topic(id)).sort((a, b) => a[1].doneAt - b[1].doneAt).map(([id]) => topic(id));
}
export function cumulativeGroups() {
  const done = completedTopics(), groups = [], cd = S().cumDone || (S().cumDone = {});
  for (let i = 0; i + 5 <= done.length; i += 5) { const ts = done.slice(i, i + 5); const key = ts.map((t) => t.id).join('|'); groups.push({ n: i / 5 + 1, topics: ts, key, done: !!cd[key] }); }
  return groups;
}
export function cumulativeQuestions(ts) { return shuffle(ts.flatMap((t) => sample(topicQuestions(t), 2))); }
export function categoryQuestions(cat, n = 20) {
  const ts = D.topics.filter((t) => t.c === cat && T(t.id).doneAt); const pool = ts.flatMap((t) => topicQuestions(t));
  return sample(pool, n);
}
export function monthQuestions(m, n = 20, difficulty = 'medium') {
  let ts = D.topics.filter((t) => t.m === m); const pool = [];
  for (const t of ts) {
    const w = (t.imp || 1) + (difficulty === 'hard' ? (recentAcc(T(t.id)) != null ? (1 - recentAcc(T(t.id))) * 3 : 0.5) : 0);
    topicQuestions(t).forEach((q) => pool.push({ q, w: Math.random() * w }));
  }
  let list = pool;
  if (difficulty === 'easy') list = pool.filter((x) => x.q.d === 1); else if (difficulty === 'hard') list = pool.filter((x) => x.q.d >= 2 || x.w > 2);
  if (list.length < n) list = pool;
  list.sort((a, b) => b.w - a.w); const picked = shuffle(list.slice(0, n * 2)).slice(0, n).map((x) => x.q);
  return picked;
}
export function mistakeQuestions(n = 15) {
  const out = []; for (const [qid] of Object.entries(S().q.mistakes)) { const q = findQuestion(qid); if (q && !(S().q.mistakes[qid].fixed >= 2)) out.push(q); }
  return sample(out, n);
}
export function findQuestion(qid) {
  const [tid, k] = qid.split('#'); const t = topic(tid); if (!t) return null; return topicQuestions(t).find((q) => q.id === qid) || null;
}

// ---------- runner ----------
const L = ['A', 'B', 'C', 'D'];
export function runQuiz(root, cfg) {
  // cfg: { title, subtitle, questions, mode ('topic'|'cumulative'|'category'|'monthly'|'mistakes'|'review'), topicId, month, cat, timed, secs, onDone }
  return new Promise((resolve) => {
    const items = cfg.questions.map((q) => { const order = shuffle([0, 1, 2, 3].slice(0, q.o.length)); return { q, order, sel: null, ok: null }; });
    let i = 0, t0 = Date.now(), tick;
    const total = items.length; const limit = cfg.timed ? (cfg.secs || total * 45) : null;
    const el = () => Math.round((Date.now() - t0) / 1000);
    function head() {
      return `<div class="row" style="margin-bottom:10px"><div><h2 style="margin:0">${esc(cfg.title)}</h2><div class="mut small">${esc(cfg.subtitle || '')}</div></div><span class="sp"></span><span class="chip">Q ${i + 1}/${total}</span><span class="chip timer" id="qt">${limit ? mmss(Math.max(0, limit - el())) : mmss(el())}</span></div><div class="prog" style="margin-bottom:16px"><i style="width:${(i / total) * 100}%"></i></div>`;
    }
    function show() {
      const it = items[i], q = it.q; const labelKind = q.kind === 'book' ? '<span class="tag">Coaching-book MCQ</span>' : q.kind === 'pyq' ? '<span class="tag src">Actual PYQ</span>' : '<span class="tag edu">Practice question</span>';
      root.innerHTML = `<div class="qcard">${head()}<div class="card"><div class="qmeta">${labelKind}${q.topicId ? `<span class="chip">${esc(topic(q.topicId)?.t?.slice(0, 48) || '')}</span>` : ''}</div><div class="qtext">${esc(q.q)}</div><div class="opts">${it.order.map((oi, k) => `<button class="opt" data-k="${k}"><span class="k">${L[k]}</span><span>${esc(q.o[oi])}</span></button>`).join('')}</div><div id="fb"></div></div></div>`;
      root.querySelectorAll('.opt').forEach((b) => b.addEventListener('click', () => choose(+b.dataset.k)));
    }
    function choose(k) {
      const it = items[i]; if (it.sel != null) return; it.sel = k; const correctK = it.order.indexOf(it.q.a); it.ok = k === correctK;
      root.querySelectorAll('.opt').forEach((b, n) => { b.classList.add(n === correctK ? 'right' : n === k ? 'wrong' : 'dim'); b.disabled = true; });
      recordAnswer(it.q.id, it.q.topicId, it.ok, { cat: it.q.cat });
      const link = it.q.topicId ? `<a class="btn sm ghost" href="#/topic/${it.q.topicId}" target="_blank" rel="noopener">Revisit explanation in topic ↗</a>` : '';
      root.querySelector('#fb').innerHTML = `<div class="expl"><b>${it.ok ? '✓ Correct' : '✗ Not quite — answer: ' + L[correctK]}</b><p>${esc(it.q.e || 'No explanation provided.')}</p><div class="row">${link}</div></div><div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn pri" id="nx">${i + 1 < total ? 'Next question →' : 'See results'}</button></div>`;
      root.querySelector('#nx').addEventListener('click', next); root.querySelector('#nx').focus();
    }
    function next() { if (i + 1 < total) { i++; show(); } else finish(); }
    function finish() {
      clearInterval(tick); const secs = el();
      const rs = finishQuiz({ mode: cfg.mode, scope: cfg.title, items, secs, topicId: cfg.topicId, month: cfg.month, cat: cfg.cat });
      if (cfg.onDone) cfg.onDone(rs, items);
      const wrong = items.filter((x) => !x.ok);
      const msg = rs.p >= 85 ? 'Excellent recall.' : rs.p >= 60 ? 'Decent — revise the missed facts.' : 'Needs work — revisit the topic notes, then retry.';
      root.innerHTML = `<div class="qcard"><div class="card hl" style="text-align:center"><div class="ring" style="--p:${rs.p};margin:0 auto 12px" data-t="${rs.p}%"></div><h2>${rs.correct}/${rs.total} correct</h2><p class="mut">${msg} · ${mmss(secs)} · +${rs.xp} XP</p>${rs.notes.map((n) => `<span class="chip ok">${esc(n)}</span>`).join(' ')}</div>
      <div class="sec-title"><h2>Review</h2></div><div class="tlist">${items.map((it, n) => `<div class="card flat"><div class="row"><span class="chip ${it.ok ? 'ok' : 'bad'}">${it.ok ? 'Correct' : 'Wrong'}</span><b style="flex:1;min-width:200px">${esc(it.q.q)}</b></div><p class="small mut">Answer: <b style="color:var(--txt)">${esc(it.q.o[it.q.a])}</b>${it.ok ? '' : ` · You chose: ${esc(it.q.o[it.order[it.sel]] ?? '—')}`}</p><p class="small">${esc(it.q.e || '')}</p></div>`).join('')}</div>
      <div class="stickybar"><button class="btn pri" id="rt">${wrong.length ? `Retry ${wrong.length} missed` : 'Practise again'}</button>${cfg.backHref ? `<a class="btn" href="${cfg.backHref}">${esc(cfg.backLabel || 'Back')}</a>` : ''}</div></div>`;
      root.querySelector('#rt').addEventListener('click', () => { cfg.onRetry && cfg.onRetry(wrong.length ? wrong.map((x) => x.q) : null); });
      resolve({ rs, items });
    }
    show();
    tick = setInterval(() => { const e = document.getElementById('qt'); if (!e || !root.isConnected) { clearInterval(tick); return; } const left = limit ? limit - el() : el(); e.textContent = mmss(Math.max(0, left)); if (limit && left <= 0) { clearInterval(tick); toast('Time is up'); finish(); } }, 1000);
  });
}
