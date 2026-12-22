// Memory challenges: match the following, identify from image, fill the blank.
import { esc, shuffle, sample, toast } from '../util.js';
import { D, topic, catName } from '../data.js';
import { S, save, touchActivity } from '../store.js';
import { addXP, checkAchievements } from '../progress.js';

const learned = () => { const ids = Object.entries(S().topics).filter(([id, r]) => r.doneAt && topic(id)).map(([id]) => topic(id)); return ids.length >= 6 ? ids : D.topics; };
const done = (k, xp) => { S().games[k] = (S().games[k] || 0) + 1; addXP(xp, 'Memory challenge'); touchActivity(1); save(); checkAchievements(); };

export function gamesView(root, q = {}) {
  const g = q.g;
  if (g === 'match') return match(root); if (g === 'image') return image(root); if (g === 'cloze') return cloze(root);
  const gm = S().games, usingAll = learned() === D.topics;
  root.innerHTML = `<h1>Memory challenges</h1><p class="mut">Short active-recall drills. ${usingAll ? 'Until you complete 6 topics these draw from the whole library; afterwards they use only topics you have learned.' : 'Drawn from topics you have completed.'}</p>
  <div class="grid g3"><div class="card"><h3>🔗 Match the following</h3><p class="mut small">Pair five facts with their answers.</p><p class="small">Played ${gm.match || 0}×</p><a class="btn pri" href="#/games?g=match">Play</a></div>
  <div class="card"><h3>🖼️ Identify from the image</h3><p class="mut small">Recognise the topic from its picture.</p><p class="small">Played ${gm.image || 0}×</p><a class="btn pri" href="#/games?g=image">Play</a></div>
  <div class="card"><h3>✍️ Fill the blank</h3><p class="mut small">Recall the missing name, number or place.</p><p class="small">Played ${gm.cloze || 0}×</p><a class="btn pri" href="#/games?g=cloze">Play</a></div></div>`;
}

function shell(root, title, body) { root.innerHTML = `<div class="row"><a class="btn sm ghost" href="#/games">← Challenges</a><h2 style="margin:0">${title}</h2></div><div id="gb" style="margin-top:12px">${body}</div>`; return root.querySelector('#gb'); }

function match(root) {
  const cards = []; for (const t of shuffle(learned())) { if ((t.flash || []).length) { const [f, b] = sample(t.flash, 1)[0]; if (f.length < 110 && b.length < 110) cards.push({ f, b, t }); } if (cards.length === 5) break; }
  if (cards.length < 4) return shell(root, 'Match the following', '<div class="empty">Not enough flashcards yet.</div>');
  const rights = shuffle(cards.map((c, i) => ({ b: c.b, i })));
  let sel = null, got = 0, miss = 0; const L = shell(root, 'Match the following', `<div class="match"><div class="col" id="lc">${cards.map((c, i) => `<button class="mbtn" data-l="${i}">${esc(c.f)}</button>`).join('')}</div><div class="col" id="rc">${rights.map((r) => `<button class="mbtn" data-r="${r.i}">${esc(r.b)}</button>`).join('')}</div></div><p id="gs" class="mut"></p>`);
  L.querySelectorAll('[data-l]').forEach((b) => b.onclick = () => { if (b.disabled) return; L.querySelectorAll('[data-l]').forEach((x) => x.classList.remove('sel')); sel = +b.dataset.l; b.classList.add('sel'); });
  L.querySelectorAll('[data-r]').forEach((b) => b.onclick = () => {
    if (sel == null || b.disabled) return; const ok = +b.dataset.r === sel, lb = L.querySelector(`[data-l="${sel}"]`);
    if (ok) { lb.disabled = b.disabled = true; lb.classList.add('ok'); b.classList.add('ok'); lb.classList.remove('sel'); got++; sel = null; if (got === cards.length) { done('match', 10 + Math.max(0, 8 - miss * 2)); L.querySelector('#gs').innerHTML = `<b>All matched</b> with ${miss} mistake${miss === 1 ? '' : 's'}. <a class="btn sm pri" href="#/games?g=match">Play again</a>`; } }
    else { miss++; b.classList.add('shake'); setTimeout(() => b.classList.remove('shake'), 400); }
  });
}

function image(root) {
  const pool = learned().filter((t) => t._img); if (pool.length < 4) return shell(root, 'Identify from the image', '<div class="empty">Not enough topics with images yet.</div>');
  let n = 0, score = 0; const rounds = 6;
  const next = () => {
    if (n >= rounds) { done('image', score * 3); return shell(root, 'Identify from the image', `<div class="card hl" style="text-align:center"><h2>${score}/${rounds}</h2><a class="btn pri" href="#/games?g=image">Play again</a></div>`); }
    const t = sample(pool, 1)[0], wrong = sample(pool.filter((x) => x.id !== t.id && x.c === t.c), 3); const opts = shuffle([t, ...(wrong.length === 3 ? wrong : sample(pool.filter((x) => x.id !== t.id), 3))]);
    const L = shell(root, `Identify from the image · ${n + 1}/${rounds}`, `<div class="card"><img class="gimg" src="${t._img}" alt="Identify this"><p class="mut small">Category hint: ${esc(catName(t.c))}</p><div class="opts">${opts.map((o, k) => `<button class="opt" data-id="${o.id}"><span class="k">${'ABCD'[k]}</span><span>${esc(o.t)}</span></button>`).join('')}</div><div id="gf"></div></div>`);
    L.querySelectorAll('.opt').forEach((b) => b.onclick = () => {
      const ok = b.dataset.id === t.id; if (ok) score++; L.querySelectorAll('.opt').forEach((x) => { x.disabled = true; x.classList.add(x.dataset.id === t.id ? 'right' : x === b ? 'wrong' : 'dim'); });
      L.querySelector('#gf').innerHTML = `<div class="expl"><b>${ok ? '✓ Correct' : '✗ It was: ' + esc(t.t)}</b><p class="small"><a href="#/topic/${t.id}" target="_blank" rel="noopener">Open topic ↗</a></p></div><div class="row" style="justify-content:flex-end;margin-top:8px"><button class="btn pri" id="gn">Next →</button></div>`;
      L.querySelector('#gn').onclick = () => { n++; next(); };
    });
  };
  next();
}

function blankOf(s) {
  const m = [...s.matchAll(/\b(?:[A-Z][a-zA-Z.'-]{2,}(?:\s+[A-Z][a-zA-Z.'-]{2,}){0,2}|\d[\d,.]*\s?(?:%|crore|lakh|km|million|billion)?)\b/g)].filter((x) => x.index > 8 && x[0].length > 2 && x[0].length < 36);
  if (!m.length) return null; const x = m[Math.floor(Math.random() * m.length)]; return { text: s.slice(0, x.index) + '_____' + s.slice(x.index + x[0].length), ans: x[0].trim() };
}
function cloze(root) {
  const items = []; for (const t of shuffle(learned())) { const f = sample((t.facts || []).filter((s) => s.length > 30 && s.length < 220), 1)[0]; if (!f) continue; const b = blankOf(f); if (b) items.push({ ...b, t }); if (items.length === 8) break; }
  if (items.length < 4) return shell(root, 'Fill the blank', '<div class="empty">Not enough facts yet.</div>');
  let n = 0, score = 0; const norm = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
  const next = () => {
    if (n >= items.length) { done('cloze', score * 3); return shell(root, 'Fill the blank', `<div class="card hl" style="text-align:center"><h2>${score}/${items.length}</h2><a class="btn pri" href="#/games?g=cloze">Play again</a></div>`); }
    const it = items[n];
    const L = shell(root, `Fill the blank · ${n + 1}/${items.length}`, `<div class="card"><p class="qtext">${esc(it.text)}</p><p class="mut small">From: ${esc(it.t.t)}</p><div class="row"><input id="ga" placeholder="Your answer" autocomplete="off" style="flex:1"><button class="btn pri" id="gc">Check</button></div><div id="gf"></div></div>`);
    const chk = () => {
      const v = norm(L.querySelector('#ga').value); if (!v) return; const a = norm(it.ans), ok = v === a || (a.length > 4 && (a.includes(v) && v.length >= a.length * 0.7));
      if (ok) score++; L.querySelector('#ga').disabled = true; L.querySelector('#gc').disabled = true;
      L.querySelector('#gf').innerHTML = `<div class="expl"><b>${ok ? '✓ Correct' : '✗ Answer: ' + esc(it.ans)}</b></div><div class="row" style="justify-content:flex-end;margin-top:8px"><button class="btn pri" id="gn">Next →</button></div>`;
      L.querySelector('#gn').onclick = () => { n++; next(); }; L.querySelector('#gn').focus();
    };
    L.querySelector('#gc').onclick = chk; L.querySelector('#ga').addEventListener('keydown', (e) => e.key === 'Enter' && chk()); L.querySelector('#ga').focus();
  };
  next();
}
