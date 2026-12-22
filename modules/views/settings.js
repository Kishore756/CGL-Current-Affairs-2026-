import { esc, toast, confirmBox, fmtTime } from '../util.js';
import { D } from '../data.js';
import { S, save, exportJSON, importJSON, flush } from '../store.js';
import { ACH, levelInfo, LEVELS } from '../progress.js';
import { topicRow } from './common.js';

export function applyTheme() { document.documentElement.dataset.theme = S().settings.theme; document.querySelector('meta[name=theme-color]')?.setAttribute('content', S().settings.theme === 'dark' ? '#0d1020' : '#f5f6fb'); }

export function settingsView(root, q = {}) {
  const s = S(), tab = q.tab || 'general', lv = levelInfo();
  const tabs = [['general', 'General'], ['ach', 'Achievements'], ['verify', 'Verification'], ['sources', 'Sources'], ['updates', 'Update history'], ['guide', 'Adding new months']];
  root.innerHTML = `<h1>Settings & library</h1><div class="tabs">${tabs.map(([k, l]) => `<a class="tab ${tab === k ? 'on' : ''}" href="#/settings?tab=${k}">${l}</a>`).join('')}</div><div id="sb"></div>`;
  const b = root.querySelector('#sb');
  if (tab === 'general') {
    b.innerHTML = `<div class="grid g2"><div class="card"><h3>Appearance & learning</h3>
    <label class="row">Theme <span class="sp"></span><select id="th"><option value="dark" ${s.settings.theme === 'dark' ? 'selected' : ''}>Dark</option><option value="light" ${s.settings.theme === 'light' ? 'selected' : ''}>Light</option></select></label>
    <label class="row" style="margin-top:10px">Questions per topic quiz <span class="sp"></span><select id="ql">${[3, 5, 8, 10].map((n) => `<option ${s.settings.quizLen === n ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
    <label class="row" style="margin-top:10px">Default monthly test difficulty <span class="sp"></span><select id="df">${['easy', 'medium', 'hard'].map((n) => `<option ${s.settings.difficulty === n ? 'selected' : ''}>${n}</option>`).join('')}</select></label></div>
    <div class="card"><h3>Your progress</h3><p class="mut small">Level ${lv.n}: ${esc(lv.name)} · ${s.xp.total} XP · stored in this browser (IndexedDB). Content updates never touch it.</p>
    <div class="row"><button class="btn pri" id="ex">Export backup (.json)</button><label class="btn">Import backup<input type="file" id="im" accept=".json" hidden></label></div><p class="mut small">Backups let you move progress between devices or browsers. Import <b>merges</b> by default, keeping whichever record has more activity.</p>
    <details><summary class="small mut">Danger zone</summary><button class="btn bad sm" id="rs" style="margin-top:8px">Reset all progress</button></details></div></div>
    <div class="card flat" style="margin-top:14px"><b>${D.topics.length} topics · ${D.pyq.length} actual PYQs · content version ${esc(D.manifest?.version || '1')}</b><p class="mut small">Time on topics: ${fmtTime(Object.values(s.topics).reduce((a, r) => a + (r.t || 0), 0))}. Last backup: ${s.lastBackup ? new Date(s.lastBackup).toLocaleString() : 'never'}.</p></div>`;
    b.querySelector('#th').onchange = (e) => { s.settings.theme = e.target.value; applyTheme(); save(); };
    b.querySelector('#ql').onchange = (e) => { s.settings.quizLen = +e.target.value; save(); };
    b.querySelector('#df').onchange = (e) => { s.settings.difficulty = e.target.value; save(); };
    b.querySelector('#ex').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([exportJSON()], { type: 'application/json' })); a.download = `cgl-ca-progress-${new Date().toISOString().slice(0, 10)}.json`; a.click(); s.lastBackup = Date.now(); save(); toast('Backup downloaded'); };
    b.querySelector('#im').onchange = async (e) => { const f = e.target.files[0]; if (!f) return; try { await importJSON(await f.text(), 'merge'); toast('Backup merged into your progress'); settingsView(root, q); } catch (err) { toast('Import failed: ' + err.message, 4000); } };
    b.querySelector('#rs').onclick = async () => { if (await confirmBox('This permanently deletes all progress, XP, quiz history and bookmarks in this browser. Export a backup first if unsure.', 'Delete everything')) { localStorage.removeItem('cglca.state.v1'); indexedDB.deleteDatabase('cgl-ca-lab'); setTimeout(() => location.reload(), 300); } };
  } else if (tab === 'ach') {
    b.innerHTML = `<div class="grid g3">${ACH.map((a) => `<div class="card flat ${s.ach[a.id] ? 'hl' : ''}" style="${s.ach[a.id] ? '' : 'opacity:.6'}"><b>${s.ach[a.id] ? '🏆' : '🔒'} ${esc(a.n)}</b><p class="small mut">${esc(a.d)}</p>${s.ach[a.id] ? `<span class="chip ok">${new Date(s.ach[a.id]).toLocaleDateString()}</span>` : ''}</div>`).join('')}</div>
    <div class="sec-title"><h2>Levels</h2></div><div class="pill-row">${LEVELS.map(([n, x]) => `<span class="pill ${s.xp.total >= x ? 'on' : ''}">${esc(n)} · ${x} XP</span>`).join('')}</div><p class="mut small">XP is earned for completing topics, answering correctly, revising and finishing quizzes — never for merely opening pages.</p>`;
  } else if (tab === 'verify') {
    const chk = D.topics.filter((t) => t.ver?.status === 'check');
    b.innerHTML = `<div class="card flat"><b>Verification policy</b><p class="small mut">Every topic carries one of: <span class="tag src">Source-derived</span> (taken from your PDFs), <span class="tag edu">Educational explanation</span> (added context, clearly separated), or <span class="tag warn">Needs verification</span> (conflicting, truncated, or unclear in the source). External web verification was <b>not</b> run systematically; where a fact looked doubtful it was flagged rather than silently corrected. Check flagged items against an official source (PIB, official ministry or organisation sites) before relying on them.</p></div>
    <div class="sec-title"><h2>${chk.length} topics flagged</h2></div><div class="tlist">${chk.map((t) => `<div>${topicRow(t)}<div class="small mut" style="padding:2px 12px 10px 76px">${esc(t.ver.note || '')}</div></div>`).join('') || '<div class="empty">Nothing flagged.</div>'}</div>`;
  } else if (tab === 'sources') {
    b.innerHTML = `<p class="mut">Source PDFs are never modified. Each topic lists the PDF name and page numbers it came from. Original PDFs are not bundled in this site.</p><div class="tlist">${(D.sources || []).map((x) => `<div class="card flat"><b>${esc(x.name)}</b><div class="small mut">${esc(x.kind)} · ${x.topics ?? '—'} topics${x.pages ? ' · ' + x.pages + ' pages' : ''}</div></div>`).join('')}</div>`;
  } else if (tab === 'updates') {
    b.innerHTML = `<div class="tlist">${(D.updates || []).slice().reverse().map((u) => `<div class="card flat"><div class="row"><b>${esc(u.title)}</b><span class="sp"></span><span class="chip">${esc(u.date)}</span></div><p class="small mut">${esc(u.summary)}</p><ul class="small">${(u.items || []).map((i) => `<li>${esc(i)}</li>`).join('')}</ul></div>`).join('') || '<div class="empty">No updates recorded.</div>'}</div>`;
  } else {
    b.innerHTML = `<div class="card"><h3>Adding December 2026 (or any later month) safely</h3><p class="small">Your progress lives in the browser, separate from the content files, so a content update can never reset it. Topic IDs are permanent. The update tool only <b>adds</b> new topics, and reports duplicates and conflicts instead of overwriting verified content.</p>
    <ol class="small"><li>Put the new PDF(s) in a folder and ask Claude Code: “add December 2026 current affairs from these PDFs”.</li><li>It inspects the existing project, compares the new items against all existing topics (title, entities, date), and prepares only genuinely new topics.</li><li>It writes <code>data/months/2026-12.json</code>, updates the manifest and appends to <code>data/updates.json</code> — existing topics, IDs, source references and image mappings are untouched.</li><li>It validates (unique IDs, English-only, images exist) and gives you a report: new topics, updated topics, duplicates, new images, facts needing verification, issues.</li><li>Commit and deploy. Reload the site — progress, XP, streak, schedules and bookmarks are preserved.</li></ol><p class="small mut">Full instructions are in <code>docs/UPDATE_GUIDE.md</code> in the repository.</p></div>`;
  }
}
