import { esc, toast, pct, bar } from '../util.js';
import { D, topic, catName, monthLabel } from '../data.js';
import { S, T } from '../store.js';
import { runQuiz, level1, cumulativeGroups, cumulativeQuestions, categoryQuestions, monthQuestions, mistakeQuestions, completedTopics, topicQuestions } from '../quizrun.js';
import { setStatus } from '../progress.js';

export function quizHub(root) {
  const groups = cumulativeGroups(), done = completedTopics(), s = S();
  const cats = D.cats.map((c) => { const ts = D.topics.filter((t) => t.c === c.id), d = ts.filter((t) => T(t.id).doneAt).length; return { ...c, total: ts.length, d }; }).filter((c) => c.total);
  const months = D.months.filter((m) => D.topics.some((t) => t.m === m.id));
  root.innerHTML = `<h1>Quiz centre</h1><p class="mut">Four levels of testing. Questions here are <b>generated practice questions</b> and coaching-book MCQs built from your notes — actual SSC PYQs live separately in the PYQ section.</p>
  <div class="sec-title"><h2>Level 1 · After every topic</h2></div><p class="mut small">Open any topic and press “Topic quiz”. Recently completed:</p>
  <div class="pill-row">${done.slice(-6).reverse().map((t) => `<a class="pill" href="#/quiz/topic/${t.id}">${esc(t.t.slice(0, 40))}</a>`).join('') || '<span class="mut">Complete a topic to unlock its quiz.</span>'}</div>
  <div class="sec-title"><h2>Level 2 · Cumulative quiz after every five topics</h2></div>
  <div class="grid g3">${groups.map((g) => `<div class="card flat"><b>Set ${g.n}</b> <span class="chip ${g.done ? 'ok' : 'pri'}">${g.done ? 'taken' : 'ready'}</span><ul class="small mut" style="padding-left:1rem">${g.topics.map((t) => `<li>${esc(t.t.slice(0, 50))}</li>`).join('')}</ul><a class="btn sm pri" href="#/quiz/cumulative/${g.n}">${g.done ? 'Retake' : 'Start'}</a></div>`).join('') || `<div class="empty">Complete 5 topics (${done.length}/5 so far) to unlock your first cumulative quiz.</div>`}</div>
  <div class="sec-title"><h2>Level 3 · Category master tests</h2></div>
  <div class="grid g3">${cats.map((c) => `<div class="card flat"><div class="row"><b>${c.icon} ${esc(c.name)}</b></div>${bar(pct(c.d, c.total), 'ok')}<div class="mut small">${c.d}/${c.total} topics done${s.boss['cat:' + c.id] != null ? ` · best ${s.boss['cat:' + c.id]}%` : ''}</div><a class="btn sm ${c.d >= 3 ? 'pri' : ''}" ${c.d < 3 ? 'style="opacity:.5;pointer-events:none"' : ''} href="#/quiz/category/${c.id}">${c.d === c.total ? 'Master test' : 'Test on completed'}</a></div>`).join('')}</div>
  <div class="sec-title"><h2>Level 4 · Monthly tests</h2></div>
  <div class="grid g3">${months.map((m) => { const mo = s.monthly[m.id]; return `<div class="card flat"><b>${esc(m.label)}</b><div class="mut small">${mo ? `best ${mo.best}% · ${mo.tries.length} attempt${mo.tries.length > 1 ? 's' : ''}` : 'not attempted'}</div><a class="btn sm pri" href="#/quiz/month/${m.id}?n=25&d=medium">Start (25 Qs)</a> <a class="btn sm" href="#/month/${m.id}">Configure</a></div>`; }).join('')}</div>`;
}

function shell(root, title, backHref) { root.innerHTML = '<div id="qroot"></div>'; return root.querySelector('#qroot'); }
function again(root, cfg) { const q = shell(root); cfg.onRetry = (qs) => again(root, { ...cfg, questions: qs || cfg.questions, title: qs ? cfg.title + ' — retry' : cfg.title }); runQuiz(q, cfg); }

export function quizTopic(root, id) {
  const t = topic(id); if (!t) return (root.innerHTML = '<div class="empty">Topic not found.</div>');
  const qs = level1(t, S().settings.quizLen || 5);
  if (!qs.length) return (root.innerHTML = '<div class="empty">This topic has no quiz questions yet.</div>');
  if (!T(id).doneAt) toast('Tip: finish reading the topic and mark it completed to schedule revision.');
  again(root, { title: 'Topic quiz', subtitle: t.t, questions: qs, mode: 'topic', topicId: id, backHref: `#/topic/${id}`, backLabel: 'Back to topic' });
}
export function quizCumulative(root, n) {
  const g = cumulativeGroups().find((x) => x.n === +n); if (!g) return (root.innerHTML = '<div class="empty">Complete five topics to unlock this set.</div>');
  again(root, { title: `Cumulative quiz · Set ${g.n}`, subtitle: 'Mixed questions from five topics — can you still recall earlier ones?', questions: cumulativeQuestions(g.topics), mode: 'cumulative', backHref: '#/quiz', backLabel: 'Quiz centre', onDone: () => { (S().cumDone ||= {})[g.key] = Date.now(); } });
}
export function quizCategory(root, cat) {
  const qs = categoryQuestions(cat, 20); if (qs.length < 5) return (root.innerHTML = '<div class="empty">Complete a few more topics in this category first.</div>');
  again(root, { title: `${catName(cat)} · Master Test`, subtitle: 'Comprehensive test across your completed topics in this category', questions: qs, mode: 'category', cat, backHref: `#/library/${cat}`, backLabel: 'Back to category' });
}
export function quizMonth(root, m, q) {
  const n = +(q.n || 25), d = q.d || 'medium', timed = q.timed === '1';
  const qs = monthQuestions(m, n, d); if (qs.length < 5) return (root.innerHTML = '<div class="empty">Not enough questions for this month yet.</div>');
  again(root, { title: `${monthLabel(m)} · ${m === 'ref' ? 'Reference' : 'Monthly'} test`, subtitle: `Difficulty: ${d}${timed ? ' · timed' : ''}`, questions: qs, mode: 'monthly', month: m, timed, secs: qs.length * 40, backHref: `#/month/${m}`, backLabel: 'Back to month' });
}
export function quizMistakes(root) {
  const qs = mistakeQuestions(15); if (!qs.length) return (root.innerHTML = '<div class="empty">Your mistake bank is empty — nice work.</div>');
  again(root, { title: 'Mistake bank drill', subtitle: 'Questions you previously got wrong', questions: qs, mode: 'cumulative', backHref: '#/revision', backLabel: 'Revision centre' });
}
