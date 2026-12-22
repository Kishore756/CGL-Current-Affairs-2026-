"""Parse Parmar SSC 'Current Affairs SHOT' (1st/2nd edition) topic-wise compilations by font-styled headings."""
import sys, re, json, os, warnings
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, r"C:\Users\jneyyala\AppData\Roaming\Python\Python312\site-packages")
warnings.filterwarnings("ignore")
from common import *
import pymupdf

SECTIONS = [('science','scitech'),('reports','rankings'),('government schemes','schemes'),('appointments','appointments'),('sports','sports'),
            ('important days','days'),('awards','awards'),('government bills','bills'),('books','books'),('union budget','economy'),
            ('defence','defence'),('national','national'),('international','international')]
def sec_cat(t):
    t = t.lower()
    for k, c in SECTIONS:
        if t.startswith(k): return c
    return None

def page_rows(page):
    spans = []
    for b in page.get_text('dict')['blocks']:
        if b['type'] != 0: continue
        for l in b['lines']:
            for sp in l['spans']:
                spans.append(dict(x=sp['bbox'][0], x1=sp['bbox'][2], y=sp['bbox'][1], yc=(sp['bbox'][1] + sp['bbox'][3]) / 2, t=sp['text'], size=sp['size'],
                                  bold=bool(sp['flags'] & 16), color=sp['color'], font=sp['font']))
    spans.sort(key=lambda s: (round(s['yc'] / 4), s['x']))
    rows = []
    for s in spans:
        if rows and abs(rows[-1][0]['yc'] - s['yc']) < 4: rows[-1].append(s)
        else: rows.append([s])
    return rows

IDX = {'shot2': [(1,'scitech'),(12,'rankings'),(32,'schemes'),(49,'appointments'),(59,'sports'),(97,'days'),(108,'awards'),(134,'bills'),(140,'books'),(143,'economy'),(157,'defence'),(171,'national'),(193,'international')],
       'shot1': [(1,'scitech'),(28,'rankings'),(46,'schemes'),(63,'appointments'),(71,'sports'),(123,'days'),(133,'awards'),(155,'bills'),(170,'books'),(173,'economy'),(187,'defence'),(201,'national'),(216,'international')]}
def cat_for(tag, printed):
    c = None
    for st, cc in IDX[tag]:
        if printed >= st: c = cc
    return c

def parse(path, tag, offset):
    d = pymupdf.open(path)
    topics = []; cur = None; cat = None; secname = None
    def close():
        nonlocal cur
        if cur and cur['paras']: topics.append(cur)
        cur = None
    for pi in range(d.page_count):
        page = d[pi]; H = page.rect.height
        printed = pi + 1 - offset
        if printed < 1: continue
        pc = cat_for(tag, printed)
        if pc != cat: close(); cat = pc; secname = pc
        for row in page_rows(page):
            y = row[0]['yc']
            if y < 48 or y > H - 40: continue
            txts = [s for s in row if s['t'].strip() and s['t'].strip() not in ('\t', '')]
            if not txts: continue
            big = max(s['size'] for s in txts)
            line = ' '.join(s['t'].strip() for s in txts)
            if has_dev(line): line = strip_dev(line)
            if not line: continue
            if big >= 30:   # section banner
                c = sec_cat(line)
                continue
            first = txts[0]
            if first['bold'] and first['size'] >= 14 and len(line) < 110 and 'PARMAR SSC' not in line:
                close(); cur = dict(src=tag, title=line.strip(' :'), cat=cat, section=secname, pages=[pi + 1 - offset], paras=[])
                continue
            if cur is None:
                cur = dict(src=tag, title=(secname or 'Introduction').title() + ' — notes', cat=cat, section=secname, pages=[pi + 1 - offset], paras=[])
            if (pi + 1 - offset) not in cur['pages']: cur['pages'].append(pi + 1 - offset)
            # cells: split row into cells on large gaps
            cells = []; 
            for s in txts:
                if cells and s['x'] - cells[-1]['x1'] < 18: cells[-1]['t'] += ' ' + s['t'].strip(); cells[-1]['x1'] = s['x1']
                else: cells.append(dict(t=s['t'].strip(), x1=s['x1'], x=s['x']))
            has_bullet = any(s['t'].strip() == '' or s['t'] in ('\t',) for s in row) or bool(BULLET_RE.match(line))
            first_sub = first['bold'] and 12 <= first['size'] < 14 and len(cells) == 1
            if len(cells) >= 2:
                cur['paras'].append(' | '.join(c['t'] for c in cells)); cur['_last'] = 'table'
            elif first_sub or has_bullet or not cur['paras'] or cur.get('_last') in ('table', 'sub') or (first['bold'] and not cur['paras'][-1].endswith(('-', ','))):
                cur['paras'].append(('## ' if first_sub else '') + BULLET_RE.sub('', line)); cur['_last'] = 'sub' if first_sub else 'p'
            else:
                cur['paras'][-1] += ' ' + line; cur['_last'] = 'p'
    close()
    for t in topics: t.pop('_last', None)
    return topics

if __name__ == '__main__':
    path, tag, offset, out = sys.argv[1], sys.argv[2], int(sys.argv[3]), sys.argv[4]
    t = parse(path, tag, offset)
    json.dump(t, open(out, 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
    from collections import Counter
    print(tag, len(t), dict(Counter(x['cat'] for x in t)))
