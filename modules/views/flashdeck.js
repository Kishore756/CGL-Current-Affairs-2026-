// Premium flashcard deck: 3D flip, stacked cards, swipe + keyboard, self-rating, end-of-deck summary.
import { esc } from '../util.js';
import { S, save, touchActivity } from '../store.js';
import { addXP, checkAchievements } from './../progress.js';
import { catName, catIcon } from '../data.js';

const HUES = { appointments: 255, awards: 42, books: 28, national: 215, international: 190, schemes: 150, rankings: 330, sports: 12, defence: 100, scitech: 270, days: 170, economy: 60, environment: 135, summits: 200, artculture: 345, obituary: 220, states: 20, bills: 240 };
const RATE = { forgot: { label: 'Again', icon: '↺', key: '1' }, hard: { label: 'Hard', icon: '◔', key: '2' }, easy: { label: 'Got it', icon: '✓', key: '3' } };
const size = (s) => (s.length > 150 ? 'sm' : s.length > 80 ? 'md' : 'lg');

export function flashDeck(el, t) {
  const cards = t.flash.map(([f, b], i) => ({ id: `${t.id}:f${i}`, f, b }));
  let queue = cards.map((_, i) => i), pos = 0, flipped = false;
  const res = {};
  el.innerHTML = '';
  el.style.setProperty('--h', HUES[t.c] ?? 250);

  const render = () => {
    if (pos >= queue.length) return summary();
    const c = cards[queue[pos]], last = S().flash[c.id];
    el.innerHTML = `<div class="fdeck" tabindex="0" aria-label="Flashcards">
      <div class="fd-top"><span class="fd-cat">${catIcon(t.c)} ${esc(catName(t.c))}</span><span class="fd-count">${pos + 1} <i>/</i> ${queue.length}</span></div>
      <div class="fd-dots">${queue.map((qi, k) => `<b class="${k < pos ? 'done ' + (res[qi] || '') : k === pos ? 'now' : ''}"></b>`).join('')}</div>
      <div class="fd-stage">
        ${pos + 2 < queue.length + 1 && queue.length - pos > 2 ? '<div class="fd-ghost g2"></div>' : ''}${queue.length - pos > 1 ? '<div class="fd-ghost g1"></div>' : ''}
        <div class="fd-card ${flipped ? 'on' : ''}" id="fdc" role="button" aria-pressed="${flipped}">
          <div class="fd-inner">
            <div class="fd-face fd-front"><span class="fd-badge">Question</span><div class="fd-text ${size(c.f)}">${esc(c.f)}</div><span class="fd-hint"><kbd>Space</kbd> or tap to reveal</span></div>
            <div class="fd-face fd-back"><span class="fd-badge ans">Answer</span><div class="fd-text ${size(c.b)}">${esc(c.b)}</div><span class="fd-recap">${esc(c.f.length > 90 ? c.f.slice(0, 88) + '…' : c.f)}</span></div>
          </div>
        </div>
      </div>
      <div class="fd-ctrl">
        <button class="fd-nav" id="fdp" ${pos === 0 ? 'disabled' : ''} aria-label="Previous card">‹</button>
        <div class="fd-rate ${flipped ? 'show' : ''}">${Object.entries(RATE).map(([k, v]) => `<button class="fd-r ${k}" data-r="${k}" ${flipped ? '' : 'tabindex="-1"'}><span>${v.icon}</span>${v.label}<kbd>${v.key}</kbd></button>`).join('')}</div>
        <button class="fd-reveal ${flipped ? '' : 'show'}" id="fdreveal">Reveal answer</button>
        <button class="fd-nav" id="fdn" aria-label="Skip card">›</button>
      </div>
      ${last ? `<div class="fd-last">Last time: <b class="${last.r}">${RATE[last.r]?.label || last.r}</b></div>` : ''}
    </div>`;
    bind();
  };

  const flip = () => { flipped = !flipped; const c = el.querySelector('#fdc'); if (!c) return; c.classList.toggle('on', flipped); el.querySelector('.fd-rate').classList.toggle('show', flipped); el.querySelector('#fdreveal').classList.toggle('show', !flipped); el.querySelectorAll('.fd-r').forEach((b) => (b.tabIndex = flipped ? 0 : -1)); };
  const go = (d) => { pos = Math.max(0, pos + d); flipped = false; render(); anim(d); };
  const anim = (d) => { const c = el.querySelector('#fdc'); if (c) { c.classList.add(d >= 0 ? 'in-r' : 'in-l'); setTimeout(() => c.classList.remove('in-r', 'in-l'), 400); } el.querySelector('.fdeck')?.focus({ preventScroll: true }); };
  const rate = (r) => {
    const c = cards[queue[pos]], s = S(), x = s.flash[c.id] || (s.flash[c.id] = { r, n: 0, forgot: 0, last: 0 });
    x.r = r; x.n++; x.last = Date.now(); if (r === 'forgot') x.forgot++; if (r === 'easy') addXP(1, 'Flashcard recalled');
    res[queue[pos]] = r; touchActivity(1); save(); checkAchievements(); pos++; flipped = false; render(); anim(1);
  };

  function bind() {
    const root = el.querySelector('.fdeck'), card = el.querySelector('#fdc');
    card.addEventListener('click', flip);
    el.querySelector('#fdreveal').addEventListener('click', flip);
    el.querySelector('#fdp').addEventListener('click', () => go(-1));
    el.querySelector('#fdn').addEventListener('click', () => go(1));
    el.querySelectorAll('[data-r]').forEach((b) => b.addEventListener('click', () => rate(b.dataset.r)));
    root.addEventListener('keydown', (e) => {
      if (e.key === ' ' || e.key === 'Enter') { if (e.target.closest('button') && e.target.id !== 'fdc') return; e.preventDefault(); flip(); }
      else if (e.key === 'ArrowRight') go(1); else if (e.key === 'ArrowLeft') go(-1);
      else if (flipped && ['1', '2', '3'].includes(e.key)) rate(['forgot', 'hard', 'easy'][+e.key - 1]);
    });
    let x0 = null;
    card.addEventListener('pointerdown', (e) => { x0 = e.clientX; });
    card.addEventListener('pointerup', (e) => { if (x0 != null && Math.abs(e.clientX - x0) > 60) { e.preventDefault(); go(e.clientX < x0 ? 1 : -1); } x0 = null; });
  }

  function summary() {
    const n = queue.length, easy = Object.values(res).filter((r) => r === 'easy').length, hard = Object.values(res).filter((r) => r === 'hard').length, again = Object.values(res).filter((r) => r === 'forgot').length;
    const p = n ? Math.round((easy / n) * 100) : 0, missed = queue.filter((qi) => res[qi] && res[qi] !== 'easy');
    el.innerHTML = `<div class="fdeck fd-done"><div class="fd-ringw"><div class="ring" style="--p:${p}" data-t="${p}%"></div></div><h3>Deck complete</h3>
      <p class="mut">${easy} confident · ${hard} hard · ${again} to repeat</p>
      <div class="row" style="justify-content:center;margin-top:12px">${missed.length ? `<button class="btn pri" id="fdm">Repeat ${missed.length} missed</button>` : ''}<button class="btn ghost" id="fda">Restart deck</button></div></div>`;
    el.querySelector('#fda')?.addEventListener('click', () => { queue = cards.map((_, i) => i); pos = 0; flipped = false; Object.keys(res).forEach((k) => delete res[k]); render(); });
    el.querySelector('#fdm')?.addEventListener('click', () => { queue = missed; pos = 0; flipped = false; Object.keys(res).forEach((k) => delete res[k]); render(); });
  }
  render();
}
