"""Dump a compilation PDF to <<<PAGE n>>> text. MCQ pages keep PyMuPDF's text; list/table pages (no 'Ans :') are rebuilt row by row
from word positions so multi-column lists stay together.   Usage: python dump_pdf_rows.py <input.pdf> <output.txt>   (PDF is only read)"""
import sys, re
sys.path.insert(0, r"C:\Users\jneyyala\AppData\Roaming\Python\Python312\site-packages")
import pymupdf
sys.stdout.reconfigure(encoding="utf-8", errors="replace")


def rows(page):
    ws = sorted(page.get_text("words"), key=lambda w: (round((w[1] + w[3]) / 8), w[0]))
    lines, cur, cy = [], [], None
    for w in ws:
        y = (w[1] + w[3]) / 2
        if cy is None or abs(y - cy) <= 4:
            cur.append(w); cy = y if cy is None else (cy + y) / 2
        else:
            lines.append(cur); cur = [w]; cy = y
    if cur:
        lines.append(cur)
    out = []
    for l in lines:
        l = sorted(l, key=lambda w: w[0]); cells = [[l[0]]]
        for w in l[1:]:
            (cells.append([w]) if w[0] - cells[-1][-1][2] > 14 else cells[-1].append(w))
        out.append(" | ".join(" ".join(x[4] for x in c) for c in cells))
    return "\n".join(out)


d = pymupdf.open(sys.argv[1]); parts = []
for i in range(d.page_count):
    t = d[i].get_text()
    parts.append(f"\n<<<PAGE {i + 1}>>>\n" + (t if re.search(r"Ans\s*:", t) or i == 0 else rows(d[i])))
open(sys.argv[2], "w", encoding="utf-8").write("".join(parts))
print(sys.argv[1].encode("ascii", "ignore").decode(), d.page_count, "pages ->", sys.argv[2])
