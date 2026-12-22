import { esc, debounce } from '../util.js';
import { D, search, snippet, catName, monthLabel } from '../data.js';
import { topicRow, catOptions, monthOptions, empty, pager, bindPager } from './common.js';

const FIELDS = [['all', 'Everything'], ['keywords', 'Titles & facts'], ['people', 'Personalities'], ['orgs', 'Organisations'], ['dates', 'Dates']];

export function searchView(root, q = {}) {
  const term = q.q || '', cat = q.cat || '', month = q.month || '', field = q.f || 'all', page = +(q.p || 1), per = 25;
  root.innerHTML = `<h1>Search</h1><div class="card flat"><div class="row"><input id="sq" type="search" placeholder="Search topics, people, organisations, dates, keywords…" value="${esc(term)}" style="flex:1;min-width:220px" autofocus>
  <select id="sf">${FIELDS.map(([k, l]) => `<option value="${k}" ${k === field ? 'selected' : ''}>${l}</option>`).join('')}</select><select id="sc">${catOptions(cat)}</select><select id="sm">${monthOptions(month)}</select></div></div><div id="sres"></div>`;
  const go = (over = {}) => { const p = new URLSearchParams({ q: root.querySelector('#sq').value, cat: root.querySelector('#sc').value, month: root.querySelector('#sm').value, f: root.querySelector('#sf').value, p: 1, ...over }); [...p.keys()].forEach((k) => !p.get(k) && p.delete(k)); location.hash = '#/search?' + p; };
  const run = debounce(() => go(), 350);
  root.querySelector('#sq').oninput = run; ['#sf', '#sc', '#sm'].forEach((s) => root.querySelector(s).onchange = () => go());
  const out = root.querySelector('#sres');
  if (!term.trim()) { out.innerHTML = empty('Type a name, scheme, place, award, date or keyword. Try “NITI Aayog”, “Padma”, “RBI” or “2026 summit”.'); return; }
  const res = search(term, { cat, month, field, limit: 500 });
  out.innerHTML = `<div class="mut small" style="margin:10px 0">${res.length} result${res.length === 1 ? '' : 's'}${res.length === 500 ? ' (showing the top 500)' : ''}</div><div class="tlist">${res.slice((page - 1) * per, page * per).map((t) => `<div>${topicRow(t)}<div class="small mut" style="padding:2px 12px 8px 76px">${snippet(t, term)}</div></div>`).join('') || empty('No topics match. Try fewer or different words.')}</div>${pager(res.length, page, per)}`;
  bindPager(out, (n) => go({ p: n }));
}
