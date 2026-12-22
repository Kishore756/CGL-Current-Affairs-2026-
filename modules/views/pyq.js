// Actual previous-year questions. Kept strictly separate from generated practice questions.
import { esc, toast, pct, shuffle, mmss, bar, confirmBox } from '../util.js';
import { D } from '../data.js';
import { S, save, touchActivity } from '../store.js';
import { addXP, checkAchievements } from '../progress.js';
import { pager, bindPager, empty } from './common.js';

const L = ['A', 'B', 'C', 'D'];
const F = { s: '', ch: '', d: '', sh: '', st: 'all', q: '', page: 1 };
const subjects = () => [...new Set(D.pyq.map((x) => x.s))];
const att = (id) => S().pyq.att[id];

function record(q, sel) {
  const p = S().pyq, ok = sel === q.a, r = p.att[q.id] || (p.att[q.id] = { n: 0, c: 0, w: 0, ok: null, sel: null, ts: 0 });
  r.n++; ok ? r.c++ : r.w++; r.ok = ok; r.sel = sel; r.ts = Date.now();
  if (ok) addXP(2, 'PYQ correct'); touchActivity(1); save(); checkAchievements(); return ok;
}
function filtered() {
  const p = S().pyq, qq = F.q.toLowerCase().split(/\s+/).filter(Boolean);
  return D.pyq.filter((x) => (!F.s || x.s === F.s) && (!F.ch || x.ch === F.ch) && (!F.d || x.d === F.d) && (!F.sh || x.sh === F.sh)
    && (F.st === 'all' || (F.st === 'new' && !p.att[x.id]) || (F.st === 'attempted' && p.att[x.id]) || (F.st === 'wrong' && p.att[x.id] && p.att[x.id].ok === false) || (F.st === 'bm' && p.bm[x.id]) || (F.st === 'flag' && p.flags[x.id]))
    && qq.every((w) => (x.q + ' ' + x.o.join(' ')).toLowerCase().includes(w)));
}
function card(x, { showNum = true } = {}) {
  const r = att(x.id), p = S().pyq, done = !!r, sel = r?.sel;
  return `<div class="card pyq" data-id="${x.id}"><div class="qmeta"><span class="tag src">Actual PYQ</span><span class="chip">${esc(x.s)}${x.ch ? ' · ' + esc(x.ch) : ''}</span><span class="chip">${esc(x.d)} · ${esc(x.sh)}</span><span class="sp"></span>${r ? `<span class="chip ${r.ok ? 'ok' : 'bad'}">${r.ok ? 'Last: correct' : 'Last: wrong'}</span>` : ''}<button class="btn sm ghost" data-bm="${x.id}">${p.bm[x.id] ? '🔖' : '☆'}</button></div>
  <div class="qtext">${esc(x.q)}</div><div class="opts">${x.o.map((o, k) => `<button class="opt ${done ? (k === x.a ? 'right' : k === sel ? 'wrong' : 'dim') : ''}" data-k="${k}" ${done ? 'disabled' : ''}><span class="k">${L[k]}</span><span>${esc(o)}</span></button>`).join('')}</div>
  <div class="fb">${done ? fb(x) : ''}</div></div>`;
}
function fb(x) {
  const flagged = S().pyq.flags[x.id];
  return `<div class="expl"><b>Answer: ${L[x.a]}. ${esc(x.o[x.a])}</b>${x.e ? `<p>${esc(x.e)}</p>` : ''}${x.i ? `<p class="small mut">${esc(x.i)}</p>` : ''}<div class="row small mut">Source: ${esc(x.src || 'SSC CGL Tier-1 GK e-book')} · p.${x.p} · original answer key preserved <span class="sp"></span><button class="btn sm ghost" data-flag="${x.id}">${flagged ? '⚑ Flagged for verification' : '⚐ Flag answer for verification'}</button></div></div>`;
}
function bind(root, rerender) {
  root.querySelectorAll('.pyq').forEach((c) => {
    const x = D.pyqById.get(c.dataset.id);
    c.querySelectorAll('.opt').forEach((b) => b.onclick = () => {
      const k = +b.dataset.k; record(x, k); c.outerHTML = card(x); bind(root, rerender);
    });
  });
  root.querySelectorAll('[data-bm]').forEach((b) => b.onclick = () => { const p = S().pyq; p.bm[b.dataset.bm] ? delete p.bm[b.dataset.bm] : (p.bm[b.dataset.bm] = 1); save(); b.textContent = p.bm[b.dataset.bm] ? '🔖' : '☆'; });
  root.querySelectorAll('[data-flag]').forEach((b) => b.onclick = () => { const p = S().pyq; p.flags[b.dataset.flag] ? delete p.flags[b.dataset.flag] : (p.flags[b.dataset.flag] = Date.now()); save(); b.textContent = p.flags[b.dataset.flag] ? '⚑ Flagged for verification' : '⚐ Flag answer for verification'; toast(p.flags[b.dataset.flag] ? 'Flagged. The original answer key is left unchanged.' : 'Flag removed'); });
}

export function pyqView(root, q = {}) {
  const tab = q.tab || 'practice';
  if (tab === 'test') return testSetup(root);
  if (tab === 'perf') return perf(root);
  const subs = subjects(), chs = [...new Set(D.pyq.filter((x) => !F.s || x.s === F.s).map((x) => x.ch).filter(Boolean))].sort();
  const dates = [...new Set(D.pyq.map((x) => x.d))], shifts = [...new Set(D.pyq.map((x) => x.sh))];
  const list = filtered(), per = 15, pg = Math.min(F.page, Math.max(1, Math.ceil(list.length / per)));
  const opt = (arr, v, all) => `<option value="">${all}</option>` + arr.map((a) => `<option ${a === v ? 'selected' : ''}>${esc(a)}</option>`).join('');
  const p = S().pyq, attemptedN = Object.keys(p.att).length;
  root.innerHTML = `<div class="row"><h1 style="margin:0">Previous year questions</h1><span class="sp"></span><a class="btn" href="#/pyq?tab=perf">Performance</a><a class="btn pri" href="#/pyq?tab=test">Timed test</a></div>
  <p class="mut">${D.pyq.length} actual questions from SSC CGL Tier-1 (${esc(D.manifest?.pyqLabel || '2026 shifts')}), with original wording, options and answer key. You have attempted ${attemptedN}. Exam sections: CGL Tier-1 GK. Other exams can be added by importing a PYQ file.</p>
  <div class="card flat filters"><div class="grid g4"><select id="fs">${opt(subs, F.s, 'All subjects')}</select><select id="fc">${opt(chs, F.ch, 'All chapters')}</select><select id="fd">${opt(dates, F.d, 'All dates')}</select><select id="fh">${opt(shifts, F.sh, 'All shifts')}</select></div>
  <div class="row" style="margin-top:8px"><input id="fq" type="search" placeholder="Search question text…" value="${esc(F.q)}" style="flex:1;min-width:180px"><select id="fst">${[['all', 'All'], ['new', 'Unattempted'], ['attempted', 'Attempted'], ['wrong', 'Incorrect'], ['bm', 'Bookmarked'], ['flag', 'Flagged']].map(([k, l]) => `<option value="${k}" ${F.st === k ? 'selected' : ''}>${l}</option>`).join('')}</select><button class="btn sm" id="clr">Clear</button></div></div>
  <div class="mut small" style="margin:10px 0">${list.length} question${list.length === 1 ? '' : 's'}</div>
  <div class="tlist">${list.slice((pg - 1) * per, pg * per).map((x) => card(x)).join('') || empty('No questions match these filters.')}</div>${pager(list.length, pg, per)}`;
  const re = () => pyqView(root, q);
  root.querySelector('#fs').onchange = (e) => { F.s = e.target.value; F.ch = ''; F.page = 1; re(); };
  root.querySelector('#fc').onchange = (e) => { F.ch = e.target.value; F.page = 1; re(); };
  root.querySelector('#fd').onchange = (e) => { F.d = e.target.value; F.page = 1; re(); };
  root.querySelector('#fh').onchange = (e) => { F.sh = e.target.value; F.page = 1; re(); };
  root.querySelector('#fst').onchange = (e) => { F.st = e.target.value; F.page = 1; re(); };
  let tm; root.querySelector('#fq').oninput = (e) => { clearTimeout(tm); const v = e.target.value; tm = setTimeout(() => { F.q = v; F.page = 1; re(); const el = root.querySelector('#fq'); el.focus(); el.setSelectionRange(v.length, v.length); }, 300); };
  root.querySelector('#clr').onclick = () => { Object.assign(F, { s: '', ch: '', d: '', sh: '', st: 'all', q: '', page: 1 }); re(); };
  bindPager(root, (n) => { F.page = n; re(); window.scrollTo(0, 0); });
  bind(root, re);
}

// ---------------- timed test ----------------
function testSetup(root) {
  const subs = subjects();
  root.innerHTML = `<div class="row"><a class="btn sm ghost" href="#/pyq">← PYQs</a></div><h1>Timed PYQ test</h1><p class="mut">Simulate exam pressure with actual questions. No feedback until you submit. Use Skip freely; unanswered questions are not penalised here.</p>
  <div class="card flat"><div class="grid g3"><label>Subject<select id="ts"><option value="">Mixed (all subjects)</option>${subs.map((s) => `<option>${esc(s)}</option>`).join('')}</select></label><label>Questions<select id="tn">${[10, 25, 50].map((n) => `<option ${n === 25 ? 'selected' : ''}>${n}</option>`).join('')}</select></label><label>Pick from<select id="tp"><option value="new">Unattempted first</option><option value="all">Any</option><option value="wrong">Previously incorrect</option></select></label></div><div style="margin-top:12px"><button class="btn pri" id="go">Start test</button></div></div>`;
  root.querySelector('#go').onclick = () => {
    const s = root.querySelector('#ts').value, n = +root.querySelector('#tn').value, mode = root.querySelector('#tp').value, a = S().pyq.att;
    let pool = D.pyq.filter((x) => !s || x.s === s);
    if (mode === 'wrong') pool = pool.filter((x) => a[x.id] && a[x.id].ok === false); else if (mode === 'new') { const fresh = pool.filter((x) => !a[x.id]); pool = fresh.length >= n ? fresh : [...fresh, ...pool.filter((x) => a[x.id])]; }
    if (pool.length < 5) return toast('Not enough questions for that selection');
    runTest(root, shuffle(pool).slice(0, n), s || 'Mixed');
  };
}
function runTest(root, qs, label) {
  const secs = Math.round(qs.length * 36), sel = new Array(qs.length).fill(null), t0 = Date.now(); let i = 0, tick;
  const draw = () => {
    const x = qs[i];
    root.innerHTML = `<div class="qcard"><div class="row"><div><h2 style="margin:0">Timed test · ${esc(label)}</h2><div class="mut small">${qs.length} actual PYQs</div></div><span class="sp"></span><span class="chip timer" id="tt"></span><button class="btn warn" id="sub">Submit</button></div>
    <div class="navgrid">${qs.map((_, k) => `<button class="${k === i ? 'cur' : ''} ${sel[k] != null ? 'ans' : ''}" data-n="${k}">${k + 1}</button>`).join('')}</div>
    <div class="card"><div class="qmeta"><span class="tag src">Actual PYQ</span><span class="chip">Q ${i + 1}/${qs.length}</span></div><div class="qtext">${esc(x.q)}</div><div class="opts">${x.o.map((o, k) => `<button class="opt ${sel[i] === k ? 'picked' : ''}" data-k="${k}"><span class="k">${L[k]}</span><span>${esc(o)}</span></button>`).join('')}</div></div>
    <div class="row" style="justify-content:space-between;margin-top:10px"><button class="btn" id="pv" ${i === 0 ? 'disabled' : ''}>← Previous</button><button class="btn ghost" id="clrs">Clear answer</button><button class="btn pri" id="nx" ${i === qs.length - 1 ? 'disabled' : ''}>Next →</button></div></div>`;
    root.querySelectorAll('.opt').forEach((b) => b.onclick = () => { sel[i] = +b.dataset.k; draw(); });
    root.querySelectorAll('[data-n]').forEach((b) => b.onclick = () => { i = +b.dataset.n; draw(); });
    root.querySelector('#pv').onclick = () => { i--; draw(); }; root.querySelector('#nx').onclick = () => { i++; draw(); };
    root.querySelector('#clrs').onclick = () => { sel[i] = null; draw(); };
    root.querySelector('#sub').onclick = async () => { const left = sel.filter((v) => v == null).length; if (!left || await confirmBox(`${left} question(s) unanswered. Submit anyway?`, 'Submit')) finish(); };
    clock();
  };
  const clock = () => { const e = root.querySelector('#tt'); if (e) e.textContent = mmss(Math.max(0, secs - Math.round((Date.now() - t0) / 1000))); };
  tick = setInterval(() => { if (!root.querySelector('#tt')) { clearInterval(tick); return; } clock(); if (Date.now() - t0 >= secs * 1000) { toast('Time is up'); finish(); } }, 1000);
  function finish() {
    clearInterval(tick); const used = Math.round((Date.now() - t0) / 1000); let c = 0, w = 0, u = 0;
    qs.forEach((x, k) => { if (sel[k] == null) u++; else if (record(x, sel[k])) c++; else w++; });
    const p = pct(c, qs.length), s = S().pyq; s.tests.push({ ts: Date.now(), label, total: qs.length, c, w, u, secs: used, p }); if (s.tests.length > 100) s.tests.shift();
    addXP(c * 2 + (p >= 80 ? 15 : 0), 'PYQ test'); save(); checkAchievements();
    root.innerHTML = `<div class="qcard"><div class="card hl" style="text-align:center"><div class="ring" style="--p:${p}" data-t="${p}%"></div><h2>${c}/${qs.length} correct</h2><p class="mut">${w} wrong · ${u} skipped · ${mmss(used)} used of ${mmss(secs)}</p></div>
    <div class="sec-title"><h2>Review</h2></div><div class="tlist">${qs.map((x, k) => card(x)).join('')}</div><div class="stickybar"><a class="btn pri" href="#/pyq?tab=test">New test</a><a class="btn" href="#/pyq?tab=perf">Performance</a><a class="btn" href="#/pyq">All PYQs</a></div></div>`;
    bind(root, () => {});
  }
  draw();
}

// ---------------- performance ----------------
function perf(root) {
  const a = S().pyq.att, ids = Object.keys(a), tot = ids.length, ok = ids.filter((k) => a[k].ok).length;
  const by = {}; for (const id of ids) { const x = D.pyqById.get(id); if (!x) continue; const k = x.s; (by[k] ||= { n: 0, c: 0 }).n++; if (a[id].ok) by[k].c++; }
  const chs = {}; for (const id of ids) { const x = D.pyqById.get(id); if (!x) continue; const k = x.s + ' · ' + (x.ch || '—'); (chs[k] ||= { n: 0, c: 0 }).n++; if (a[id].ok) chs[k].c++; }
  const weak = Object.entries(chs).filter(([, v]) => v.n >= 3).sort((p, q) => p[1].c / p[1].n - q[1].c / q[1].n).slice(0, 8);
  const tests = S().pyq.tests.slice(-10).reverse();
  root.innerHTML = `<div class="row"><a class="btn sm ghost" href="#/pyq">← PYQs</a></div><h1>PYQ performance</h1>
  ${tot ? `<div class="grid g4"><div class="card stat"><b>${tot}</b><span>attempted of ${D.pyq.length}</span></div><div class="card stat"><b>${pct(ok, tot)}%</b><span>accuracy (latest attempt)</span></div><div class="card stat"><b>${Object.values(S().pyq.bm).length}</b><span>bookmarked</span></div><div class="card stat"><b>${S().pyq.tests.length}</b><span>timed tests</span></div></div>
  <div class="sec-title"><h2>By subject</h2></div><div class="tlist">${Object.entries(by).sort((p, q) => p[1].c / p[1].n - q[1].c / q[1].n).map(([k, v]) => `<div class="card flat"><div class="row"><b>${esc(k)}</b><span class="sp"></span><span class="mut small">${v.c}/${v.n} · ${pct(v.c, v.n)}%</span></div>${bar(pct(v.c, v.n), pct(v.c, v.n) >= 70 ? 'ok' : pct(v.c, v.n) >= 50 ? '' : 'bad')}</div>`).join('')}</div>
  ${weak.length ? `<div class="sec-title"><h2>Weakest chapters</h2></div><div class="tlist">${weak.map(([k, v]) => `<div class="card flat"><b>${esc(k)}</b> <span class="chip bad">${pct(v.c, v.n)}% (${v.c}/${v.n})</span></div>`).join('')}</div>` : ''}
  ${tests.length ? `<div class="sec-title"><h2>Recent timed tests</h2></div><div class="tlist">${tests.map((t) => `<div class="card flat row"><b>${esc(t.label)}</b><span class="mut small">${new Date(t.ts).toLocaleDateString()} · ${t.c}/${t.total} · ${mmss(t.secs)}</span><span class="sp"></span><span class="chip ${t.p >= 70 ? 'ok' : 'warn'}">${t.p}%</span></div>`).join('')}</div>` : ''}` : empty('Attempt some PYQs to see your performance analysis.', '<a class="btn pri" href="#/pyq">Practise PYQs</a>')}`;
}
