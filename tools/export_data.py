"""Build the site's data/ files from the pipeline outputs.

Usage: python export_data.py <workdir> [--out <project root>]
  <workdir> holds topics_merged.json, enriched/*.json, images.json (+ images/), pyq_raw.json.

Safe to re-run: it regenerates data/*.json and copies images; it never touches user progress
(which lives in the browser).  Existing topic ids are never changed.
"""
import json, math, re, shutil, sys, collections, datetime
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from common import CATEGORIES, has_dev, strip_dev  # noqa: E402

sys.stdout.reconfigure(encoding="utf-8")
ROOT = Path(__file__).resolve().parent.parent
TODAY = datetime.date.today().isoformat()
VERSION = "1.0.0"

ICONS = dict(appointments="👤", awards="🏅", books="📖", national="🇮🇳", international="🌍", schemes="🏛️", rankings="📈", sports="🏆",
             defence="🛡️", scitech="🔬", days="📅", economy="💰", environment="🌿", summits="🤝", organisations="🏢", misc="🗂️",
             artculture="🎭", obituary="🕊️", states="🗺️", bills="📜")
MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]
STOPW = set("the a an of in on at to for and or by with from is are was were be as it its this that which who has have had will been into than their his her they them also not but all new one two first more most other".split())
ORGKW = re.compile(r"\b(Ministry|Bank|Commission|Authority|Council|Organi[sz]ation|Forum|Committee|Board|Institute|Agency|Union|Association|Court|Aayog|ISRO|DRDO|NASA|RBI|SEBI|UN|UNESCO|WHO|IMF|WTO|NATO|BRICS|ASEAN|SCO|G20|G7|Corporation|Department|Federation|Council|University|Parliament|Army|Navy|Force|Government|Limited|Ltd|Fund|Mission|Yojana|Scheme|Authority|Treasury|Cabinet)\b")
NOTNAME = set("India Indian Union Government State Prime Minister President Chief Court Supreme High World Day National International United Nations Bank Ministry Central Asia Asian Africa Europe American Test Cup Games Open League Series Trophy Award Prize Scheme Mission Yojana Project Fund Rs Crore Lakh Also Source Theme Headquarters Capital Currency Founded Launched Recently Recent".split())
NAMEPAT = re.compile(r"\b([A-Z][a-z]{2,}(?:\s+[A-Z][a-z.]{1,}){1,2})\b")
DATEPAT = re.compile(r"\b(\d{1,2}(?:st|nd|rd|th)?\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?(?:\s+\d{4})?|(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+\d{1,2}(?:,\s*\d{4})?)\b")


def jload(p, default=None):
    try:
        return json.loads(Path(p).read_text(encoding="utf-8"))
    except FileNotFoundError:
        return default


def clean(v):
    """Strip any Devanagari from every string (English-only policy). Returns (value, n_changed)."""
    n = 0
    if isinstance(v, str):
        if has_dev(v):
            n += 1
            v = strip_dev(v)
        return v, n
    if isinstance(v, list):
        out = []
        for x in v:
            y, k = clean(x); n += k; out.append(y)
        return out, n
    if isinstance(v, dict):
        out = {}
        for a, x in v.items():
            y, k = clean(x); n += k; out[a] = y
        return out, n
    return v, 0


def month_label(m):
    return "Reference & Background" if m == "ref" else f"{MONTHS[int(m[5:]) - 1]} {m[:4]}"


def entities(rec):
    text = " . ".join([rec["t"]] + rec["facts"] + rec["ones"] + [rec["story"]])
    people, orgs = [], []
    for m in NAMEPAT.finditer(text):
        s = m.group(1).strip(" .")
        words = s.split()
        if words[0] in NOTNAME or words[0] in STOPW or len(s) > 40:
            continue
        if ORGKW.search(s):
            orgs.append(s)
        elif not any(w in NOTNAME for w in words):
            people.append(s)
    for m in re.finditer(r"\b(?:[A-Z]{2,6})\b", text):
        w = m.group(0)
        if w in ("ISRO", "DRDO", "RBI", "SEBI", "NITI", "UNESCO", "WHO", "IMF", "WTO", "NATO", "BRICS", "ASEAN", "SCO", "NASA", "AIIB", "NABARD", "SIDBI", "UPI", "NPCI", "ICC", "BCCI", "FIFA", "IOC", "AIFF", "FIDE", "UN", "EU", "OPEC", "ADB", "IFC", "FATF", "CBI", "NIA", "ED", "CAG", "UPSC", "SSC", "TRAI", "IRDAI", "PFRDA", "CCI", "NHAI", "AAI", "BIS", "ICMR", "CSIR", "IIT", "IIM", "AIIMS", "ONGC", "NTPC", "BHEL", "HAL", "BEL", "DGCA", "NCERT", "NITI Aayog"):
            orgs.append(w)
    dates = [d.strip() for d in DATEPAT.findall(text)]
    uniq = lambda xs, n: list(dict.fromkeys(xs))[:n]
    return {"people": uniq(people, 10), "orgs": uniq(orgs, 10), "dates": uniq(dates, 8)}


def tokens(s):
    return [w for w in re.findall(r"[a-z0-9]+", s.lower()) if len(w) > 2 and w not in STOPW]


def build_record(t, e, imgs_for, stats=None):
    """Turn one merged topic (+ optional enrichment + image records) into the site's topic JSON."""
    stats = stats if stats is not None else collections.Counter()
    src = [{"src": b["src"], "label": b["label"], "pdf": b["pdf"], "pages": b["pages"], **({"heading": b["heading"]} if b.get("heading") else {}), "paras": b["paras"]} for b in t["body"]]
    mcq = [{"q": m["q"], "o": m["options"], "a": m["answer"], "src": m.get("src"), "pages": m.get("pages")} for m in t.get("source_mcq", [])]
    conflict = t["flags"].get("conflict_keys") or []
    base_title = re.sub(r"\s+", " ", t["title"]).strip()
    paras = [p for b in src for p in b["paras"]]
    rec = {
        "id": t["id"], "m": "ref" if t["month"] in ("ref", "") else t["month"], "c": t["cat"], "t": (e or {}).get("title") or base_title,
        "imp": (e or {}).get("imp", 1), "story": (e or {}).get("story") or " ".join(paras[:2])[:400], "why": (e or {}).get("why", ""), "bg": (e or {}).get("bg", ""),
        "facts": (e or {}).get("facts") or [p[:200] for p in paras[:6]], "static": (e or {}).get("static", []), "mem": (e or {}).get("mem", []),
        "ones": (e or {}).get("ones") or [p[:200] for p in paras[:5]], "flash": (e or {}).get("flash", []), "quiz": (e or {}).get("quiz", []),
        "src": src, "mcq": mcq,
        "img": [{"f": i["file"], "pdf": i["pdf"], "page": i["page"], "origin": i["origin"], "cleaned": i["cleaned"], "desc": i.get("desc", "")} for i in imgs_for],
        "add": TODAY, "enr": 1 if e else 0,
    }
    status, note = "source", ""
    if (e or {}).get("verify") == "check":
        status, note = "check", (e or {}).get("verify_note", "")
    elif (e or {}).get("verify_note"):
        note = e["verify_note"]
    if conflict:
        status = "check"; note = (note + " " if note else "") + "Sources disagree on: " + ", ".join(conflict) + "."
    rec["ver"] = {"status": status, "note": note, "refs": sorted({b["label"] for b in src}), "date": TODAY, "kind": "Source-derived; educational explanation added by the platform"}
    if not e:
        stats["not_enriched"] += 1
    rec["ent"] = entities(rec)
    rec, n = clean(rec); stats["devanagari_fixed"] += n
    rec["quiz"] = [q for q in rec["quiz"] if isinstance(q.get("o"), list) and len(q["o"]) == 4 and isinstance(q.get("a"), int) and 0 <= q["a"] < 4]
    stats["topics"] += 1
    stats["check"] += status == "check"
    stats["imgs"] += len(rec["img"])
    return rec


def load_enriched(work):
    enr = {}
    for f in sorted((Path(work) / "enriched").glob("b*.json")):
        for e in jload(f, []):
            enr[e["id"]] = e
    return enr


def main():
    WORK = Path(sys.argv[1])
    OUT = Path(sys.argv[sys.argv.index("--out") + 1]) if "--out" in sys.argv else ROOT
    merged = jload(WORK / "topics_merged.json")
    enr = {}
    for f in sorted((WORK / "enriched").glob("b*.json")):
        for e in jload(f, []):
            enr[e["id"]] = e
    imgs = jload(WORK / "images.json", {})
    raw_pyq = jload(WORK / "pyq_raw.json", [])
    print(f"topics {len(merged)}  enriched {len(enr)}  with images {len(imgs)}  raw pyq {len(raw_pyq)}")

    # ---------- topics ----------
    stats = collections.Counter()
    by_month = collections.defaultdict(list)
    for t in merged:
        rec = build_record(t, enr.get(t["id"]), imgs.get(t["id"], []), stats)
        by_month[rec["m"]].append(rec)

    # ---------- PYQ ----------
    key = {"Static GK": "sgk", "Polity": "pol", "Current Affairs": "ca", "History": "his", "Economics": "eco", "Geography": "geo", "Environment": "env", "Physics": "phy", "Biology": "bio", "Chemistry": "che"}
    pyq, dropped = [], 0
    for q in raw_pyq:
        o = q.get("options")
        if not o or len(o) != 4 or q.get("answer") not in list("abcd") or not q.get("q"):
            dropped += 1; continue
        rec = {"id": f"pyq-{key.get(q['subject'], 'oth')}-{q['n']:04d}", "s": q["subject"], "ch": q.get("chapter") or "", "n": q["n"], "q": q["q"], "o": o, "a": "abcd".index(q["answer"]),
               "e": q.get("exp") or "", "i": q.get("info") or "", "d": q.get("date") or "", "sh": q.get("shift") or "", "p": q.get("page"), "x": "SSC CGL Tier-1", "src": "Inspector Baba SSC CGL 2026 Tier-1 GK e-book"}
        rec, n = clean(rec); stats["devanagari_fixed"] += n
        pyq.append(rec)
    seen = set(); ok = []
    for r in pyq:
        if r["id"] in seen:
            r["id"] += "b"
        seen.add(r["id"]); ok.append(r)
    pyq = ok
    print(f"pyq kept {len(pyq)}  dropped {dropped}")

    # ---------- link PYQ <-> topics (evidence only; no label mixing) ----------
    allt = [t for ts in by_month.values() for t in ts]
    df = collections.Counter()
    ttok = {}
    for t in allt:
        toks = set(tokens(" ".join([t["t"]] + t["facts"] + t["ones"] + [p for b in t["src"] for p in b["paras"]])))
        ttok[t["id"]] = toks; df.update(toks)
    N = len(allt)
    idf = {w: math.log(N / (1 + c)) for w, c in df.items()}
    inv = collections.defaultdict(list)
    for tid, toks in ttok.items():
        for w in toks:
            if idf[w] > 2.0:
                inv[w].append(tid)
    linked = 0
    pyq_links = collections.defaultdict(list)
    for r in pyq:
        if r["s"] != "Current Affairs":
            continue
        qt = set(tokens(r["q"] + " " + r["o"][r["a"]] + " " + r["i"]))
        sc = collections.Counter(); hits = collections.Counter()
        for w in qt:
            if idf.get(w, 0) > 2.0:
                for tid in inv.get(w, []):
                    sc[tid] += idf[w]
                    if idf[w] > 4.0:
                        hits[tid] += 1
        top = [(s, tid) for tid, s in sc.most_common(3) if s >= 18 and hits[tid] >= 2][:2]
        for s, tid in top:
            pyq_links[tid].append(r["id"]); linked += 1
    for t in allt:
        if t["id"] in pyq_links:
            t["pyq"] = pyq_links[t["id"]][:5]
    print(f"pyq<->topic links {linked} across {len(pyq_links)} topics")

    # ---------- trends ----------
    cha = collections.Counter(r["ch"] for r in pyq if r["s"] == "Current Affairs")
    ca_total = sum(cha.values()); subj = collections.Counter(r["s"] for r in pyq)
    years = collections.Counter(y for r in pyq if r["s"] == "Current Affairs" for y in re.findall(r"\b(20[0-3]\d)\b", r["q"] + " " + r["i"]))
    chap2cat = {"Appointments": "appointments", "Awards": "awards", "Books and Authors": "books", "National Affairs": "national", "International Affairs": "international", "Govt. Schemes": "schemes",
                "Ranking and Index": "rankings", "Sports": "sports", "Defence": "defence", "Science and Technology": "scitech"}
    catWeight = {c: round(n / ca_total, 3) for ch, n in cha.items() if (c := chap2cat.get(ch))}
    trends = {"pyqTotal": len(pyq), "caTotal": ca_total, "span": "30 Sep to 28 Oct 2026, 53 shifts", "caChapters": [{"name": n, "n": c} for n, c in cha.most_common()],
              "subjects": [{"name": n, "n": c} for n, c in subj.most_common()], "yearMentions": [{"y": y, "n": c} for y, c in sorted(years.items())], "catWeight": catWeight,
              "note": "Observed counts from the supplied PYQ e-book; they describe what appeared, not what will appear."}

    # ---------- write files ----------
    data = OUT / "data"
    (data / "months").mkdir(parents=True, exist_ok=True)
    for old in (data / "months").glob("*.json"):
        old.unlink()
    months = []
    keys = sorted(k for k in by_month if k != "ref")
    for y in sorted({k[:4] for k in keys} | {"2026"}):
        for mm in range(1, 13):
            k = f"{y}-{mm:02d}"
            if k in by_month or y == "2026":
                keys.append(k) if k not in keys else None
    keys = sorted(set(keys))
    for k in keys + (["ref"] if "ref" in by_month else []):
        arr = by_month.get(k, [])
        arr.sort(key=lambda r: r["id"])
        (data / "months" / f"{k}.json").write_text(json.dumps(arr, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        months.append({"id": k, "label": month_label(k), "file": f"data/months/{k}.json", "count": len(arr)})
    cats = [{"id": cid, "name": name, "icon": ICONS.get(cid, "•")} for cid, name in CATEGORIES]
    if "bills" not in {c["id"] for c in cats}:
        cats.append({"id": "bills", "name": "Bills and Acts", "icon": ICONS["bills"]})
    used = {t["c"] for t in allt}
    cats = [c for c in cats if c["id"] in used]
    (data / "pyq.json").write_text(json.dumps(pyq, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    (data / "trends.json").write_text(json.dumps(trends, ensure_ascii=False, indent=1), encoding="utf-8")
    labels = collections.Counter(); pages = {}
    for t in allt:
        for b in t["src"]:
            labels[(b["label"], b["pdf"])] += 1
    kinds = lambda l: "Monthly MCQ and notes book" if "Indologus" in l else "Monthly current affairs" if "Parmar" in l and "SHOT" not in l.upper() else "Annual compilation" if "SHOT" in l.upper() or "Compilation" in l else "Source"
    sources = [{"name": l, "pdf": p, "kind": kinds(l), "topics": n} for (l, p), n in sorted(labels.items())]
    sources.append({"name": "Inspector Baba SSC CGL 2026 Tier-1 GK e-book", "pdf": "(PYQ e-book)", "kind": "Actual previous-year questions", "topics": len(pyq)})
    (data / "sources.json").write_text(json.dumps(sources, ensure_ascii=False, indent=1), encoding="utf-8")
    upd_path = data / "updates.json"
    updates = jload(upd_path, [])
    if not any(u.get("id") == "initial-import" for u in updates):
        updates.append({"id": "initial-import", "date": TODAY, "title": "Initial import — January to November 2026", "summary": f"{stats['topics']} topics, {len(pyq)} actual PYQs.",
                        "items": [f"{stats['topics']} unique topics created from monthly books and annual compilations (duplicates merged, sources kept)", f"{stats['imgs']} educational images extracted from the PDFs (originals untouched)",
                                  f"{stats['check']} topics flagged 'Needs verification'", f"{len(pyq)} PYQs imported with original wording, options and answers", "December 2026 is ready as an empty month"]})
        upd_path.write_text(json.dumps(updates, ensure_ascii=False, indent=1), encoding="utf-8")
    manifest = {"version": VERSION, "built": TODAY, "months": months, "cats": cats, "pyqLabel": "30 Sep – 28 Oct 2026 shifts",
                "files": {"pyq": "data/pyq.json", "trends": "data/trends.json", "updates": "data/updates.json", "sources": "data/sources.json"}}
    (data / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=1), encoding="utf-8")

    # ---------- images ----------
    n_copy = 0
    dest_root = OUT / "assets" / "images"
    for t in allt:
        for i in t["img"]:
            s = WORK / "images" / i["f"]; d = dest_root / i["f"]
            if not s.exists():
                stats["missing_img"] += 1; continue
            if not d.exists() or d.stat().st_size != s.stat().st_size:
                d.parent.mkdir(parents=True, exist_ok=True); shutil.copy2(s, d); n_copy += 1
    print("images copied", n_copy)
    print(dict(stats))
    print("months:", [(m["id"], m["count"]) for m in months])


if __name__ == "__main__":
    main()
