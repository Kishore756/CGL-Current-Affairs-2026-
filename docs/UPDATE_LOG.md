# Update log

Every content update appends a section here (written by tools/merge_new.py).

## 2026-12-22 — Initial import (January to November 2026)
- topics created from monthly books and annual compilations; duplicates merged, sources retained per topic
- PYQs imported from the SSC CGL Tier-1 GK e-book
- December 2026 created as an empty month

## 2026-12-23 - Refinement 1
- 35 same-month duplicate topics folded into their twins (2802 -> 2767 topics); ids kept as aliases.
- Images reduced to one best picture per topic (1935 images); captions removed.
- Source/verification block hidden unless a topic is flagged (169 flagged).
- Priority recomputed from PYQ evidence (see docs/PRIORITY.md).
- Flashcards redesigned.

## 2026-12-23 - Completeness audit
- Line-by-line comparison of all monthly books and compilations with the site: >99% covered before fixes.
- 9 lost Indologus items recovered (tools/fill_gaps.py); 46 missing lines patched into topics (tools/gap_patches.json).
- 5 PYQs lost at page breaks added (tools/pyq_extra.json); PYQ bank = 1,325 = the e-book's own count.
- Topics now 2,773 after same-month duplicate folding.
