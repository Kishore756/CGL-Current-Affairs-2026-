import { esc, toast, fmtDate, pct, shuffle } from '../util.js';
import { D, topic, catName } from '../data.js';
import { S, T, save } from '../store.js';
import { dueTopics, overdueTopics, weakTopics, gradeReview, recentAcc, STATUS, checkAchievements } from '../progress.js';
import { findQuestion } from '../quizrun.js';
import { topicRow, empty } from './common.js';

const TABS = [['due', 'Due today'], ['overdue', 'Overdue'], ['weak', 'Weak topics'], ['mistakes', 'Incorrect questions'], ['difficult', 'Difficult facts'], ['bookmarks', 'Bookmarked'], ['mastered', 'Recently mastered']];

function difficultCards() {
  const out = []; for (const [cid, r] of Object.entries(S().flash)) if (r.forgot > 0 || r.r === 'hard' || r.r === 'forgot') {
    const [tid, f] = cid.split(':f'); const t = topic(tid); const c = t && (t.flash || [])[+f]; if (c) out.push({ t, f: c[0], b: c[1], r, cid });
  }
  return out.sort((a, b) => b.r.forgot - a.r.forgot);
}

export function revisionView(root, q = {}) {
  const tab = TABS.some((t) => t[0] === q.tab) ? q.tab : 'due';
  const due = dueTopics(), od = overdueTopics(), weak = weakTopics(), s = S();
  const mist = Object.entries(s.q.mistakes).filter(([id, m]) => findQuestion(id) && !(m.fixed >= 2));
  const diff = difficultCards(), fb = Object.values(s.factBm), bmT = D.topics.filter((t) => s.topics[t.id]?.bm);
  const mastered = D.topics.filter((t) => s.topics[t.id]?.s === 'mastered').sort((a, b) => s.topics[b.id].last - s.topics[a.id].last).slice(0, 30);
  const cnt = { due: due.length, overdue: od.length, weak: weak.length, mistakes: mist.length, difficult: diff.length, bookmarks: fb.length + bmT.length, mastered: mastered.length };
  root.innerHTML = `<div class="row"><h1 style="margin:0">Revision centre</h1><span class="sp"></span>${due.length ? `<button class="btn pri" id="start">Start review session (${Math.min(due.length, 10)})</button>` : ''}</div>
  <p class="mut">Spaced repetition schedules each completed topic at roughly day 1, 3, 6, 14 and 29 after you learn it, then adapts to how well you recall it. Topics you forget come back sooner.</p>
  <div class="tabs">${TABS.map(([k, l]) => `<a class="tab ${k === tab ? 'on' : ''}" href="#/revision?tab=${k}">${l}${cnt[k] ? ` <span class="chip">${cnt[k]}</span>` : ''}</a>`).join('')}</div><div id="rbody"></div>`;
  const body = root.querySelector('#rbody');
  if (root.querySelector('#start')) root.querySelector('#start').onclick = () => session(root, due.slice(0, 10).map((x) => x.id));
  if (tab === 'due' || tab === 'overdue') {
    const list = tab === 'due' ? due : od;
    body.innerHTML = list.length ? `<div class="tlist">${list.map((x) => topicRow(topic(x.id), { extra: ` · <span style="color:${x.late > 0 ? 'var(--bad)' : 'var(--warn)'}">${x.stage.label}${x.late > 0 ? ` · ${x.late}d late` : ''}</span>` })).join('')}</div>` : empty(tab === 'due' ? 'Nothing due today. Learn a new topic or take a quiz to stay sharp.' : 'No overdue topics. Excellent consistency.', '<a class="btn pri" href="#/library">Browse topics</a>');
  } else if (tab === 'weak') {
    body.innerHTML = weak.length ? `<div class="tlist">${weak.map((x) => topicRow(topic(x.id), { extra: ` · recall ${x.acc == null ? '—' : Math.round(x.acc * 100) + '%'}` })).join('')}</div>` : empty('No weak topics yet — they appear after a few quiz answers.');
  } else if (tab === 'mistakes') {
    body.innerHTML = mist.length ? `<div class="row" style="margin-bottom:10px"><a class="btn pri" href="#/quiz/mistakes">Drill mistake bank</a><span class="mut small">Answer a question correctly twice in a row to clear it.</span></div><div class="tlist">${mist.sort((a, b) => b[1].last - a[1].last).slice(0, 80).map(([id, m]) => { const qq = findQuestion(id); return `<div class="card flat"><div class="small mut">${esc(topic(m.topic)?.t || '')} · missed ${m.n}×</div><b>${esc(qq.q)}</b><p class="small">Answer: <b>${esc(qq.o[qq.a])}</b></p><p class="small mut">${esc(qq.e || '')}</p></div>`; }).join('')}</div>` : empty('Your mistake bank is empty.');
  } else if (tab === 'difficult') {
    body.innerHTML = diff.length ? `<div class="grid g2">${diff.slice(0, 60).map((x) => `<div class="card flat"><div class="small mut"><a href="#/topic/${x.t.id}">${esc(x.t.t.slice(0, 50))}</a> · forgot ${x.r.forgot}×</div><div class="flip-lite"><b>${esc(x.f)}</b><details><summary>Show answer</summary><p>${esc(x.b)}</p></details></div></div>`).join('')}</div>` : empty('Flashcards you mark Difficult or Forgot will collect here.');
  } else if (tab === 'bookmarks') {
    body.innerHTML = (bmT.length ? `<h3>Bookmarked topics</h3><div class="tlist">${bmT.map((t) => topicRow(t)).join('')}</div>` : '') + (fb.length ? `<h3>Bookmarked facts</h3><div class="tlist">${fb.map((f) => `<div class="card flat"><a class="small mut" href="#/topic/${f.topic}">${esc(topic(f.topic)?.t || '')}</a><p>${esc(f.text)}</p></div>`).join('')}</div>` : '') || empty('Bookmark topics or individual facts while studying to collect them here.');
  } else {
    body.innerHTML = mastered.length ? `<div class="tlist">${mastered.map((t) => topicRow(t)).join('')}</div>` : empty('Mastery is earned through repeated quiz recall — nothing yet.');
  }
}

// guided review: recall first, then reveal, then self-grade (adaptive scheduling)
function session(root, ids) {
  let i = 0; const stats = { forgot: 0, hard: 0, good: 0, easy: 0 };
  const draw = () => {
    if (i >= ids.length) {
      root.innerHTML = `<div class="card hl" style="text-align:center"><h2>Review complete</h2><p class="mut">${ids.length} topic${ids.length > 1 ? 's' : ''} reviewed · ${stats.easy + stats.good} remembered · ${stats.hard} shaky · ${stats.forgot} forgotten</p><p class="small mut">Forgotten and shaky topics are scheduled to return sooner.</p><a class="btn pri" href="#/revision">Back to revision centre</a> <a class="btn" href="#/">Dashboard</a></div>`; checkAchievements(); return;
    }
    const t = topic(ids[i]), r = T(t.id); let step = 0;
    const cards = shuffle(t.flash || []).slice(0, 4), ones = (t.ones || []).slice(0, 8);
    root.innerHTML = `<div class="row"><h2 style="margin:0">Review ${i + 1}/${ids.length}</h2><span class="sp"></span><a class="btn sm ghost" href="#/revision">Exit</a></div><div class="prog" style="margin:10px 0"><i style="width:${(i / ids.length) * 100}%"></i></div>
    <div class="card"><div class="small mut">${esc(catName(t.c))} · ${STATUS[r.s]} · last quiz ${r.att ? r.best + '%' : '—'}</div><h2>${esc(t.t)}</h2>
    <p class="mut">Before revealing anything, try to recall: <i>who / what / where / when</i> for this topic. Then check yourself.</p>
    <div id="rv"><button class="btn pri" id="rev">Reveal key points</button></div></div><div id="gr"></div>`;
    root.querySelector('#rev').onclick = () => {
      root.querySelector('#rv').innerHTML = `<ul class="facts">${ones.map((o) => `<li>${esc(o)}</li>`).join('')}</ul>${cards.length ? `<h4>Self-test</h4>${cards.map(([f, b]) => `<details class="card flat"><summary>${esc(f)}</summary><p>${esc(b)}</p></details>`).join('')}` : ''}<a class="small" href="#/topic/${t.id}" target="_blank" rel="noopener">Open full topic ↗</a>`;
      root.querySelector('#gr').innerHTML = `<div class="stickybar"><span class="mut small">How well did you recall it?</span><button class="btn bad" data-g="forgot">Forgot</button><button class="btn warn" data-g="hard">Shaky</button><button class="btn ok" data-g="good">Good</button><button class="btn pri" data-g="easy">Easy</button></div>`;
      root.querySelectorAll('[data-g]').forEach((b) => b.onclick = () => { stats[b.dataset.g]++; gradeReview(t.id, b.dataset.g); i++; draw(); });
    };
  };
  draw();
}
