// App shell: boot, hash router, navigation, global chips.
import { $, esc, toast } from './modules/util.js';
import { initStore, S, onChange, flush, currentStreak } from './modules/store.js';
import { loadAll, D } from './modules/data.js';
import { levelInfo, checkAchievements, ensureDaily, dueTopics } from './modules/progress.js';
import { dashboard } from './modules/views/dashboard.js';
import { monthsView, monthView } from './modules/views/months.js';
import { libraryView } from './modules/views/library.js';
import { topicView } from './modules/views/topic.js';
import { quizHub, quizTopic, quizCumulative, quizCategory, quizMonth, quizMistakes } from './modules/views/quizview.js';
import { revisionView } from './modules/views/revision.js';
import { pyqView } from './modules/views/pyq.js';
import { analyticsView } from './modules/views/analytics.js';
import { searchView } from './modules/views/search.js';
import { gamesView } from './modules/views/games.js';
import { settingsView, applyTheme } from './modules/views/settings.js';

const NAV = [
  ['dashboard', '🏠', 'Dashboard'], ['months', '🗓️', 'Months'], ['library', '📚', 'Topic library'], ['revision', '🔁', 'Revision centre'],
  ['quiz', '🎯', 'Quizzes'], ['pyq', '📝', 'PYQ practice'], ['games', '🧩', 'Challenges'], ['analytics', '📊', 'Analytics'], ['search', '🔎', 'Search'], ['settings', '⚙️', 'Settings'],
];

function parse() {
  const raw = location.hash.replace(/^#\/?/, ''), [path, qs] = raw.split('?'), parts = path.split('/').filter(Boolean).map(decodeURIComponent);
  const q = Object.fromEntries(new URLSearchParams(qs || '')); return { parts, q };
}

let cleanup = null;
function route() {
  const { parts, q } = parse(), view = $('#view'); const [a, b, c] = parts;
  if (cleanup) { try { cleanup(); } catch { /* ignore */ } cleanup = null; }
  window.scrollTo(0, 0); document.body.classList.remove('nav-open');
  try {
    switch (a || 'dashboard') {
      case 'dashboard': dashboard(view); break;
      case 'months': monthsView(view); break;
      case 'month': monthView(view, b, q); break;
      case 'library': libraryView(view, b || '', q); break;
      case 'topic': cleanup = topicView(view, b, q) || null; break;
      case 'quiz':
        if (!b) quizHub(view); else if (b === 'topic') quizTopic(view, c); else if (b === 'cumulative') quizCumulative(view, c); else if (b === 'category') quizCategory(view, c);
        else if (b === 'month') quizMonth(view, c, q); else if (b === 'mistakes') quizMistakes(view); else quizHub(view); break;
      case 'revision': revisionView(view, q); break;
      case 'pyq': pyqView(view, q); break;
      case 'analytics': analyticsView(view, q); break;
      case 'games': gamesView(view, q); break;
      case 'search': searchView(view, q); break;
      case 'settings': settingsView(view, q); break;
      default: view.innerHTML = `<div class="empty">Page not found. <a href="#/dashboard">Go to dashboard</a></div>`;
    }
  } catch (e) { console.error(e); view.innerHTML = `<div class="empty"><b>Something went wrong showing this page.</b><p class="mut small">${esc(e.message)}</p><a class="btn" href="#/dashboard">Dashboard</a></div>`; }
  paintNav(a || 'dashboard');
}

function paintNav(cur) {
  const key = { month: 'months', topic: 'library' }[cur] || cur; const due = D.ready ? dueTopics().length : 0;
  $('#nav').innerHTML = NAV.map(([k, ic, l]) => `<a href="#/${k}" class="${k === key ? 'on' : ''}"><span>${ic}</span>${l}${k === 'revision' && due ? `<em class="badge">${due}</em>` : ''}</a>`).join('');
}
function chips() {
  const s = S(), lv = levelInfo(), st = currentStreak();
  $('#streak-chip').textContent = `🔥 ${st} day${st === 1 ? '' : 's'}`; $('#xp-chip').textContent = `⭐ ${s.xp.total} XP`;
  $('#xpmini').innerHTML = `<div class="small"><b>Lv ${lv.n}</b> · ${esc(lv.name)}</div><div class="prog"><i style="width:${lv.pct}%"></i></div>`;
}

async function boot() {
  const msg = $('#boot-msg'), bar = $('#boot-bar');
  try {
    await initStore(); applyTheme();
    await loadAll((p, m) => { bar.style.width = Math.round(p * 100) + '%'; msg.textContent = m; });
    ensureDaily(); checkAchievements();
  } catch (e) {
    console.error(e); msg.innerHTML = `Could not load the library.<br><span class="small">${esc(e.message)}</span><br><small>If you opened index.html directly from disk, serve the folder over HTTP (e.g. <code>python -m http.server</code>).</small>`; return;
  }
  $('#boot').remove(); $('#app').hidden = false;
  onChange(chips); chips();
  const toggleTheme = () => { S().settings.theme = S().settings.theme === 'dark' ? 'light' : 'dark'; applyTheme(); flush(); };
  $('#theme-btn').onclick = toggleTheme; $('#theme-top').onclick = toggleTheme;
  const setNav = (open) => { document.body.classList.toggle('nav-open', open); $('#side').classList.toggle('open', open); $('#menu-btn').setAttribute('aria-expanded', open); };
  $('#menu-btn').onclick = () => setNav(!$('#side').classList.contains('open'));
  $('#scrim').onclick = () => setNav(false);
  $('#side').addEventListener('click', (e) => { if (e.target.closest('a')) setNav(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setNav(false); });
  window.addEventListener('hashchange', () => setNav(false));
  $('#search-form').onsubmit = (e) => { e.preventDefault(); const v = $('#search-box').value.trim(); if (v) location.hash = '#/search?q=' + encodeURIComponent(v); };
  window.addEventListener('hashchange', route);
  if (!location.hash) location.hash = '#/dashboard'; else route();
  if ('serviceWorker' in navigator && location.protocol.startsWith('http') && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') { /* no service worker: content must always be fresh */ }
}
boot();
