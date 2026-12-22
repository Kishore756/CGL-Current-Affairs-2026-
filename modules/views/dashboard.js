import { esc, pct, bar, fmtTime, dayKey, sparkline } from '../util.js';
import { D, catName, monthLabel, topic } from '../data.js';
import { S, currentStreak } from '../store.js';
import { dueTopics, overdueTopics, weakTopics, catStats, levelInfo, missionProgress, nextTopic, recommend, priorityTopics, recentAcc, STATUS } from '../progress.js';
import { topicRow, statusCounts, st } from './common.js';

export function dashboard(root) {
  const all = D.topics, c = statusCounts(all), due = dueTopics(), od = overdueTopics(), lv = levelInfo(), s = S();
  const answered = Object.values(s.q.seen).reduce((a, b) => a + b.c + b.w, 0), right = Object.values(s.q.seen).reduce((a, b) => a + b.c, 0);
  const nx = nextTopic(), missions = missionProgress(), recs = recommend();
  const recent = Object.entries(s.topics).filter(([id, r]) => r.last && topic(id)).sort((a, b) => b[1].last - a[1].last).slice(0, 5).map(([id]) => topic(id));
  const weak = weakTopics().slice(0, 5);
  const months = D.months.filter((m) => m.id !== 'ref');
  const cs = catStats().filter((x) => x.n > 0).sort((a, b) => a.acc - b.acc);
  const todaySecs = s.time[dayKey()] || 0;
  const hasProgress = c.done + c.learning > 0;
  root.innerHTML = `
  <div class="card hl"><div class="row" style="align-items:flex-start">
    <div style="flex:1;min-width:260px"><h4>${hasProgress ? 'Study next' : 'Welcome — start here'}</h4>
      ${nx ? `<h1 style="font-size:1.45rem;margin:.2rem 0">${esc(nx.t.t)}</h1><p class="mut">${esc(nx.why)} · ${esc(catName(nx.t.c))} · ${esc(monthLabel(nx.t.m))}</p>
      <div class="row" style="margin-top:12px"><a class="btn pri" href="#/topic/${nx.t.id}${nx.revise ? '?mode=revise' : ''}">${nx.revise ? 'Start revision' : hasProgress ? 'Continue learning' : 'Begin first topic'} →</a>
      ${due.length ? `<a class="btn" href="#/revision">Revision centre <span class="badge ${od.length ? 'bad' : ''}">${due.length}</span></a>` : ''}</div>` : '<p>No topics available yet.</p>'}
    </div>
    <div style="min-width:210px"><h4>Level ${lv.n} · ${esc(lv.name)}</h4><div class="stat"><b>${lv.xp} XP</b><span>${lv.next ? `${lv.next - lv.xp} XP to next level` : 'Top level reached'}</span></div>${bar(lv.p)}
    <div class="row" style="margin-top:10px"><span class="chip">🔥 ${currentStreak()}-day streak</span><span class="chip">⏱ ${fmtTime(todaySecs)} today</span></div></div>
  </div></div>

  <div class="sec-title"><h2>Today's mission</h2><span class="mut small">${missions.filter((m) => m.done).length}/${missions.length} done</span></div>
  <div class="grid g2">${missions.map((m) => `<div class="card flat"><div class="row"><b style="flex:1">${esc(m.txt)}</b><span class="chip ${m.done ? 'ok' : ''}">${m.done ? '✓ +' + m.xp + ' XP' : m.have + '/' + m.need}</span></div>${bar(pct(m.have, m.need), m.done ? 'ok' : '')}</div>`).join('')}</div>

  <div class="sec-title"><h2>Overview</h2></div>
  <div class="grid g4">
    <div class="card"><div class="stat"><b>${c.total}</b><span>Total topics available</span></div></div>
    <div class="card"><div class="stat"><b>${c.done}</b><span>Completed</span></div>${bar(pct(c.done, c.total), 'ok')}</div>
    <div class="card"><div class="stat"><b>${c.total - c.done}</b><span>Pending</span></div></div>
    <div class="card"><div class="stat"><b>${c.mastered}</b><span>Mastered</span></div>${bar(pct(c.mastered, c.total))}</div>
    <div class="card"><div class="stat"><b style="color:var(--warn)">${due.length - od.length}</b><span>Revision due today</span></div></div>
    <div class="card"><div class="stat"><b style="color:${od.length ? 'var(--bad)' : 'var(--ok)'}">${od.length}</b><span>Overdue revision</span></div></div>
    <div class="card"><div class="stat"><b>${answered ? pct(right, answered) + '%' : '—'}</b><span>Quiz accuracy (${answered} answered)</span></div></div>
    <div class="card"><div class="stat"><b>${currentStreak()}</b><span>Current streak (best ${s.streak.best})</span></div></div>
  </div>

  ${recs.length ? `<div class="sec-title"><h2>Personal recommendations</h2></div><div class="grid">${recs.map((r) => `<div class="card flat"><p>${esc(r.txt)}</p><div class="row">${(r.ids || []).slice(0, 5).map((id) => `<a class="chip pri" href="#/topic/${id}">${esc((topic(id)?.t || '').slice(0, 38))}</a>`).join('')}${r.go ? `<a class="btn sm" href="${r.go}">Open</a>` : ''}</div></div>`).join('')}</div>` : ''}

  <div class="sec-title"><h2>Monthly coverage</h2><a href="#/months" class="small">All months →</a></div>
  <div class="grid g3">${months.map((m) => { const ts = D.topics.filter((t) => t.m === m.id), k = statusCounts(ts); return `<a class="card flat" href="#/month/${m.id}" style="color:inherit;text-decoration:none"><div class="row"><b>${esc(m.label)}</b><span class="sp"></span><span class="mut small">${k.done}/${k.total}</span></div>${bar(pct(k.done, k.total), 'ok')}</a>`; }).join('')}</div>

  <div class="sec-title"><h2>Category-wise performance</h2></div>
  ${cs.length ? `<div class="grid g3">${cs.map((x) => `<div class="card flat"><div class="row"><b>${esc(x.name)}</b><span class="sp"></span><span class="chip ${x.acc >= 75 ? 'ok' : x.acc >= 55 ? 'warn' : 'bad'}">${x.acc}%</span></div>${bar(x.acc, x.acc >= 75 ? 'ok' : x.acc >= 55 ? 'warn' : 'bad')}<div class="mut small">${x.c}/${x.n} correct</div></div>`).join('')}</div>` : '<div class="empty">Take a few topic quizzes to see your category performance.</div>'}

  <div class="grid g2" style="margin-top:8px">
    <div><div class="sec-title"><h2>Recently studied</h2></div><div class="tlist">${recent.length ? recent.map((t) => topicRow(t)).join('') : '<div class="empty">Nothing yet — open a topic to begin.</div>'}</div></div>
    <div><div class="sec-title"><h2>Weak topics</h2></div><div class="tlist">${weak.length ? weak.map((w) => topicRow(topic(w.id), { extra: ' · recall ' + Math.round((w.acc ?? 0) * 100) + '%' })).join('') : '<div class="empty">No weak topics detected yet. Quiz results will surface them here.</div>'}</div></div>
  </div>
  ${!hasProgress ? `<div class="sec-title"><h2>High-yield starting points</h2></div><div class="tlist">${priorityTopics(6).map((t) => topicRow(t)).join('')}</div>` : ''}
  `;
}
