"""Parse Parmar SSC monthly Current Affairs PDFs (slides: section header pages + numbered items)."""
import sys, re, json, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *

FOOT = re.compile(r'Ask Your Query|^PARMAR SSC$|ask@parmarssc|^Email\s*:|\+91|www\.reallygreatsite|www\.parmaracademy|^Current Affairs\s*$|'
                  r'^(Jan|Feb|March|Mar|April|May|June|July|August|September|October|November)\s*2026$|PARMAR RAILWAY|^Thankoo|^\(For (queries|calling)\)|'
                  r'^Investment$|^Partners$|^Resources$|^Clients$|^Activities$|^2026$', re.I)
HEADERS = [  # order matters
 ('bills', r'governme?n?t?bills|^bills'), ('schemes', r'schemes'), ('national', r'^national'), ('states', r'^states?$'),
 ('international', r'^international'), ('awards', r'^awards?'), ('sports', r'^sports'), ('appointments', r'^appointme'),
 ('defence', r'^defence'), ('scitech', r'^science'), ('days', r'^importantdays|^importantdays'), ('books', r'^books'),
 ('rankings', r'^reports?(and|&)?rankings?|^reports?'), ('obituary', r'^obituar'),
]
def header_cat(lines):
    s = re.sub(r'[^a-z&]', '', ''.join(l for l in lines if not re.fullmatch(r'\d+\.?', l)).lower())
    s = s.replace('governmentnt', 'government')
    if not s or len(s) > 40: return None
    for cat, rx in HEADERS:
        if re.search(rx, s): return cat
    return None

def lone_num(l):
    m = re.fullmatch(r'(\d{1,3})\.?', l.strip())
    return int(m.group(1)) if m else None

def paragraphs(lines):
    """Join wrapped lines into paragraphs/bullets."""
    out = []
    for l in lines:
        l = re.sub(r'\s+', ' ', l).strip()
        if not l: continue
        bullet = bool(BULLET_RE.match(l))
        l2 = BULLET_RE.sub('', l).strip()
        if not l2: continue
        if not out or bullet or re.match(r'^[A-Z][A-Za-z0-9 &/’\'().-]{1,45}\s*:\s*\S', l2) or (out[-1][-1:] in '.:?!;)”"’' and l2[:1].isupper() and not out[-1].endswith(('Dr.', 'Shri.', 'Mr.', 'St.'))):
            out.append(l2)
        else:
            out[-1] = out[-1] + ' ' + l2
    return out

def parse(path, month, src):
    text = open(path, encoding='utf-8').read()
    pages = text.split('<<<PAGE ')[1:]
    items = []; cat = 'national'; last = 0; cur = None; secidx = None
    def close():
        nonlocal cur
        if cur and (cur['lines'] or cur['has_img']): items.append(cur)
        cur = None
    for p in pages:
        num = int(p.split('>>>')[0]); body = p.split('>>>', 1)[1]
        raw = [strip_dev(l.strip()) for l in body.split('\n')]
        L = [l for l in raw if l and not FOOT.search(l)]
        if not L: continue
        hc = header_cat(L) if len(L) <= 5 else None
        if hc and sum(len(l) for l in L) < 45:
            close(); cat = hc; last = 0
            nums = [lone_num(l) for l in L if lone_num(l)]
            secidx = nums[0] if nums else None
            continue
        # classify numbered tokens
        nums = [(i, lone_num(l)) for i, l in enumerate(L) if lone_num(l) is not None]
        inline = re.match(r'^(\d{1,3})[.)]\s+(\S.*)', L[0])
        starts = []   # (line index of the number token, value)
        for i, v in nums:
            if v == last + 1 and (secidx != v or True): starts.append((i, v)); last = v
        if not starts and inline and int(inline.group(1)) == last + 1:
            last = int(inline.group(1)); starts.append((0, last)); L[0] = inline.group(2)
            inl = True
        else:
            inl = False
        if not starts:
            if cur is None:
                cur = dict(month=month, src=src, cat=cat, num=None, pages=[num], lines=[], has_img=False)
            cur['lines'] += [l for l in L if lone_num(l) is None]; 
            if num not in cur['pages']: cur['pages'].append(num)
            continue
        # one or several numbered items on this page
        body_lines = [(i, l) for i, l in enumerate(L)]
        if len(starts) == 1:
            close()
            cur = dict(month=month, src=src, cat=cat, num=starts[0][1], pages=[num], has_img=False,
                       lines=[l for i, l in body_lines if i != starts[0][0] and lone_num(l) is None or (i != starts[0][0] and False)])
        else:
            idxs = [i for i, v in starts]
            pre = (idxs[0] == 0)
            segs = []
            for k, (i, v) in enumerate(starts):
                if pre: a = i + 1; b = (idxs[k + 1] if k + 1 < len(idxs) else len(L))
                else:   a = (idxs[k - 1] + 1 if k > 0 else 0); b = i
                segs.append((v, [l for l in L[a:b] if lone_num(l) is None]))
            # leading text before the first number in pre-mode belongs to previous item
            close()
            for v, ls in segs:
                items.append(dict(month=month, src=src, cat=cat, num=v, pages=[num], lines=ls, has_img=False))
            cur = None
            # allow trailing continuation pages to attach to last item
            if items: cur = items.pop()
    close()
    for it in items:
        it['paras'] = paragraphs(it['lines'])
        del it['lines']; del it['has_img']
    return [i for i in items if i['paras']]

if __name__ == '__main__':
    txt = sys.argv[1]; out = []
    for m, k in [('2026-01','jan'),('2026-02','feb'),('2026-03','mar'),('2026-04','apr'),('2026-05','may'),('2026-06','jun'),
                 ('2026-07','jul'),('2026-08','aug'),('2026-09','sep'),('2026-10','oct'),('2026-11','nov')]:
        t = parse(f'{txt}/parmar_{k}.txt', m, f'parmar_{k}')
        out += t
        from collections import Counter
        print(m, len(t), dict(Counter(x['cat'] for x in t)))
    json.dump(out, open(sys.argv[2], 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
