"""Turn parse_compilation.py output into topics_merged-style records and compare them with the topics already on the site.

Usage: python -I build_new_topics.py <outdir> <raw1.json> [raw2.json ...] [--site <project root>]
Writes <outdir>/new_topics.json (items that are genuinely new), <outdir>/dup_map.json (items that match an
existing topic -> existing id + extra facts) and <outdir>/dedupe_report.txt.
"""
import json, re, sys, math, collections
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import export_data as ex  # noqa: E402

sys.stdout.reconfigure(encoding="utf-8")
ROOT = Path(__file__).resolve().parent.parent
PREFIX = {"appointments": "app", "artculture": "art", "awards": "awa", "books": "boo", "days": "day", "defence": "def", "economy": "eco", "environment": "env",
          "international": "int", "bills": "misc", "national": "nat", "obituary": "obi", "rankings": "ran", "schemes": "sch", "scitech": "sci", "sports": "spo",
          "states": "sta", "summits": "sum"}
WM = re.compile(r"\bI\s*N\s*D\s*O\s*L\s*O\s*G\s*U\s*S\b\s*", re.I)
STOP = ex.STOPW | {"which", "what", "who", "whom", "where", "when", "recently", "following", "correct", "statement", "also", "known", "will", "been", "has", "have"}
THRESH_DUP, THRESH_SIM = 0.62, 0.45     # calibrated on samples, see dedupe_report.txt


def clean(s):
    s = WM.sub("", s or "")
    s = re.sub(r"(?<=[A-Za-z])\ufffd(?=s\b)", "\u2019", s)            # Men<?>s -> Men's
    s = re.sub(r"\ufffd+\s*([A-Za-z0-9][^\ufffd]*?)\s*\ufffd+", "\u2018\\1\u2019", s)  # <?>Name<?> -> quoted
    s = s.replace("\ufffd", " ")
    s = re.sub(r"^(?:[\W_]{1,3}\s+)+", "", s)                              # leading stray symbols
    s = re.sub(r"\s+[?]\s*(?=[A-Z])", " ", s) if re.match(r"^\S{1,12}\s+\?\s", s) else s    # '2026 FIH ? Which ..' leftovers
    return re.sub(r"\s+", " ", s).strip(" *")


def toks(s):
    return [w for w in re.findall(r"[a-z0-9]+", s.lower()) if len(w) > 2 and w not in STOP]


def mk_raw(r):
    q = clean(r["q"]); notes = [clean(x) for x in r["notes"] if clean(x)]
    extra = [clean(x) for x in r.get("notes_extra", []) if clean(x)]
    paras = notes + extra
    mcq = []
    ans = None
    if r["kind"] == "mcq" and r["options"] and r["answer"]:
        ans = "ABCD".index(r["answer"])
        mcq = [{"q": q, "options": [clean(o) for o in r["options"]], "answer": ans, "src": r["src"], "pages": r["pages"]}]
    title = q if q else (paras[0] if paras else "")
    if not q and paras:
        paras = paras[1:] or paras
    if not mcq and q:  # question without a key: keep the notes only, the question is not shown as a fact
        title = paras[0] if paras else q
    return dict(title=title, paras=paras, mcq=mcq, cat=r["cat"], src=r["src"], label=r["label"], pdf=r["pdf"], pages=r["pages"], q=q,
                ans_text=(mcq[0]["options"][ans] if mcq else ""))


def match_text(x):
    return " ".join([x["q"], x["ans_text"], " ".join(x["paras"])])


def main():
    out = Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
    site = Path(sys.argv[sys.argv.index("--site") + 1]) if "--site" in sys.argv else ROOT
    raws = [a for a in sys.argv[2:] if a.endswith(".json")]
    items = []
    for f in raws:
        for r in json.loads(Path(f).read_text(encoding="utf-8")):
            x = mk_raw(r)
            if x["title"]:
                items.append(x)
    ov = json.loads((Path(__file__).parent / "dedupe_overrides.json").read_text(encoding="utf-8"))
    thin = [x for x in items if any(re.search(p, x["title"]) for p in ov["skip_thin_titles"]) and len(" ".join(x["paras"])) < 400 and not x["mcq"]]
    items = [x for x in items if x not in thin]
    manifest = json.loads((site / "data" / "manifest.json").read_text(encoding="utf-8"))
    existing = []
    for m in manifest["months"]:
        existing += json.loads((site / m["file"]).read_text(encoding="utf-8"))
    ids = {t["id"] for t in existing} | {a for t in existing for a in t.get("alias", [])}
    # ---- TF-IDF over existing + new ----
    def etext(t):
        return " ".join([t["t"], " ".join(t["facts"]), " ".join(t.get("ones", [])), " ".join(m["q"] + " " + m["o"][m["a"]] for m in t.get("mcq", [])),
                         " ".join(p for b in t["src"] for p in b.get("paras", []))])
    docs = [toks(etext(t)) for t in existing] + [toks(match_text(x)) for x in items]
    df = collections.Counter(w for d in docs for w in set(d))
    N = len(docs)
    idf = {w: math.log((N + 1) / (c + 1)) + 1 for w, c in df.items()}

    def vec(d):
        c = collections.Counter(d); v = {w: n * idf[w] for w, n in c.items()}
        nrm = math.sqrt(sum(a * a for a in v.values())) or 1
        return {w: a / nrm for w, a in v.items()}
    evecs = [vec(d) for d in docs[:len(existing)]]
    nvecs = [vec(d) for d in docs[len(existing):]]
    inv = collections.defaultdict(list)
    for i, v in enumerate(evecs):
        for w in v:
            inv[w].append(i)

    def best_existing(v):
        sc = collections.Counter()
        for w, a in v.items():
            for i in inv.get(w, ()):
                sc[i] += a * evecs[i][w]
        return sc.most_common(1)[0] if sc else (None, 0.0)
    ETXT = [etext(t).lower() for t in existing]
    YEAR = re.compile(r"\b(20[12]\d)\b")

    def top5(v):
        sc = collections.Counter()
        for w, a in v.items():
            for i in inv.get(w, ()):
                sc[i] += a * evecs[i][w]
        return sc.most_common(5)

    def same_event(x, v, i, s):
        """cosine already high; also require the rare words of the question and the years to agree."""
        et = ETXT[i]
        key = [w for w in set(toks(x["q"] + " " + (x["title"] if not x["q"] else ""))) if idf.get(w, 0) >= 5.2]
        cover = (sum(1 for w in key if w in et) / len(key)) if key else 1.0
        ys = set(YEAR.findall(x["q"] or x["title"]))
        year_ok = (not ys) or any(y in et for y in ys)
        ans_ok = bool(x["ans_text"]) and len(x["ans_text"]) >= 4 and x["ans_text"].lower() in et
        x["_why"] = f"cover={cover:.2f} ans={'Y' if ans_ok else 'n'} missing={[w for w in key if w not in et][:4]}"
        if not year_ok:
            return False
        return cover >= 0.75 and s >= THRESH_SIM and (ans_ok or not x["ans_text"] or s >= 0.6) or s >= 0.85
    idx_of = {t["id"]: i for i, t in enumerate(existing)}
    new, dups, sim, within = [], [], [], []
    keep_v = []
    for x, v in zip(items, nvecs):
        bi, bs = best_existing(v)
        hit = next(((i, s) for i, s in top5(v) if same_event(x, v, i, s)), None)
        if any(re.search(p, x["title"]) for p in ov["force_new"]):
            hit = None; x["_forced"] = "new"
        for pat, tid in ov["force_dup"].items():
            if re.search(pat, x["title"]):
                hit = (idx_of[tid], max(bs, 0.5)); x["_forced"] = "dup"
        # earlier new items
        wj, ws = None, 0.0
        for k, (y, yv) in enumerate(keep_v):
            s = sum(a * yv.get(w, 0) for w, a in v.items())
            if s > ws:
                wj, ws = k, s
        x["_best"], x["_score"] = (existing[bi]["id"] if bi is not None else None), round(bs, 3)
        if hit:
            x["_dup_of"] = existing[hit[0]]["id"]; x["_score"] = round(hit[1], 3); dups.append(x); continue
        if not x.get("_forced") and ws >= 0.7 and ((x["ans_text"] and x["ans_text"] == keep_v[wj][0]["ans_text"]) or ws >= 0.95):
            x["_dup_new"] = keep_v[wj][0]["title"]; within.append(x); continue
        if bs >= 0.35:
            sim.append(x)
        keep_v.append((x, v)); new.append(x)
    # ---- ids ----
    cnt = collections.Counter()
    for i in ids:
        m = re.match(r"ref-([a-z]+)-(\d+)$", i)
        if m:
            cnt[m.group(1)] = max(cnt[m.group(1)], int(m.group(2)))
    topics = []
    for x in new:
        p = PREFIX[x["cat"]]; cnt[p] += 1
        tid = f"ref-{p}-{cnt[p]:03d}"
        topics.append({"id": tid, "month": "ref", "cat": x["cat"], "title": x["title"],
                       "body": [{"src": x["src"], "label": x["label"], "pdf": x["pdf"], "pages": x["pages"], "paras": x["paras"]}] if x["paras"] else
                               [{"src": x["src"], "label": x["label"], "pdf": x["pdf"], "pages": x["pages"], "paras": [x["q"] + " — " + x["ans_text"]] if x["ans_text"] else [x["q"]]}],
                       "source_mcq": x["mcq"], "images": [], "flags": {"conflict_keys": []}, "_pages": x["pages"]})
    (out / "new_topics.json").write_text(json.dumps(topics, ensure_ascii=False, indent=1), encoding="utf-8")
    for x in dups:
        et = ETXT[idx_of[x["_dup_of"]]]
        etoks = set(toks(et))
        extra = []
        for line in x["paras"]:
            tk_ = toks(line)
            if len(tk_) >= 3 and sum(1 for w in tk_ if w in etoks) / len(tk_) < 0.7 and len(line) < 220:
                extra.append(line)
        x["_extra"] = extra[: (6 if not x["mcq"] else 4)]
    dm = [{"existing": x["_dup_of"], "extra": x["_extra"], "score": x["_score"], "title": x["title"], "paras": x["paras"], "mcq": x["mcq"], "src": x["src"], "label": x["label"], "pdf": x["pdf"], "pages": x["pages"]} for x in dups]
    (out / "dup_map.json").write_text(json.dumps(dm, ensure_ascii=False, indent=1), encoding="utf-8")
    byid = {t["id"]: t for t in existing}
    L = [f"skipped as thin: {[x['title'][:40] for x in thin]}", f"items parsed {len(items)}  -> new {len(new)}  duplicates of existing {len(dups)}  duplicates within new files {len(within)}\n",
         "== duplicates of existing (score, new item | existing topic) =="]
    for x in sorted(dups, key=lambda x: x["_score"]):
        L.append(f"{x['_score']:.2f} | {x['title'][:70]} || {byid[x['_dup_of']]['t'][:60]} || {x.get('_why','')}")
    L.append("\n== duplicates within the new files ==")
    for x in within:
        L.append(f"{x['title'][:70]} || {x['_dup_new'][:70]}")
    L.append("\n== kept as new but similar (0.35+) ==")
    for x in sorted(sim, key=lambda x: -x["_score"]):
        L.append(f"{x['_score']:.2f} | {x['title'][:70]} || {byid[x['_best']]['t'][:70]}")
    (out / "dedupe_report.txt").write_text("\n".join(L), encoding="utf-8")
    print(L[0], "similar-but-new:", len(sim))
    print(collections.Counter(t["cat"] for t in topics))


if __name__ == "__main__":
    main()
