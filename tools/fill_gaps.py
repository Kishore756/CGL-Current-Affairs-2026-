"""Completeness audit + gap filler.

Compares every line of the source text dumps (txt/*.txt made by dump_pdf_text.py) with what the site holds and
  * turns Indologus pages whose item was lost by the parser into NEW topics (written to <out>/topics_merged.json + batches/b001.json,
    ready for enrichment and tools/merge_new.py),
  * turns every other missing line into a patch (tools/gap_patches.json) that export_data.py appends to the matching topic.

Usage: python -I fill_gaps.py <txt_dir> <ind_raw.json> <topics_merged.json> <out_dir>
"""
import collections, glob, json, re, sys
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")
sys.path.insert(0, str(Path(__file__).parent))
from common import has_dev  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
TXT, IND_RAW, MERGED, OUT = Path(sys.argv[1]), Path(sys.argv[2]), Path(sys.argv[3]), Path(sys.argv[4])
norm = lambda s: re.sub(r"[^a-z0-9]", "", s.lower())
PREFIX = {"appointments": "app", "artculture": "art", "awards": "awa", "books": "boo", "days": "day", "defence": "def", "economy": "eco", "environment": "env", "international": "int", "bills": "misc",
          "national": "nat", "obituary": "obi", "rankings": "ran", "schemes": "sch", "scitech": "sci", "sports": "spo", "states": "sta", "summits": "sum"}
IND_CAT = {("1797953754", 49): "national", ("1797953754", 69): "scitech", ("1797953787", 24): "bills", ("1797954112", 42): "international",
           ("1797954128", 26): "national", ("1797954128", 73): "schemes", ("1797954128", 81): "schemes", ("1797954128", 127): "environment", ("1797954178", 20): "schemes"}
KEY = {"parmar_jan": "parmar_jan", "parmar_feb": "parmar_feb", "parmar_mar": "parmar_mar", "parmar_apr": "parmar_apr", "parmar_may": "parmar_may", "parmar_jun": "parmar_jun",
       "parmar_jul": "parmar_jul", "parmar_aug": "parmar_aug", "parmar_sep": "parmar_sep", "parmar_oct": "parmar_oct", "parmar_nov": "parmar_nov", "shot_1st": "shot1", "comp_1796110180": "shot2"}


def pages_of(path):
    parts = re.split(r"<<<PAGE (\d+)>>>", Path(path).read_text(encoding="utf-8"))
    return {int(p): t.split("\n") for p, t in zip(parts[1::2], parts[2::2])}


def main():
    merged = json.loads(MERGED.read_text(encoding="utf-8"))
    hay = []
    for t in merged:
        for b in t["body"]:
            hay += b["paras"]
        hay.append(t["title"])
        for m in t.get("source_mcq", []):
            hay += [m["q"]] + m["options"]
    # also what the live site holds (enriched + merged text)
    for f in glob.glob(str(ROOT / "data" / "months" / "*.json")):
        for t in json.loads(Path(f).read_text(encoding="utf-8")):
            for b in t["src"]:
                hay += b["paras"]
            hay += [t["t"]] + t["facts"] + t["ones"] + [t["story"], t["bg"]]
    H = norm(" ".join(hay))
    covered = lambda l: any(l[k:k + 24] in H for k in {0, max(0, len(l) // 2 - 12), max(0, len(l) - 24)})

    ind_month = {}
    for x in json.loads(IND_RAW.read_text(encoding="utf-8")):
        ind_month[x["src"]] = x["month"]
    topics_by_src = collections.defaultdict(list)
    for t in merged:
        for b in t["body"]:
            topics_by_src[b["src"]].append((t, b))

    new_topics, patches, report = [], collections.defaultdict(list), []
    for f in sorted(glob.glob(str(TXT / "*.txt"))):
        name = Path(f).stem
        if name in ("notes", "sscgl_ebook"):
            continue
        pg = pages_of(f)
        for p, lines in pg.items():
            L = [(i, l.strip()) for i, l in enumerate(lines) if len(norm(l)) >= 30 and "PARMAR SSC CURRENT AFFAIRS" not in l.upper() and not has_dev(l)]
            miss = [(i, l) for i, l in L if not covered(norm(l))]
            miss = [(i, l) for i, l in miss if sum(c.isupper() for c in l) < 0.8 * max(1, sum(c.isalpha() for c in l))]   # ALL-CAPS lines are section headers
            if not miss:
                continue
            if name.startswith("ind_"):
                src = name[4:]
                if len(miss) >= 3 and (src, p) in IND_CAT:
                    eng = [l.strip() for l in lines if l.strip() and not has_dev(l) and l.strip() != "I N D O L O G U S"]
                    new_topics.append({"src": src, "page": p, "month": ind_month[src], "cat": IND_CAT[(src, p)], "lines": eng})
                    continue
                if len(miss) < 3:      # only a wrapped question line: the same fact is already on the site from the other book
                    continue
                key = "ind_" + src
            else:
                key = KEY[name]
            # patch: attach to the topic whose source block on this page best matches the neighbouring lines
            ctx = set(re.findall(r"[a-z0-9]{4,}", " ".join(l for _, l in L[max(0, 0):]).lower()))
            best, bs = None, -1
            for t, b in topics_by_src.get(key, []):
                if p in b["pages"] or (b["pages"] and b["pages"][0] <= p <= b["pages"][-1]):
                    toks = set(re.findall(r"[a-z0-9]{4,}", " ".join(b["paras"]).lower()))
                    s = len(ctx & toks) / (len(toks) + 1)
                    if s > bs:
                        best, bs = t, s
            if best is None:   # page not covered by any block: attach to the nearest block of the same source
                cand = [(min(abs(p - q) for q in b["pages"]), -len(ctx & set(re.findall(r"[a-z0-9]{4,}", " ".join(b["paras"]).lower()))), t["id"], t) for t, b in topics_by_src.get(key, []) if b["pages"]]
                if cand:
                    best = min(cand, key=lambda c: c[:3])[3]
            if best is None:
                report.append(("UNPLACED", name, p, [l for _, l in miss]))
                continue
            patches[best["id"]] += [l for _, l in miss]
            report.append(("patch", name, p, best["id"], len(miss)))

    # ---- new topics for lost Indologus items ----
    existing_nums = collections.defaultdict(int)
    for f in glob.glob(str(ROOT / "data" / "months" / "*.json")):
        for t in json.loads(Path(f).read_text(encoding="utf-8")):
            for i in [t["id"]] + t.get("alias", []):
                mo, c, n = i.rsplit("-", 2)
                existing_nums[(mo, c)] = max(existing_nums[(mo, c)], int(n))
    labels = {}
    for t in merged:
        for b in t["body"]:
            labels[b["src"]] = (b["label"], b["pdf"])
    topics, batch = [], []
    for nt in new_topics:
        mo = nt["month"].replace("-", "")
        pre = PREFIX[nt["cat"]]
        existing_nums[(mo, pre)] += 1
        tid = f"{mo}-{pre}-{existing_nums[(mo, pre)]:03d}"
        text = "\n".join(nt["lines"])
        # split question / options / answer / notes
        m = re.search(r"^(.*?)\n\s*A\.\s*(.*?)\n\s*B\.\s*(.*?)\n\s*C\.\s*(.*?)\n\s*(?:D\.\s*(.*?)\n)?\s*Ans\s*[:\-]\s*([A-D])\b(.*)$", text, re.S)
        mcq, notes = None, text
        if m:
            q = " ".join(m.group(1).split())
            opts = [" ".join((m.group(i) or "").split()) for i in (2, 3, 4, 5)]
            if q and all(opts):
                mcq = {"q": q, "options": opts, "answer": "ABCD".index(m.group(6))}
                notes = m.group(7)
        paras = [" ".join(x.split()) for x in notes.split("\n") if x.strip()]
        title = (mcq["q"] if mcq else paras[0])[:90]
        label, pdf = labels.get("ind_" + nt["src"], (f"Indologus {nt['month']} Current Affairs", nt["src"] + ".pdf"))
        topics.append({"id": tid, "month": nt["month"], "cat": nt["cat"], "title": title, "source_mcq": ([{"q": mcq["q"], "options": mcq["options"], "answer": mcq["answer"], "src": "ind_" + nt["src"], "pages": [nt["page"]]}] if mcq else []),
                       "body": [{"src": "ind_" + nt["src"], "label": label, "pdf": pdf, "pages": [nt["page"]], "paras": paras}], "images": [], "flags": {"conflict_keys": []}})
        batch.append({"id": tid, "cat": nt["cat"], "month": nt["month"], "draft_title": title, "text": f"[{label}] " + " | ".join(paras),
                      **({"mcq": {"q": mcq["q"], "options": mcq["options"], "answer": mcq["options"][mcq["answer"]]}} if mcq else {})})
    OUT.mkdir(parents=True, exist_ok=True); (OUT / "batches").mkdir(exist_ok=True)
    (OUT / "topics_merged.json").write_text(json.dumps(topics, ensure_ascii=False, indent=1), encoding="utf-8")
    (OUT / "batches" / "b001.json").write_text(json.dumps(batch, ensure_ascii=False, indent=1), encoding="utf-8")
    gp = ROOT / "tools" / "gap_patches.json"
    old = json.loads(gp.read_text(encoding="utf-8")) if gp.exists() else {}
    for k, v in patches.items():          # keep earlier patches (they count as covered once exported)
        old[k] = list(dict.fromkeys(old.get(k, []) + v))
    gp.write_text(json.dumps(old, ensure_ascii=False, indent=1), encoding="utf-8")
    patches = old
    print(f"new topics for lost items: {len(topics)}   patched topics: {len(patches)}   lines patched: {sum(len(v) for v in patches.values())}")
    for r in report:
        if r[0] == "UNPLACED":
            print(r)


if __name__ == "__main__":
    main()
