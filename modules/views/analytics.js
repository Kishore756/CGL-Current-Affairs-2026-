import { esc, pct, bar, fmtTime, sparkline } from '../util.js';
import { D, topic, catName, catIcon } from '../data.js';
import { S } from '../store.js';
import { catStats, weakCats, recentAcc, recommend, priorityTopics, levelInfo } from '../progress.js';
import { topicRow, empty } from './common.js';

export function analyticsView(root, q = {}) {
  const tab = q.tab === 'trends' ? 'trends' : 'me';
  root.innerHTML = `<h1>Analytics</h1><div class="tabs"><a class="tab ${tab === 'me' ? 'on' : ''}" href="#/analytics">My performance</a><a class="tab ${tab === 'trends' ? 'on' : ''}" href="#/analytics?tab=trends">Exam trends (evidence)</a></div><div id="ab"></div>`;
  const b = root.querySelector('#ab'); tab === 'me' ? mine(b) : trends(b);
}

function mine(b) {
  const s = S(), cs = catStats(), log = s.q.log, answered = cs.reduce((a, c) => a + c.n, 0), correct = cs.reduce((a, c) => a + c.c, 0);
  const tp = Object.entries(s.topics).filter(([id]) => topic(id));
  const time = tp.reduce((a, [, r]) => a + (r.t || 0), 0);
  const topicAcc = tp.filter(([, r]) => r.recent.length >= 3).map(([id, r]) => ({ id, acc: recentAcc(r) })).sort((a, c) => a.acc - c.acc);
  const rep = Object.entries(s.q.mistakes).filter(([, m]) => m.n >= 2).sort((a, c) => c[1].n - a[1].n).slice(0, 8);
  const forgot = Object.entries(s.flash).filter(([, r]) => r.forgot > 0).sort((a, c) => c[1].forgot - a[1].forgot).slice(0, 8);
  const trend = log.slice(-20).map((x) => x.p), lv = levelInfo();
  const recs = recommend();
  b.innerHTML = `${answered ? '' : '<p class="mut">Analytics fill up as you answer quiz questions. Everything below is computed from your own attempts.</p>'}
  <div class="grid g4"><div class="card stat"><b>${answered ? pct(correct, answered) + '%' : '—'}</b><span>overall accuracy (${answered} answers)</span></div><div class="card stat"><b>${fmtTime(time)}</b><span>time on topics</span></div><div class="card stat"><b>${log.length}</b><span>quizzes taken</span></div><div class="card stat"><b>Lv ${lv.n}</b><span>${esc(lv.name)} · ${s.xp.total} XP</span></div></div>
  ${recs.length ? `<div class="sec-title"><h2>Recommendations</h2></div><div class="tlist">${recs.map((r) => `<div class="card flat">${esc(r.txt)}${r.ids?.length ? `<div class="pill-row" style="margin-top:6px">${r.ids.map((id) => `<a class="pill" href="#/topic/${id}">${esc((topic(id)?.t || '').slice(0, 36))}</a>`).join('')}</div>` : ''}${r.go ? `<div style="margin-top:6px"><a class="btn sm pri" href="${r.go}">Open</a></div>` : ''}</div>`).join('')}</div>` : ''}
  <div class="sec-title"><h2>Quiz score trend</h2></div><div class="card flat">${trend.length > 1 ? sparkline(trend, { w: 560, h: 90 }) : '<span class="mut">Take two or more quizzes to see a trend.</span>'}</div>
  <div class="sec-title"><h2>Accuracy by category</h2></div><div class="grid g3">${cs.filter((c) => c.n).map((c) => `<div class="card flat"><div class="row"><b>${catIcon(c.id)} ${esc(c.name)}</b><span class="sp"></span><span class="chip ${c.acc >= 75 ? 'ok' : c.acc >= 55 ? 'warn' : 'bad'}">${c.acc}%</span></div>${bar(c.acc, c.acc >= 75 ? 'ok' : c.acc >= 55 ? '' : 'bad')}<div class="mut small">${c.c}/${c.n} correct</div></div>`).join('') || '<div class="empty">No category data yet.</div>'}</div>
  <div class="grid g2"><div><div class="sec-title"><h2>Weakest topics</h2></div><div class="tlist">${topicAcc.slice(0, 6).map((x) => topicRow(topic(x.id), { extra: ` · ${Math.round(x.acc * 100)}% recall` })).join('') || empty('Not enough data yet.')}</div></div>
  <div><div class="sec-title"><h2>Repeated mistakes</h2></div><div class="tlist">${rep.map(([id, m]) => `<a class="card flat" href="#/topic/${m.topic}"><b>${esc((topic(m.topic)?.t || id).slice(0, 56))}</b><div class="mut small">missed ${m.n} times</div></a>`).join('') || empty('No repeated mistakes.')}</div></div></div>
  ${forgot.length ? `<div class="sec-title"><h2>Most-forgotten facts</h2></div><div class="tlist">${forgot.map(([cid, r]) => { const [tid, f] = cid.split(':f'), t = topic(tid), c = t?.flash?.[+f]; return c ? `<div class="card flat"><div class="small mut"><a href="#/topic/${tid}">${esc(t.t.slice(0, 48))}</a> · forgot ${r.forgot}×</div><b>${esc(c[0])}</b> <span class="mut">→ ${esc(c[1])}</span></div>` : ''; }).join('')}</div>` : ''}
  <div class="sec-title"><h2>Suggested next topics</h2></div><div class="tlist">${priorityTopics(6).map((t) => topicRow(t)).join('')}</div>
  <p class="mut small">Priority combines importance, whether a topic is linked to an actual PYQ, the category's share in observed PYQs and your own weak areas. It is guidance, not a prediction of exact questions.</p>`;
}

function trends(b) {
  const tr = D.trends;
  if (!tr) return (b.innerHTML = empty('Trend data is unavailable.'));
  const max = Math.max(...tr.caChapters.map((x) => x.n));
  b.innerHTML = `<div class="card flat"><b>How to read this page</b><p class="small mut">Everything here is <b>observed</b> from the ${tr.pyqTotal} actual PYQs in the SSC CGL Tier-1 GK e-book (${esc(tr.span)}). Observed counts describe what appeared; they do not predict future papers. Recommendations are labelled as such and do not assume that only recent months matter — static GK, history and older events also appear.</p></div>
  <div class="sec-title"><h2>Observed: Current Affairs questions by chapter (${tr.caTotal})</h2></div>
  <div class="tlist">${tr.caChapters.map((x) => `<div class="card flat"><div class="row"><b>${esc(x.name)}</b><span class="sp"></span><span class="mut small">${x.n} Qs · ${pct(x.n, tr.caTotal)}%</span></div>${bar(pct(x.n, max))}</div>`).join('')}</div>
  <div class="sec-title"><h2>Observed: all subjects in the paper</h2></div>
  <div class="grid g3">${tr.subjects.map((x) => `<div class="card flat"><b>${esc(x.name)}</b><div class="mut small">${x.n} Qs · ${pct(x.n, tr.pyqTotal)}%</div>${bar(pct(x.n, tr.pyqTotal))}</div>`).join('')}</div>
  ${tr.yearMentions?.length ? `<div class="sec-title"><h2>Observed: years referenced in CA questions</h2></div><div class="card flat"><div class="pill-row">${tr.yearMentions.map((y) => `<span class="pill">${y.y}: ${y.n}</span>`).join('')}</div><p class="small mut">Questions referencing older years show that the paper is not limited to the last few months.</p></div>` : ''}
  <div class="sec-title"><h2>How topic priority is decided</h2></div>
  <div class="card flat"><p class="small mut">Every topic shows <b>High / Medium / Low priority</b>. It combines three things: (1) how often its category appeared among the Current Affairs questions above (20%), (2) how headline-grade the item itself is — national or international events, big appointments, awards, rankings with India's rank, new schemes (50%), and (3) whether an actual PYQ matches it (30%). Months are <b>not</b> weighted by recency. “Low” never means “skip”: it means this type appeared less often.</p></div>
  ${tr.web ? `<div class="sec-title"><h2>Outside signals (checked ${esc(tr.web.checked)})</h2></div><div class="card flat"><ul class="facts">${tr.web.points.map((p) => `<li>${esc(p.t)} <a href="${esc(p.u)}" target="_blank" rel="noopener">source ↗</a></li>`).join('')}</ul><p class="small dim">${esc(tr.web.caveat)}</p></div>` : ''}
  <div class="sec-title"><h2>Recommendation (our reading, not a rule)</h2></div>
  <div class="card flat"><ul class="facts"><li>Weight your time roughly in proportion to the observed category shares above: ${tr.caChapters.slice(0, 3).map((x) => esc(x.name)).join(', ')} appeared most.</li><li>Topics linked to an actual PYQ are marked “seen in PYQ” in the library and rank higher in your suggested topics.</li><li>Do not skip lower-frequency categories: they still contributed questions in every observed shift.</li></ul></div>`;
}
