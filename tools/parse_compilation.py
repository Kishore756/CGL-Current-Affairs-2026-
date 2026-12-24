"""Parse an Indologus-style *topic compilation* (MCQ page + notes, plus list/table pages) into raw topic records.

Usage: python -I parse_compilation.py <pages.txt> <src_key> <label> <pdf_name> <default_cat> <out.json> [--standalone]
  pages.txt   output of dump_pdf_rows.py
  --standalone  every notes page becomes its own topic (use for notes-style PDFs such as the Nobel one);
                otherwise a notes page that directly follows an MCQ page is attached to that MCQ's topic.
Practice MCQs that carry no answer key are skipped (their facts are on the notes pages) and reported.
English only: Devanagari lines are dropped."""
import json, re, sys
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
sys.path.insert(0, str(Path(__file__).parent))
from common import *  # noqa: E402,F401  (has_dev, strip_dev, BULLET_RE)
from parse_indologus import clean_lines, is_tag, join_notes  # noqa: E402

path, src, label, pdf, cat, out = sys.argv[1:7]
standalone = "--standalone" in sys.argv
text = Path(path).read_text(encoding="utf-8")
topics, skipped = [], []
for p in text.split("<<<PAGE ")[1:]:
    num = int(p.split(">>>")[0]); body = p.split(">>>", 1)[1]
    if num == 1:
        continue
    lines = clean_lines(body)
    if not lines:
        continue
    ai = next((i for i, l in enumerate(lines) if re.match(r"Ans\s*:", l)), None)
    oi = next((i for i, l in enumerate(lines) if re.match(r"A[.)]\s", l)), None)
    if ai is None and oi is not None and sum(bool(re.match(r"[B-D][.)]\s", l)) for l in lines) >= 2:
        skipped.append((num, " ".join(lines[:3])[:80])); continue          # practice MCQ without answer key
    if ai is None:                                                          # notes / list page
        notes = join_notes([l for l in lines if not is_tag(l)])
        if not notes:
            continue
        if not standalone and topics and topics[-1]["pages"][-1] == num - 1 and topics[-1]["kind"] != "notes":
            topics[-1]["notes_extra"].extend(notes); topics[-1]["pages"].append(num); continue
        topics.append(dict(kind="notes", page=num, pages=[num], q="", options=[], answer=None, tag=None, notes=notes, notes_extra=[]))
        continue
    m = re.match(r"Ans\s*:\s*([A-D])", lines[ai])
    ans = m.group(1) if m else None
    if oi is None:
        continue
    # option lines: A, B, C (, D) in order, wherever they sit
    oidx, want = [], 0
    for k in range(oi, len(lines)):
        mm = re.match(r"([A-D])[.)]\s*(.*)", lines[k])
        if mm and mm.group(1) == "ABCD"[want] and k != ai:
            oidx.append(k); want += 1
            if want == 4:
                break
    if len(oidx) < 3 or (ans and "ABCD".index(ans) >= len(oidx)):
        skipped.append((num, "MCQ with fewer than 3 options: " + " ".join(lines[:2])[:60])); continue
    used = {ai} | set(oidx)
    opts = []
    for n, k in enumerate(oidx):
        txt = re.match(r"[A-D][.)]\s*(.*)", lines[k]).group(1).strip()
        end = oidx[n + 1] if n + 1 < len(oidx) else (ai if ai > k else k + 1)
        for j in range(k + 1, end):
            if j in used or is_tag(lines[j]) or BULLET_RE.match(lines[j]):
                break
            txt += " " + lines[j]; used.add(j)
        opts.append(txt)
    if ai == 0:
        qidx = [j for j in range(1, oidx[0]) if not is_tag(lines[j])]
    else:
        qidx = [j for j in range(0, min(ai, oidx[0])) if not is_tag(lines[j])]
    used |= set(qidx)
    q = " ".join(lines[j] for j in qidx).strip()
    tag = " ".join(l for l in lines if is_tag(l)) or None
    notes_lines = [lines[j] for j in range(len(lines)) if j not in used and not is_tag(lines[j])]
    topics.append(dict(kind="mcq", page=num, pages=[num], q=q, options=opts, answer=ans, tag=tag, notes=join_notes(notes_lines), notes_extra=[]))
for t in topics:
    t.update(src=src, label=label, pdf=pdf, cat=cat)
Path(out).write_text(json.dumps(topics, ensure_ascii=False, indent=1), encoding="utf-8")
print(f"{src}: {len(topics)} topics ({sum(t['kind']=='mcq' for t in topics)} MCQ pages, {sum(t['kind']=='notes' for t in topics)} notes pages); skipped {len(skipped)}")
for s in skipped:
    print("   skipped p%d: %s" % s)
