// Learning-science engine: statuses, mastery, adaptive spaced repetition, XP, achievements, daily missions.
import { S, T, save, touchActivity, currentStreak } from './store.js';
import { D, topic, catName } from './data.js';
import { dayKey, addDays, daysBetween, pct, toast, seeded, shuffle } from './util.js';

export const STATUS = { new: 'Not Started', learning: 'Learning', completed: 'Completed', revision: 'Needs Revision', mastered: 'Mastered' };
// Initial schedule (days after learning): Day 2 recall, Day 4 flashcards, Day 7 quiz, Day 15 mixed, Day 30 final recall.
export const STAGES = [
  { k: 'recall', off: 1, label: 'Active recall', hint: 'Day 2' }, { k: 'flash', off: 3, label: 'Flashcards', hint: 'Day 4' },
  { k: 'quiz', off: 6, label: 'Quiz', hint: 'Day 7' }, { k: 'mixed', off: 14, label: 'Mixed revision', hint: 'Day 15' }, { k: 'final', off: 29, label: 'Final recall', hint: 'Day 30' },
];
export const LEVELS = [['Aspirant', 0], ['Reader', 150], ['Scholar', 400], ['Analyst', 800], ['Strategist', 1400], ['Trainee Inspector', 2200], ['Inspector', 3300], ['Senior Inspector', 4700], ['Assistant Section Officer', 6500], ['Section Officer', 9000], ['Gazetted Officer', 12500]];
export function levelInfo(xp = S().xp.total) {
  let i = 0; for (let k = 0; k < LEVELS.length; k++) if (xp >= LEVELS[k][1]) i = k;
  const cur = LEVELS[i], next = LEVELS[i + 1];
  return { n: i + 1, name: cur[0], xp, floor: cur[1], next: next ? next[1] : null, p: next ? pct(xp - cur[1], next[1] - cur[1]) : 100 };
}
export function addXP(amt, why) {
  if (!amt) return; const s = S(); const before = levelInfo().n;
  s.xp.total += amt; s.xp.log.push({ ts: Date.now(), amt, why }); if (s.xp.log.length > 400) s.xp.log.splice(0, s.xp.log.length - 400);
  const after = levelInfo(); if (after.n > before) toast(`Level up! You are now Level ${after.n}: ${after.name}`);
}
export const recentAcc = (r) => (r.recent.length ? r.recent.reduce((a, b) => a + b, 0) / r.recent.length : null);

// ---------------- status ----------------
export function setStatus(id, st, { quiet } = {}) {
  const r = T(id), now = Date.now(), today = dayKey();
  if (st === 'mastered' && !(r.best >= 80 && r.att >= 1 && (recentAcc(r) ?? 0) >= 0.7)) { toast('Mastery is earned: score 80%+ on the topic quiz and keep recall accuracy high.'); return false; }
  const prev = r.s; r.s = st; r.last = now;
  if ((st === 'completed' || st === 'mastered') && !r.doneAt) {
    r.doneAt = now; r.doneDay = today; r.srs = { step: 0, due: addDays(today, STAGES[0].off), ease: 2.3, lapses: 0, reps: 0, hist: [] };
    addXP(20, 'Topic completed'); countDaily('topics'); touchActivity(2);
  }
  if (st === 'revision') { if (!r.srs) r.srs = { step: 0, due: today, ease: 2.3, lapses: 0, reps: 0, hist: [] }; r.srs.due = today; }
  if (st === 'learning' && prev === 'new') touchActivity(1);
  save(); checkAchievements(); if (!quiet) toast(`Marked "${STATUS[st]}"`); return true;
}
export function evaluateMastery(id) {
  const r = T(id), acc = recentAcc(r);
  if (r.s === 'completed' && r.recent.length >= 5 && acc >= 0.8 && r.best >= 80 && r.att >= 2) { r.s = 'mastered'; addXP(40, 'Topic mastered'); toast(`Mastered: ${topic(id)?.t || id}`); }
  else if (r.s === 'mastered' && r.recent.length >= 5 && acc < 0.6) { r.s = 'revision'; if (r.srs) r.srs.due = dayKey(); toast('Recall slipped — topic moved to Needs Revision'); }
  else if ((r.s === 'completed') && r.recent.length >= 4 && acc < 0.5) { r.s = 'revision'; if (r.srs) r.srs.due = dayKey(); }
}
export function masteryScore(id) {
  const r = S().topics[id]; if (!r || !r.att) return 0; const acc = recentAcc(r) ?? 0;
  return Math.round(acc * 55 + (Math.min(r.best, 100) / 100) * 30 + Math.min(r.srs?.reps || 0, 3) / 3 * 15);
}

// ---------------- answers & quizzes ----------------
export function recordAnswer(qid, topicId, ok, { cat } = {}) {
  const s = S(), seen = s.q.seen[qid] || (s.q.seen[qid] = { c: 0, w: 0, last: 0 });
  ok ? seen.c++ : seen.w++; seen.last = Date.now();
  if (!ok) { const m = s.q.mistakes[qid] || (s.q.mistakes[qid] = { n: 0, topic: topicId, last: 0, fixed: 0 }); m.n++; m.last = Date.now(); m.fixed = 0; }
  else if (s.q.mistakes[qid]) { s.q.mistakes[qid].fixed = (s.q.mistakes[qid].fixed || 0) + 1; }
  if (topicId) { const r = T(topicId); r.recent.push(ok ? 1 : 0); if (r.recent.length > 10) r.recent.shift(); ok ? r.qc++ : r.qw++; }
  const c = cat || topic(topicId)?.c; if (c) { const x = s.cat[c] || (s.cat[c] = { c: 0, w: 0 }); ok ? x.c++ : x.w++; const d = s.daily; if (d.counts?.wcat && d.counts.wcat.cat === c) { d.counts.wcat.total++; if (ok) d.counts.wcat.correct++; } }
  if (ok) addXP(1, 'Correct answer');
  countDaily('qs'); touchActivity(1);
}
export function finishQuiz({ mode, scope, items, secs, topicId, month, cat }) {
  const s = S(), total = items.length, correct = items.filter((i) => i.ok).length, p = pct(correct, total);
  s.q.log.push({ ts: Date.now(), mode, scope, total, correct, secs, p }); if (s.q.log.length > 300) s.q.log.shift();
  let xp = correct * 2; const notes = [];
  if (p >= 80) { xp += 10; } if (p === 100 && total >= 3) { xp += 15; unlock('perfect-quiz'); }
  if (mode === 'topic' && topicId) {
    const r = T(topicId); r.att++; const prev = r.best; if (p > r.best) { r.best = p; if (prev > 0 && p > prev) { xp += 10; notes.push('Improved your previous best'); } }
    if (r.s === 'new' || r.s === 'learning') { /* quiz alone doesn't complete */ }
    r.last = Date.now(); adjustSrs(topicId, p);
    for (const it of items) it.ok && null;
    evaluateMastery(topicId);
  }
  if (mode === 'monthly' && month) {
    const m = s.monthly[month] || (s.monthly[month] = { best: 0, tries: [] }); const prev = m.tries.length ? m.tries[m.tries.length - 1].p : null;
    m.tries.push({ ts: Date.now(), p, total, correct, secs }); if (p > m.best) m.best = p; xp += 30 + Math.round(p / 5); if (prev != null && p > prev) { xp += 15; notes.push('Better than last attempt'); }
    if (p >= 90 && total >= 15) unlock('monthly-champion'); countDaily('boss');
  }
  if (mode === 'category' && cat) { s.boss['cat:' + cat] = Math.max(s.boss['cat:' + cat] || 0, p); xp += 25; if (p >= 85 && total >= 10) unlock('category-master'); }
  if (mode === 'cumulative') xp += 10;
  addXP(xp, `Quiz (${mode})`); save(); checkAchievements();
  return { total, correct, p, xp, notes };
}

// ---------------- spaced repetition ----------------
function adjustSrs(id, p) {
  const r = T(id); if (!r.srs) return; const today = dayKey();
  if (p < 60) { r.srs.due = today > r.srs.due ? r.srs.due : addDays(today, 1); r.srs.ease = Math.max(1.3, r.srs.ease - 0.1); if (r.s === 'completed') r.s = 'revision'; }
  else if (p >= 90 && r.srs.due <= today) { /* due review will advance when reviewed */ }
}
export function gradeReview(id, grade) { // grade: forgot | hard | good | easy
  const r = T(id); if (!r.srs) r.srs = { step: 0, due: dayKey(), ease: 2.3, lapses: 0, reps: 0, hist: [] };
  const z = r.srs, today = dayKey(); z.hist.push({ d: today, g: grade, step: z.step }); if (z.hist.length > 30) z.hist.shift();
  z.reps++; const base = z.step >= STAGES.length ? 30 : STAGES[z.step].off; let gap;
  if (grade === 'forgot') { z.step = Math.max(0, z.step - 1); z.lapses++; z.ease = Math.max(1.3, z.ease - 0.25); gap = 1; if (r.s !== 'new') r.s = 'revision'; }
  else if (grade === 'hard') { z.ease = Math.max(1.3, z.ease - 0.1); gap = Math.max(1, Math.round(Math.max(2, (STAGES[Math.min(z.step, STAGES.length - 1)].off - (STAGES[z.step - 1]?.off || 0))) * 0.5)); }
  else {
    z.step += grade === 'easy' ? 2 : 1; if (grade === 'easy') z.ease = Math.min(3.2, z.ease + 0.1);
    if (z.step < STAGES.length) gap = Math.max(1, Math.round((STAGES[z.step].off - STAGES[z.step - 1].off) * (z.ease / 2.3)));
    else { const last = z.interval || 30; z.interval = Math.min(180, Math.round(last * z.ease)); gap = z.interval; z.step = STAGES.length; }
    if (r.s === 'revision') r.s = 'completed';
  }
  z.due = addDays(today, gap); z.lastGrade = grade; r.last = Date.now();
  addXP(grade === 'forgot' ? 2 : 6, 'Revision'); countDaily('revised'); touchActivity(1); save();
}
export function dueTopics(today = dayKey()) {
  const out = [];
  for (const [id, r] of Object.entries(S().topics)) {
    if (!r.srs || !(r.s === 'completed' || r.s === 'mastered' || r.s === 'revision')) continue; if (!topic(id)) continue;
    const late = daysBetween(r.srs.due, today); if (late >= 0) out.push({ id, due: r.srs.due, late, stage: STAGES[Math.min(r.srs.step, STAGES.length - 1)], r });
  }
  const weak = weakCats(); const wi = (c) => (weak.indexOf(c) >= 0 ? 1 : 0);
  out.sort((a, b) => b.late - a.late || wi(topic(b.id).c) - wi(topic(a.id).c) || (topic(b.id).imp || 1) - (topic(a.id).imp || 1));
  return out;
}
export const overdueTopics = () => dueTopics().filter((x) => x.late >= 1);
export function weakTopics() {
  return Object.entries(S().topics).filter(([id, r]) => topic(id) && ((r.recent.length >= 3 && (recentAcc(r) ?? 1) < 0.65) || r.s === 'revision'))
    .map(([id, r]) => ({ id, acc: recentAcc(r), r })).sort((a, b) => (a.acc ?? 0) - (b.acc ?? 0));
}
export function catStats() {
  return D.cats.map((c) => { const x = S().cat[c.id] || { c: 0, w: 0 }; return { id: c.id, name: c.name, c: x.c, w: x.w, n: x.c + x.w, acc: x.c + x.w ? pct(x.c, x.c + x.w) : null }; });
}
export function weakCats() { return catStats().filter((c) => c.n >= 8 && c.acc < 70).sort((a, b) => a.acc - b.acc).map((c) => c.id); }

// ---------------- daily missions ----------------
function countDaily(k) { const d = ensureDaily(); d.counts[k] = (d.counts[k] || 0) + 1; }
export function ensureDaily() {
  const s = S(), today = dayKey(); if (s.daily.date === today && s.daily.missions.length) return s.daily;
  const due = D.ready ? dueTopics().length : 0, wc = weakCats()[0];
  const m = [
    { id: 'new2', txt: 'Complete two new topics', need: 2, key: 'topics', xp: 30 },
    due ? { id: 'rev', txt: `Revise ${Math.min(5, due)} due topic${due > 1 ? 's' : ''}`, need: Math.min(5, due), key: 'revised', xp: 30 } : { id: 'rev', txt: 'Revise 3 topics you already learned', need: 3, key: 'revised', xp: 25 },
    { id: 'q10', txt: 'Answer ten quiz questions', need: 10, key: 'qs', xp: 20 },
  ];
  if (wc) m.push({ id: 'wcat', txt: `Practise ${catName(wc)} — answer 5 questions and beat 70% accuracy`, need: 5, key: 'wcat', xp: 35, cat: wc });
  s.daily = { date: today, missions: m, counts: { topics: 0, revised: 0, qs: 0, boss: 0, wcat: wc ? { cat: wc, total: 0, correct: 0 } : null }, paid: {} };
  save(); return s.daily;
}
export function missionProgress() {
  const d = ensureDaily();
  return d.missions.map((m) => {
    let have = d.counts[m.key] || 0, done;
    if (m.key === 'wcat') { const w = d.counts.wcat || { total: 0, correct: 0 }; have = w.total; done = w.total >= m.need && pct(w.correct, w.total) >= 70; } else done = have >= m.need;
    if (done && !d.paid[m.id]) { d.paid[m.id] = 1; addXP(m.xp, 'Daily mission'); toast(`Mission complete: ${m.txt} (+${m.xp} XP)`); save(); }
    return { ...m, have: Math.min(have, m.need), done: !!d.paid[m.id] || done };
  });
}

// ---------------- achievements ----------------
export const ACH = [
  { id: 'first-topic', n: 'First Topic Completed', d: 'Complete your first topic', test: (c) => c.completed >= 1 },
  { id: 'ten-topics', n: 'Ten Topics Done', d: 'Complete 10 topics', test: (c) => c.completed >= 10 },
  { id: 'fifty-topics', n: 'Fifty Topics Done', d: 'Complete 50 topics', test: (c) => c.completed >= 50 },
  { id: 'five-mastered', n: 'Five Topics Mastered', d: 'Master 5 topics through quiz recall', test: (c) => c.mastered >= 5 },
  { id: 'facts-100', n: '100 Facts Recalled', d: 'Answer 100 questions correctly', test: (c) => c.correct >= 100 },
  { id: 'facts-500', n: '500 Facts Recalled', d: 'Answer 500 questions correctly', test: (c) => c.correct >= 500 },
  { id: 'streak-7', n: 'Seven-Day Streak', d: 'Study seven days in a row', test: (c) => c.streak >= 7 },
  { id: 'perfect-quiz', n: 'Perfect Quiz', d: 'Score 100% on a quiz of 3+ questions', test: () => false },
  { id: 'monthly-champion', n: 'Monthly Champion', d: 'Score 90%+ in a Monthly Test', test: () => false },
  { id: 'category-master', n: 'Category Master', d: 'Score 85%+ in a Category Master Test', test: () => false },
  { id: 'pyq-50', n: 'PYQ Grinder', d: 'Attempt 50 actual PYQs', test: (c) => c.pyq >= 50 },
  { id: 'revision-25', n: 'Revision Habit', d: 'Complete 25 revision reviews', test: (c) => c.reviews >= 25 },
];
export const unlock = (id) => { const s = S(); if (!s.ach[id]) { s.ach[id] = Date.now(); const a = ACH.find((x) => x.id === id); a && toast(`Achievement unlocked: ${a.n}`, 3600); addXP(25, 'Achievement'); } };
export function counters() {
  const s = S(), tp = Object.values(s.topics);
  return {
    completed: tp.filter((r) => ['completed', 'mastered', 'revision'].includes(r.s) && r.doneAt).length, mastered: tp.filter((r) => r.s === 'mastered').length,
    correct: Object.values(s.q.seen).reduce((a, b) => a + b.c, 0), streak: currentStreak(), pyq: Object.keys(s.pyq.att).length,
    reviews: tp.reduce((a, r) => a + (r.srs?.hist?.length || 0), 0),
  };
}
export function checkAchievements() { const c = counters(); for (const a of ACH) if (a.test(c) && !S().ach[a.id]) unlock(a.id); save(); }

// ---------------- recommendations / priority ----------------
export function recommend() {
  const cs = catStats().filter((c) => c.n >= 5), recs = [];
  const best = [...cs].sort((a, b) => b.acc - a.acc)[0], worst = [...cs].sort((a, b) => a.acc - b.acc)[0];
  if (worst && worst.acc < 75) {
    const ts = Object.entries(S().topics).filter(([id, r]) => topic(id)?.c === worst.id && (r.att || r.s !== 'new')).sort((a, b) => (recentAcc(a[1]) ?? 1) - (recentAcc(b[1]) ?? 1)).slice(0, 5).map(([id]) => id);
    recs.push({ txt: `${best && best.id !== worst.id && best.acc >= 75 ? `You are performing well in ${best.name} (${best.acc}%), but your accuracy in ` : 'Your accuracy in '}${worst.name} is ${worst.acc}%. Revise these ${ts.length || 'weak'} topics first.`, ids: ts, cat: worst.id });
  }
  const od = overdueTopics(); if (od.length) recs.push({ txt: `${od.length} topic${od.length > 1 ? 's are' : ' is'} overdue for revision. Clearing them protects what you have already learned.`, ids: od.slice(0, 5).map((x) => x.id), go: '#/revision' });
  const rep = Object.entries(S().q.mistakes).filter(([, m]) => m.n >= 2 && !(m.fixed >= 2)); if (rep.length) recs.push({ txt: `${rep.length} question${rep.length > 1 ? 's' : ''} keep going wrong. Drill the Mistake Bank.`, go: '#/revision?tab=mistakes' });
  return recs;
}
// topics ranked by exam value: evidence (PYQ link), importance, category weight, then personal weakness
export function priorityTopics(limit = 12) {
  const done = S().topics, w = D.trends?.catWeight || {}, wk = weakCats();
  const sc = D.topics.filter((t) => (done[t.id]?.s || 'new') === 'new').map((t) => {
    const ev = (t.pyq?.length || 0) > 0 ? 3 : 0, cw = (w[t.c] || 0) * 6, wc = wk.includes(t.c) ? 1.5 : 0;
    return [(t.imp || 1) * 2 + ev + cw + wc + (t.m === 'ref' ? -1 : 0), t];
  }).sort((a, b) => b[0] - a[0]);
  return sc.slice(0, limit).map((x) => x[1]);
}
export function nextTopic() {
  const s = S().topics;
  const learning = Object.entries(s).filter(([id, r]) => r.s === 'learning' && topic(id)).sort((a, b) => b[1].last - a[1].last)[0]; if (learning) return { t: topic(learning[0]), why: 'Pick up where you stopped' };
  const due = dueTopics()[0]; if (due) return { t: topic(due.id), why: `Revision due (${due.stage.label})`, revise: true };
  const p = priorityTopics(1)[0]; return p ? { t: p, why: 'High-yield topic you have not started' } : null;
}
