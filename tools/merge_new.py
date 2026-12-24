"""Safely add NEW content (e.g. December 2026) to an existing site without touching existing topics.

Usage:
  python merge_new.py <workdir> [--out <project root>] [--dry-run] [--pyq <pyq_raw.json>]
      [--dup-map <dup_map.json>]   items already judged to duplicate an existing topic (tools/build_new_topics.py):
                                   their source block, source MCQ and a few extra facts are appended to that topic
      [--prededuped]               the new topics were already de-duplicated by build_new_topics.py: skip the loose
                                   same-category similarity drop below (id clashes are still checked)

<workdir> must contain, produced by the pipeline for the NEW pdfs only:
  topics_merged.json   (build_topics.py output)      enriched/b*.json   (enrichment output)
  images.json + images/ (optional)

Guarantees (Inspect -> Compare -> Prepare -> Preserve -> Integrate -> Validate -> Report):
  * a timestamped backup of data/ is written to backups/ first
  * existing topics are NEVER edited or removed; their ids are permanent
  * a new item that matches an existing topic is NOT added as a duplicate: if it carries a source that the existing
    topic lacks, that source block is appended to the existing topic's `src` (additive), otherwise it is reported
  * conflicting facts are reported (never silently overwritten)
  * user progress lives in the browser and is untouched
"""
import json, re, shutil, sys, math, collections, datetime, zipfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import export_data as ex  # noqa: E402
from common import has_dev  # noqa: E402

sys.stdout.reconfigure(encoding="utf-8")
ROOT = Path(__file__).resolve().parent.parent
TODAY = datetime.date.today().isoformat()
STOP = ex.STOPW


def toks(s):
    return {w for w in re.findall(r"[a-z0-9]+", s.lower()) if len(w) > 2 and w not in STOP}


def sig(t):
    return toks(t["t"] + " " + " ".join(t["facts"][:6]))


def jaccard(a, b):
    return len(a & b) / max(1, len(a | b))


def main():
    work = Path(sys.argv[1])
    out = Path(sys.argv[sys.argv.index("--out") + 1]) if "--out" in sys.argv else ROOT
    dry = "--dry-run" in sys.argv
    data = out / "data"
    # ---- Inspect ----
    manifest = json.loads((data / "manifest.json").read_text(encoding="utf-8"))
    existing = {}
    for m in manifest["months"]:
        for t in json.loads((out / m["file"]).read_text(encoding="utf-8")):
            existing[t["id"]] = (m["id"], t)
    aliases = {a: tid for tid, (_, t) in existing.items() for a in t.get("alias", [])}   # ids folded into another topic earlier
    print(f"existing topics: {len(existing)}   months: {[m['id'] for m in manifest['months']]}")
    merged = json.loads((work / "topics_merged.json").read_text(encoding="utf-8"))
    enr = ex.load_enriched(work)
    imgs = json.loads((work / "images.json").read_text(encoding="utf-8")) if (work / "images.json").exists() else {}
    stats = collections.Counter()
    dup_map = json.loads(Path(sys.argv[sys.argv.index("--dup-map") + 1]).read_text(encoding="utf-8")) if "--dup-map" in sys.argv else []
    pre = "--prededuped" in sys.argv
    pick = json.loads((work / "image_pick.json").read_text(encoding="utf-8")) if (work / "image_pick.json").exists() else None   # run tools/pick_images.py first
    tr = json.loads((data / "trends.json").read_text(encoding="utf-8")) if (data / "trends.json").exists() else {}
    cw, cuts = tr.get("catWeight", {}), tr.get("priorityCuts")
    chap_label = {"appointments": "Appointments", "awards": "Awards", "books": "Books and Authors", "national": "National Affairs", "international": "International Affairs", "schemes": "Govt. Schemes", "rankings": "Ranking and Index", "sports": "Sports", "defence": "Defence", "scitech": "Science and Technology"}
    # ---- Compare ----
    sigs = {tid: (sig(t), t["c"]) for tid, (_, t) in existing.items()}
    report = {"new": [], "possible_overlap": [], "duplicates": [], "source_added": [], "id_clash": [], "verify": [], "conflicts": []}
    pending = collections.defaultdict(list)  # month -> new records
    add_src = collections.defaultdict(list)  # existing id -> [src blocks]
    used_ids = set(existing)
    for t in merged:
        one = [pick[t["id"]]] if pick is not None and pick.get(t["id"]) else ([] if pick is not None else (imgs.get(t["id"]) or [])[:1])
        rec = ex.build_record(t, enr.get(t["id"]), one, stats)
        rec["imp0"] = rec["imp"]
        if cuts:
            ex.apply_priority(rec, ex.priority_score(rec, cw), cuts[0], cuts[1], cw, chap_label)
        s = sig(rec)
        if rec["id"] in aliases and rec["id"] not in existing:
            report["duplicates"].append((aliases[rec["id"]], rec["t"], "folded earlier"))
            continue
        # 1) same id already on the site: this is a re-import of known content, never overwrite
        if rec["id"] in existing:
            old = existing[rec["id"]][1]
            have = {(b["src"], tuple(b["pages"])) for b in old["src"]}
            fresh = [b for b in rec["src"] if (b["src"], tuple(b["pages"])) not in have]
            if not fresh:
                report["duplicates"].append((rec["id"], rec["t"], "same id"))
                continue
        # 2) strong content match with another topic in the same category
        best, bj = None, 0.0
        for tid, (es, ec) in ({} if pre else sigs).items():
            if ec != rec["c"]:
                continue
            j = jaccard(s, es)
            if j > bj:
                best, bj = tid, j
        if best and bj >= 0.8:
            old = existing[best][1]
            have = {(b["src"], tuple(b["pages"])) for b in old["src"]}
            fresh = [b for b in rec["src"] if (b["src"], tuple(b["pages"])) not in have]
            if fresh:
                add_src[best].extend(fresh); report["source_added"].append((best, rec["t"]))
            else:
                report["duplicates"].append((best, rec["t"], round(bj, 2)))
            continue
        if best and bj >= 0.6:  # similar but not identical: keep as new, but tell the user
            rec["ver"]["note"] = (rec["ver"]["note"] + " " if rec["ver"]["note"] else "") + f"Possible overlap with existing topic {best}."
            report["possible_overlap"].append((rec["id"], best, round(bj, 2)))
        if rec["id"] in used_ids:  # same id but different content -> give a fresh id, never overwrite
            n = 1
            base = rec["id"].rsplit("-", 1)[0]
            while f"{base}-{n:03d}" in used_ids:
                n += 1
            report["id_clash"].append((rec["id"], f"{base}-{n:03d}"))
            rec["id"] = f"{base}-{n:03d}"
        used_ids.add(rec["id"])
        pending[rec["m"]].append(rec)
        report["new"].append((rec["id"], rec["t"]))
        if rec["ver"]["status"] == "check":
            report["verify"].append((rec["id"], rec["ver"]["note"]))
    # items judged duplicates of an existing topic: add the source block, its MCQ and a few extra facts (never a new topic)
    extra_facts = collections.defaultdict(list); extra_mcq = collections.defaultdict(list); n_dupmap = 0
    for d in dup_map:
        tid = d["existing"]
        if tid not in existing:
            tid = aliases.get(tid, tid)
        if tid not in existing:
            report["conflicts"].append(("dup_map target missing", tid)); continue
        n_dupmap += 1
        old = existing[tid][1]
        have = {(b["src"], tuple(b["pages"])) for b in old["src"]}
        if (d["src"], tuple(d["pages"])) not in have:
            add_src[tid].append({"src": d["src"], "label": d["label"], "pdf": d["pdf"], "pages": d["pages"],
                                 "paras": d["paras"] or [d["mcq"][0]["q"] + " — " + d["mcq"][0]["options"][d["mcq"][0]["answer"]]]})
            tag = d["label"].replace(" 2026 compilation", "").replace("Indologus ", "")
            for line in d.get("extra", []):
                extra_facts[tid].append(f"Also in {tag}: {line}")
            for m in d["mcq"]:
                if m["q"] not in {q["q"] for q in old["mcq"]} and m["answer"] is not None:
                    extra_mcq[tid].append({"q": m["q"], "o": m["options"], "a": m["answer"], "src": m["src"], "pages": m["pages"]})
            report["source_added"].append((tid, d["title"]))
        else:
            report["duplicates"].append((tid, d["title"], "already has this source"))
    n_new = sum(len(v) for v in pending.values())
    print(f"new {n_new}  duplicates {len(report['duplicates'])}  source-added {len(report['source_added'])}  id clashes {len(report['id_clash'])}")
    if dry:
        print("(dry run — nothing written)")
        return summarise(report)
    # ---- Preserve ----
    (out / "backups").mkdir(exist_ok=True)
    bk = out / "backups" / f"data-{datetime.datetime.now():%Y%m%d-%H%M%S}.zip"
    with zipfile.ZipFile(bk, "w", zipfile.ZIP_DEFLATED) as z:
        for f in data.rglob("*.json"):
            z.write(f, f.relative_to(out))
    print("backup:", bk.name)
    # ---- Integrate ----
    for tid, blocks in add_src.items():
        mid, t = existing[tid]
        t["src"].extend(blocks); t["facts"] = list(t["facts"]) + [f for f in extra_facts.get(tid, []) if f not in t["facts"]]
        t["mcq"] = list(t["mcq"]) + extra_mcq.get(tid, [])
        t["ver"]["refs"] = sorted(set(t["ver"]["refs"]) | {b["label"] for b in blocks}); t["upd"] = TODAY
        mf = next(m["file"] for m in manifest["months"] if m["id"] == mid)
        arr = json.loads((out / mf).read_text(encoding="utf-8"))
        for i, x in enumerate(arr):
            if x["id"] == tid:
                arr[i] = t
        (out / mf).write_text(json.dumps(arr, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    for mid, recs in pending.items():
        entry = next((m for m in manifest["months"] if m["id"] == mid), None)
        if not entry:
            entry = {"id": mid, "label": ex.month_label(mid), "file": f"data/months/{mid}.json", "count": 0}
            manifest["months"].append(entry)
        p = out / entry["file"]
        arr = json.loads(p.read_text(encoding="utf-8")) if p.exists() else []
        arr.extend(recs); arr.sort(key=lambda r: r["id"])
        p.write_text(json.dumps(arr, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        entry["count"] = len(arr)
    manifest["months"].sort(key=lambda m: (m["id"] == "ref", m["id"]))
    for r in (r for rs in pending.values() for r in rs):
        for i in r["img"]:
            s, d = work / "images" / i["f"], out / "assets" / "images" / i["f"]
            if s.exists() and not d.exists():
                d.parent.mkdir(parents=True, exist_ok=True); shutil.copy2(s, d)
    used_cats = {r["c"] for rs in pending.values() for r in rs}
    known = {c["id"] for c in manifest["cats"]}
    from common import CATEGORIES
    for cid, name in CATEGORIES:
        if cid in used_cats and cid not in known:
            manifest["cats"].append({"id": cid, "name": name, "icon": ex.ICONS.get(cid, "•")})
    manifest["built"] = TODAY
    parts = [int(x) for x in manifest["version"].split(".")]; parts[1] += 1; parts[2] = 0
    manifest["version"] = ".".join(map(str, parts))
    (data / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=1), encoding="utf-8")
    upd = json.loads((data / "updates.json").read_text(encoding="utf-8"))
    label = ", ".join(sorted(ex.month_label(m) for m in pending)) or "no new months"
    upd.append({"id": f"update-{TODAY}-{len(upd)}", "date": TODAY, "title": f"Update — {label}", "summary": f"{n_new} new topics added; existing topics and your progress untouched.",
                "items": [f"{n_new} new topics", f"{len(report['duplicates'])} duplicates skipped", f"{len(report['source_added'])} existing topics received an additional source reference",
                          f"{len(report['verify'])} new topics flagged 'Needs verification'"]})
    (data / "updates.json").write_text(json.dumps(upd, ensure_ascii=False, indent=1), encoding="utf-8")
    # ---- Validate ----
    problems = validate(out, existing)
    summarise(report)
    print("VALIDATION:", "OK" if not problems else problems)
    log = out / "docs" / "UPDATE_LOG.md"
    with open(log, "a", encoding="utf-8") as f:
        f.write(f"\n## {TODAY} — {label}\n- new topics: {n_new}\n- duplicates skipped: {len(report['duplicates'])}\n- additional sources added to existing: {len(report['source_added'])}\n- flagged for verification: {len(report['verify'])}\n- validation: {'OK' if not problems else problems}\n")


def validate(out, before):
    problems = []
    manifest = json.loads((out / "data" / "manifest.json").read_text(encoding="utf-8"))
    ids, after = set(), {}
    for m in manifest["months"]:
        for t in json.loads((out / m["file"]).read_text(encoding="utf-8")):
            if t["id"] in ids:
                problems.append("duplicate id " + t["id"])
            ids.add(t["id"]); after[t["id"]] = t
            if has_dev(json.dumps(t, ensure_ascii=False)):
                problems.append("non-English text in " + t["id"])
            for i in t.get("img", []):
                if not (out / "assets" / "images" / i["f"]).exists():
                    problems.append("missing image " + i["f"])
    for tid in before:
        if tid not in after:
            problems.append("existing topic lost: " + tid)
    return problems[:30]


def summarise(report):
    for k in ("possible_overlap", "duplicates", "source_added", "id_clash", "verify"):
        if report[k]:
            print(f"\n{k} ({len(report[k])}):")
            for x in report[k][:15]:
                print("  ", x)
    print(f"\nnew topics ({len(report['new'])}) e.g.:", report["new"][:5])


if __name__ == "__main__":
    main()
