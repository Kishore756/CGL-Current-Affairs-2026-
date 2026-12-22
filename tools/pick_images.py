"""Choose ONE best image per topic (the same photo is often printed in several source PDFs).

Usage: python -I pick_images.py <workdir>
Reads  <workdir>/images.json  (+ images/)   Writes <workdir>/image_pick.json  {topic_id: image_record | null}

Score = visual detail (sharpness + colour richness) x size.  Blurred blobs, near-blank frames, tiny logos and
very thin strips are rejected so a topic shows either one good picture or none.
"""
import json, sys
from pathlib import Path

import numpy as np
from PIL import Image

WORK = Path(sys.argv[1])


def metrics(path):
    im = Image.open(path).convert("RGB")
    w, h = im.size
    s = 320 / max(w, h)
    sm = im.resize((max(8, int(w * s)), max(8, int(h * s)))) if s < 1 else im
    a = np.asarray(sm, dtype=np.float32)
    g = a.mean(axis=2)
    lap = g[1:-1, 1:-1] * 4 - g[:-2, 1:-1] - g[2:, 1:-1] - g[1:-1, :-2] - g[1:-1, 2:]
    sharp = float(lap.var())
    colour = float((a.max(axis=2) - a.min(axis=2)).mean())
    contrast = float(g.std())
    white = float((g > 245).mean())
    return {"sharp": sharp, "colour": colour, "contrast": contrast, "white": white, "w": w, "h": h}


def main():
    imgs = json.loads((WORK / "images.json").read_text(encoding="utf-8"))
    pick, rej = {}, 0
    for tid, recs in imgs.items():
        best, bs = None, 0
        for r in recs:
            p = WORK / "images" / r["file"]
            if not p.exists():
                continue
            m = metrics(p)
            r["_m"] = {k: round(v, 2) for k, v in m.items()}
            ar = m["w"] / m["h"]
            if m["w"] < 140 or m["h"] < 90 or ar > 3.2 or ar < 0.3:
                continue
            if m["sharp"] < 25 or m["contrast"] < 10 or m["white"] > 0.92:
                continue          # blurred blob / blank / washed out
            score = (m["sharp"] ** 0.5) * (1 + m["colour"] / 60) * (min(m["w"] * m["h"], 300000) ** 0.5)
            if score > bs:
                best, bs = r, score
        if best:
            best = {k: v for k, v in best.items() if k != "_m"}
            pick[tid] = best
        else:
            pick[tid] = None; rej += 1
    (WORK / "image_pick.json").write_text(json.dumps(pick, ensure_ascii=False), encoding="utf-8")
    print(f"topics with images {len(imgs)}; picked {sum(1 for v in pick.values() if v)}; no good image {rej}")


if __name__ == "__main__":
    main()
