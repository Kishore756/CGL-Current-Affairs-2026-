"""Dump a PDF to per-page text with <<<PAGE n>>> markers (input format of the parse_* tools).
Usage: python dump_pdf_text.py <input.pdf> <output.txt>      (needs PyMuPDF: pip install pymupdf)
The source PDF is only read, never modified."""
import sys
import pymupdf
sys.stdout.reconfigure(encoding="utf-8", errors="replace")
d = pymupdf.open(sys.argv[1])
open(sys.argv[2], "w", encoding="utf-8").write("".join(f"\n<<<PAGE {i + 1}>>>\n" + d[i].get_text() for i in range(d.page_count)))
print(sys.argv[1], d.page_count, "pages ->", sys.argv[2])
