# Adding new months safely

The golden rules: **never rebuild, never reset, never reuse an id.** Content updates only add. Your learning progress is stored in your browser, keyed by topic id, so it survives every update as long as ids stay stable.

## Easiest way

Open this repository in Claude Code and say:

> Add December 2026 current affairs from these PDFs: `<paths>`. Follow docs/UPDATE_GUIDE.md.

Claude follows the workflow below and reports the results.

## Workflow

1. **Inspect** – read `data/manifest.json`, count existing topics, check the last entries of `docs/UPDATE_LOG.md`.
2. **Compare** – new items are compared with every existing topic of the same category (title and key-fact similarity). Matches are *not* added again.
3. **Prepare** – parse the new PDFs into a scratch working folder (never inside `data/`):

   ```powershell
   python tools/dump_pdf_text.py "C:\path\DECEMBER 2026.pdf" work\txt\parmar_dec.txt
   python tools/parse_parmar.py work\txt\parmar_dec.txt work\parmar_raw.json
   python tools/build_topics.py work\raw work\topics_merged.json
   python tools/extract_images.py work\topics_merged.json work\txt\sources.json work\images work\images.json.log
   python tools/pick_images.py work             # keeps ONE best picture per topic (same photo is often printed in several PDFs)
   python tools/make_batches.py work\topics_merged.json work\batches
   ```

   Then enrich each batch (explanations, flashcards, quiz) following `docs/ENRICH_BRIEF.md`, writing `work\enriched\bNNN.json`. English only.
4. **Preserve** – `merge_new.py` first writes a zipped backup of `data/` into `backups/`.
5. **Integrate**

   ```powershell
   python tools/merge_new.py work --dry-run     # preview: new, duplicates, source additions
   python tools/merge_new.py work               # apply
   ```

   * new topics go to `data/months/2026-12.json` (created/extended), manifest counts and version are bumped
   * a duplicate is skipped; if the new PDF supplies a source the existing topic lacks, that source is **appended** to it
   * an id that already exists with different content gets a new id; the old one is never overwritten
   * new topics get a priority (High/Medium/Low) from the same rule as the initial build (see `docs/PRIORITY.md`)
   * new images (one per topic) are copied to `assets/images/`, nothing existing is replaced
6. **Validate** – automatic: unique ids, no existing topic lost, no non-English text, every referenced image exists. Failures are printed and logged.
7. **Report** – printed and appended to `docs/UPDATE_LOG.md`: new topics, updated topics (extra sources), duplicates, new images, facts needing verification, issues.

Then commit, push, and Vercel redeploys. Reload the site: progress, XP, streak and schedules are unchanged, and the new month appears with its topics.

## New PYQ papers

Parse with `tools/parse_pyq.py`, then run `tools/export_data.py` only for a fresh build, or add the new questions to `data/pyq.json` with unique ids (`pyq-<subject>-<n>`). Existing PYQ ids must not change (attempt history is keyed by them).

## What never to do

* Do not run `tools/export_data.py` on a populated site to "refresh" it. It regenerates every file and is only for the initial build. Use `merge_new.py`.
* Do not edit topic ids. Do not delete topics; if something is wrong, set `ver.status` to `check` with a note instead.
* Do not commit the source PDFs.

## Restoring

`backups/data-<timestamp>.zip` contains the previous `data/` folder. Extract it over the repository to roll back. User progress is unaffected either way (and can be restored from a Settings backup).

## Same-event topics inside one month

`tools/dup_merges.json` lists topics of the same month that describe the same event (key stays, values are folded in, their old ids live on as `alias`). `merge_new.py` treats an alias id as "already present", so re-importing it never recreates the duplicate.
