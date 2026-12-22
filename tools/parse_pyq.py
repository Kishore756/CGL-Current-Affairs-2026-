"""Parse the Inspector Baba SSC CGL 2026 Tier-1 GK e-book into actual-PYQ records (layout/block based)."""
import sys, re, json, os, warnings
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, r"C:\Users\jneyyala\AppData\Roaming\Python\Python312\site-packages")
warnings.filterwarnings("ignore")
from common import *
import pymupdf

def parse_index(d):
    lines = []
    for pn in range(2, 8):
        lines += [l.strip() for l in d[pn].get_text().split('\n') if l.strip()]
    subj = None; chapters = []; i = 0
    while i < len(lines):
        m = re.match(r'^(\d\d) · (.+)$', lines[i])
        if m: subj = m.group(2); i += 1; continue
        if re.fullmatch(r'\d+\.', lines[i]) and i + 4 < len(lines) and re.match(r'^\d+( - \d+)?$', lines[i+2]) and re.match(r'^\d+( - \d+)?$', lines[i+3]):
            q = lines[i+3].split(' - '); a = int(q[0]); b = int(q[-1])
            chapters.append(dict(subject=subj, chapter=lines[i+1], qa=a, qb=b)); i += 5; continue
        i += 1
    return chapters

def chapter_of(chapters, subject, n):
    for c in chapters:
        if c['subject'] == subject and c['qa'] <= n <= c['qb']: return c['chapter']
    return None

STARTS = [7, 59, 91, 128, 153, 186, 193, 202, 204, 215]
def parse(pdf):
    d = pymupdf.open(pdf)
    chapters = parse_index(d)
    subjects = [c['subject'] for c in chapters]; order = []
    for s in subjects:
        if s not in order: order.append(s)
    qs = []; cur = None; si = 0; lastn = 0
    for pi in range(6, d.page_count):
        p = d[pi]
        blocks = []
        for db in p.get_text('dict')['blocks']:
            if db['type'] != 0: continue
            lns = [(round(sp['bbox'][0]), sp['text'], sp['bbox'][1]) for l in db['lines'] for sp in l['spans'] if sp['text'].strip()]
            bb = db['bbox']
            ltxt = '\n'.join(''.join(sp['text'] for sp in l['spans']) for l in db['lines']) + '\n'
            blocks.append((bb[0], bb[1], bb[2], bb[3], ltxt, 0, 0, lns))
        cols = {0: [], 1: []}
        for b in blocks:
            txt = b[4].strip()
            if b[1] < 48 or b[1] > 800 or 'C H A P T E R' in txt or txt.startswith(('TOPIC','§','Questions with Answers')) or re.fullmatch(r'0?\d', txt): continue
            if txt in ('a', 'b', 'c', 'd', 'a\nb', 'c\nd', 'a\nb\nc\nd'): continue
            if re.search(r'GO TO INDEX|SSC CGL Tier-1 GK E-book|^Inspector Baba|^Page no\.|^Index$', txt) or re.fullmatch(r'\d{1,3}', txt) and b[1] > 740: continue
            cols[0 if b[0] < 300 else 1].append((b[1], txt, b[7]))
        for c in (0, 1):
            for y, txt, lns in sorted(cols[c], key=lambda z: z[0]):
                m = re.match(r'^(\d{1,3})\n\s*(.*)', txt, re.S)
                if m and not txt.startswith('ANSWER') and len(re.findall(r'[A-Za-z]', m.group(2))) >= 8 and not txt.startswith(('Explanation','Additional')):
                    n = int(m.group(1))
                    printed = pi  # pdf page index (0-based) == printed page number
                    si = max(i for i, st in enumerate(STARTS) if printed >= st)
                    cur = dict(subject=order[si], n=n, q=re.sub(r'\s+', ' ', m.group(2)).strip(), date=None, shift=None, opts_raw=[], answer=None, answer_text=None, exp='', info='', page=pi + 1)
                    qs.append(cur); stage = 'q'; continue
                if cur is None: continue
                dm = re.fullmatch(r'\[(\d+ \w+ 20\d\d),\s*(Shift-[IV]+)\]', txt.replace('\n', ' ').strip())
                if dm: cur['date'] = dm.group(1); cur['shift'] = dm.group(2); stage = 'o'; continue
                if txt.startswith('ANSWER'):
                    am = re.match(r'ANSWER\s*\(\s*([a-d])\s*\)\s*(.*)', txt.replace('\n', ' '), re.S)
                    if am: cur['answer'] = am.group(1); cur['answer_text'] = am.group(2).strip()
                    stage = 'a'; continue
                if txt.startswith('Explanation'):
                    cur['exp'] = re.sub(r'\s+', ' ', txt[len('Explanation'):]).strip(); stage = 'e'; continue
                if txt.startswith('Additional Information'):
                    cur['info'] = re.sub(r'\s+', ' ', txt[len('Additional Information'):]).strip(); stage = 'i'; continue
                if stage == 'q' and cur['date'] is None: cur['q'] += ' ' + re.sub(r'\s+', ' ', txt)
                elif stage == 'o': cur['opts_raw'].append(lns)
                elif stage == 'e': cur['exp'] += ' ' + re.sub(r'\s+', ' ', txt)
                elif stage == 'i': cur['info'] += ' ' + re.sub(r'\s+', ' ', txt)
    out = []
    for q in qs:
        raw = q.pop('opts_raw'); opts = None
        if raw:
            raw = [[t for t in blk if not re.fullmatch(r'[GOTINDEX]', t[1].strip())] for blk in raw]
            raw = [blk for blk in raw if blk]
            sp = [t for blk in raw for t in blk]
            if sp:
                L = min(x for x, _, _ in sp)
                J = lambda ts: re.sub(r'\s+', ' ', ' '.join(t for _, t, _ in sorted(ts, key=lambda z: (z[2], z[0])))).strip()
                two = any(x - L > 100 for x, _, _ in sp)
                if two:
                    rows = []
                    for blk in sorted(raw, key=lambda b: min(t[2] for t in b)):
                        y = min(t[2] for t in blk)
                        if rows and abs(rows[-1][0] - y) < 6: rows[-1][1] += blk
                        else: rows.append([y, list(blk)])
                    if len(rows) == 2:
                        opts = []
                        for _, blk in rows:
                            opts.append(J([t for t in blk if t[0] - L <= 100])); opts.append(J([t for t in blk if t[0] - L > 100]))
                elif len(raw) == 4:
                    opts = [J(blk) for blk in raw]
            if opts and (len(opts) != 4 or not all(opts)): opts = None
        q['options'] = opts
        q['chapter'] = chapter_of(chapters, q['subject'], q['n'])
        out.append(q)
    return out, chapters

if __name__ == '__main__':
    out, ch = parse(sys.argv[1])
    json.dump(out, open(sys.argv[2], 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
    from collections import Counter
    print(len(out), Counter(q['subject'] for q in out))
    bad = [q for q in out if not q['options'] or not q['answer'] or not q['date']]
    print('incomplete', len(bad))
    # answer text consistency
    mism = 0
    for q in out:
        if q['options'] and q['answer']:
            t = q['options']['abcd'.index(q['answer'])]
            if re.sub(r'\W', '', t.lower()) != re.sub(r'\W', '', (q['answer_text'] or '').lower()): mism += 1
    print('answer text mismatch', mism)
