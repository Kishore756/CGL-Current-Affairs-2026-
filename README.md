# SSC CGL Current Affairs Lab

A personal learning, retention and PYQ-preparation platform for SSC CGL current affairs. It is a **static site** (plain HTML, CSS and JavaScript modules, no build step), so it deploys as-is to Vercel, Netlify or GitHub Pages.

> **Private use only.** The topic text and images are derived from commercial coaching PDFs. Keep this repository private and do not publish the deployed site publicly.

## What is inside

| Area | What it does |
|---|---|
| Dashboard | Progress, streak, XP, daily missions, due revision, weak categories, "what to study next" |
| Months | January to December 2026 (December is ready and empty), per-month topics, notes, performance and monthly test |
| Topic library | 19 categories, every topic stored once, filters and search |
| Topic page | Story, background, exam facts, static GK link, memory aid, quick revision, flashcards, images, sources and verification status. Learn / Revision modes |
| Quizzes | Level 1 topic quiz, Level 2 cumulative (every 5 topics), Level 3 category master test, Level 4 monthly test |
| Revision centre | Spaced repetition (about day 1/3/6/14/29, adaptive), due/overdue, weak topics, mistake bank, difficult facts, bookmarks |
| PYQ | 1,320 actual SSC CGL Tier-1 questions with filters, practice, timed test and performance analysis. Never mixed with generated questions |
| Challenges | Match the following, identify from image, fill the blank |
| Analytics | Accuracy by category, weak topics, repeated mistakes, score trend, and an evidence-labelled exam-trends page |
| Settings | Theme, backup export/import, achievements, verification queue, sources, update history |

Your progress (status, XP, streak, quiz history, bookmarks, schedules) lives in your browser (IndexedDB with a localStorage mirror) and is **never** overwritten by content updates. Use *Settings > Export backup* to move it between devices.

## Run locally

```powershell
python -m http.server 8765
```

Open <http://localhost:8765>. (Opening `index.html` directly from disk will not work because the app loads JSON files.)

## Deploy

Push to GitHub, import the repository in Vercel as a static project (no build command, output directory = repository root).

## Layout

```
index.html, styles.css, app.js     app shell and router
modules/                           store, data, progress, quiz runner, views/
data/manifest.json                 months, categories, file list, content version
data/months/YYYY-MM.json, ref.json topics (one file per month; ref = reference & background)
data/pyq.json, trends.json, sources.json, updates.json
assets/images/<month>/             educational images extracted from the PDFs
tools/                             Python pipeline (parse, merge, enrich, export, incremental update)
docs/                              UPDATE_GUIDE.md, UPDATE_LOG.md, ENRICH_BRIEF.md
```

## Adding a new month later

See [docs/UPDATE_GUIDE.md](docs/UPDATE_GUIDE.md). Short version: ask Claude Code to "add December 2026 current affairs from these PDFs". It follows Inspect, Compare, Prepare, Preserve, Integrate, Validate, Report and only ever **adds**.

## Honest limitations

- Facts are taken from your PDFs. Educational background and static GK points are added by the platform and are labelled as such. Systematic external web verification was **not** performed; items that looked inconsistent are flagged "Needs verification" instead of silently corrected.
- Hindi text baked into photographs cannot be detected automatically, so a few images may still carry Hindi. Hand-written annotation layers were dropped where they were separate overlays; annotations burnt into a picture are kept as-is.
- Exam-trend figures are observed counts from the supplied PYQ e-book, not predictions.
