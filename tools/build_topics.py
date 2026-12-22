"""Merge parsed sources into de-duplicated topic records (one topic stored once; many sources attached)."""
import sys, re, json, os, math, collections
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *

RAW = sys.argv[1]; OUT = sys.argv[2]
IND_NAME = {'1797953695':'Jan','1797953754':'Feb','1797953787':'Mar','1797954047':'Apr','1797954067':'May','1797954080':'Jun','1797954099':'Jul','1797954112':'Aug','1797954128':'Sep','1797954160':'Oct','1797954178':'Nov'}
MLONG = {'jan':'January','feb':'February','mar':'March','apr':'April','may':'May','jun':'June','jul':'July','aug':'August','sep':'September','oct':'October','nov':'November'}
PARMAR_PDF = {'jan':'JAN-2026 CURRENT AFFAIRS CLASS PDF - BY PARMAR SSC','feb':'FEBRUARY - CURRENT AFFAIRS - BY PARMAR SSC','mar':'MARCH CURRENT AFFAIRS PARMAR','apr':'April Current Affairs PARMAR SSC','may':'May Current Affairs PARMAR',
              'jun':'JUNE 2026','jul':'JULY 2026','aug':'AUGUST 2026','sep':'SEPTEMBER 2026','oct':'OCTOBER 2026','nov':'NOVEMBER 2026'}

def load(n): return json.load(open(os.path.join(RAW, n), encoding='utf-8'))
ind = load('ind_raw.json'); par = load('parmar_raw.json'); shot1 = load('shot1_raw.json'); shot2 = load('shot2_raw.json')

# --- Important Days: replace the flattened 'days' blobs by one topic per table row ---
tables = load('tables.json') if os.path.exists(os.path.join(RAW, 'tables.json')) else {}
MK = {'jan':'2026-01','feb':'2026-02','mar':'2026-03','apr':'2026-04','may':'2026-05','jun':'2026-06','jul':'2026-07','aug':'2026-08','sep':'2026-09','oct':'2026-10','nov':'2026-11'}
newpar = [x for x in par if x['cat'] != 'days']
for key, pages in tables.items():
    k = key.split('_')[1]
    for pg, tl in pages.items():
        for rows in tl:
            hdr = [(c or '').lower() for c in rows[0]]
            if not (any('date' in h for h in hdr) and any(h.startswith('day') for h in hdr)): continue
            di = next(i for i, h in enumerate(hdr) if h.startswith('day')); dti = next(i for i, h in enumerate(hdr) if 'date' in h)
            ti = next((i for i, h in enumerate(hdr) if 'theme' in h or 'info' in h or 'purpose' in h), None)
            for r in rows[1:]:
                day = re.sub(r'\s+', ' ', strip_dev(r[di] or '')).strip(); date = re.sub(r'\s+', ' ', (r[dti] or '')).strip()
                theme = re.sub(r'\s+', ' ', strip_dev(r[ti] or '')).strip() if ti is not None else ''
                if not day or not date: continue
                paras = [day + ' — ' + date] + (['Theme / additional information: ' + theme] if theme and theme not in ('—', '-') else [])
                newpar.append(dict(month=MK[k], src='parmar_' + k, cat='days', num=None, pages=[int(pg)], paras=paras))
par = newpar

def toks(s):
    out = []
    for w in re.findall(r"[A-Za-z0-9][A-Za-z0-9.'’-]*", s):
        w = w.lower().strip(".'’-")
        if w in STOP or len(w) < 3: continue
        out.append(w)
    return out

NOISE = re.compile(r'PARMAR SSC CURRENT AFFAIRS SHOT|^\s*ª\s*$|^Page \d+$', re.I)
def clean_para(p):
    p = re.sub(r'^[ª•▪➢❖◦●■□►➔✓✔·]\s*', '', p).strip()
    p = re.sub(r'\s{2,}', ' ', p)
    return p

def ind_text(x):
    a = x['options']['ABCD'.index(x['answer'])] if x['answer'] else ''
    return x['q'] + ' ' + a + ' ' + ' '.join(x['notes'] + x['notes_extra'])

docs = []   # unified doc list
for i, x in enumerate(ind):
    docs.append(dict(kind='ind', i=i, month=x['month'], t=toks(ind_text(x))))
for i, x in enumerate(par):
    docs.append(dict(kind='par', i=i, month=x['month'], t=toks(' '.join(x['paras']))))
for k, lst in (('sh1', shot1), ('sh2', shot2)):
    for i, x in enumerate(lst):
        docs.append(dict(kind=k, i=i, month=None, t=toks(x['title'] + ' ' + ' '.join(x['paras']))))
df = collections.Counter()
for d in docs:
    for t in set(d['t']): df[t] += 1
N = len(docs); idf = {t: math.log(N / (1 + c)) for t, c in df.items()}
def vec(ts):
    c = collections.Counter(ts); v = {t: (1 + math.log(n)) * idf[t] for t, n in c.items()}
    nrm = math.sqrt(sum(x * x for x in v.values())) or 1
    return {t: x / nrm for t, x in v.items()}
def cos(a, b):
    if len(a) > len(b): a, b = b, a
    return sum(x * b.get(t, 0) for t, x in a.items())
for d in docs: d['v'] = vec(d['t'])
D = {(d['kind'], d['i']): d for d in docs}

# ---------- month topics: Parmar items are the backbone; Indologus pages attach by similarity ----------
TH = 0.25
topics = []   # list of dict
par_topic = {}
for i, x in enumerate(par):
    t = dict(month=x['month'], cat=x['cat'], parts=[('par', i)], inds=[])
    topics.append(t); par_topic[i] = t
unmatched_ind = []
by_month_par = collections.defaultdict(list)
for i, x in enumerate(par): by_month_par[x['month']].append(i)
ind_link = {}
for i, x in enumerate(ind):
    v = D[('ind', i)]['v']
    best = max(((cos(v, D[('par', j)]['v']), j) for j in by_month_par[x['month']]), default=(0, None))
    if best[0] >= TH and best[1] is not None:
        par_topic[best[1]]['inds'].append(i); ind_link[i] = (best[1], best[0])
    else:
        topics.append(dict(month=x['month'], cat=x['cat'], parts=[('ind', i)], inds=[i], solo_ind=True))
# ---------- SHOT topics: attach to a month topic if similar, else standalone (month inferred or 'ref') ----------
MONTH_RX = re.compile(r'\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+(?:\d{1,2},?\s+)?2026\b|\b\d{1,2}(?:st|nd|rd|th)?\s+(January|February|March|April|May|June|July|August|September|October|November|December),?\s+2026\b')
mnum = {m: '2026-%02d' % (i + 1) for i, m in enumerate(MONTH_NAMES.values())}
def infer_month(text):
    c = collections.Counter()
    for m in MONTH_RX.finditer(text):
        name = m.group(1) or m.group(2); c[mnum[name]] += 1
    return c.most_common(1)[0][0] if c else None
shot_attach = 0
month_topics = collections.defaultdict(list)
for t in topics: month_topics[t['month']].append(t)
def tvec(t):
    ts = []
    for k, i in t['parts']: ts += D[(k, i)]['t']
    for i in t['inds']: ts += D[('ind', i)]['t']
    return vec(ts)
for t in topics: t['v'] = tvec(t)
for kind, lst in (('sh1', shot1), ('sh2', shot2)):
    for i, x in enumerate(lst):
        v = D[(kind, i)]['v']; mon = infer_month(' '.join(x['paras']) + ' ' + x['title'])
        cand = [t for m, ts in month_topics.items() for t in ts if (mon is None or m == mon)] if mon else [t for ts in month_topics.values() for t in ts]
        best = max(((cos(v, t['v']), id(t), t) for t in cand), default=(0, 0, None)); best = (best[0], best[2])
        if best[0] >= 0.3 and best[1] is not None and len(x['paras']) <= 60 and not re.search(r'one liners|^\d+\.', x['title'], re.I):
            best[1].setdefault('shots', []).append((kind, i)); shot_attach += 1
        else:
            topics.append(dict(month=mon or 'ref', cat=x['cat'], parts=[(kind, i)], inds=[], solo_shot=True))
print('topics', len(topics), 'shot attached', shot_attach)

# ---------- build final records ----------
def first_sentence(s, n=95):
    s = re.sub(r'\s+', ' ', s).strip()
    m = re.match(r'(.{20,%d}?)(?:[.;:–—]\s|$)' % n, s)
    t = (m.group(1) if m else s[:n]).strip(' .;:')
    return t[:n]

def ind_title(x):
    for n in x['notes'][:2]:
        n2 = re.sub(r'\(.*?\)', '', n).strip(' :–—-')
        if 4 <= len(n2) <= 70 and ':' not in n2 and '→' not in n2: return n2
    q = re.sub(r'^[^?]{0,25}\?\s*', '', x['q'])
    return first_sentence(q, 90)

SRC_LABEL = {}
def src_info(kind, rec):
    if kind == 'ind':
        k = rec['src']; return dict(src='ind_' + k, label='Indologus %s 2026 Current Affairs' % MLONG[IND_NAME[k].lower()], pdf=k + '.pdf', pages=rec['pages'])
    if kind == 'par':
        k = rec['src'].split('_')[1]; return dict(src=rec['src'], label='Parmar SSC %s 2026 Current Affairs' % MLONG[k], pdf=PARMAR_PDF[k] + '.pdf', pages=rec['pages'])
    if kind == 'sh1': return dict(src='shot1', label='Parmar SSC Current Affairs SHOT 1st Edition 2026', pdf='PARMAR SSC CURRENT AFFAIRS SHOT 1st EDITION _ ENGLISH .pdf', pages=rec['pages'])
    return dict(src='shot2', label='Parmar SSC Current Affairs SHOT IInd Edition 2026', pdf='1796110180_261222_211559.pdf', pages=rec['pages'])

FACT_RX = re.compile(r'^([A-Za-z][A-Za-z0-9 &/’\'().-]{1,40}?)\s*[:→—–-]{1,2}\s*(.{1,200})$')
out = []; cnt = collections.Counter(); conflicts = 0
CAT3 = {c: c[:3] for c in CAT_IDS}
for t in sorted(topics, key=lambda z: (z['month'], z['cat'] or '', z['parts'][0])):
    body = []; mcq = []; title = None; cat = None; imgs_src = []
    for kind, i in t['parts']:
        if kind == 'par':
            r = par[i]; paras = [clean_para(p) for p in r['paras'] if not NOISE.search(p)]
            body.append(dict(**src_info('par', r), paras=paras))
            title = title or first_sentence(paras[0]); cat = cat or r['cat']
        elif kind == 'ind':
            pass
        else:
            r = (shot1 if kind == 'sh1' else shot2)[i]
            body.append(dict(**src_info(kind, r), heading=r['title'], paras=[clean_para(p) for p in r['paras'] if not NOISE.search(p) and clean_para(p)]))
            title = title or r['title']; cat = cat or r['cat']
    for i in t['inds']:
        r = ind[i]; notes = r['notes'] + r['notes_extra']
        body.append(dict(**src_info('ind', r), paras=notes))
        mcq.append(dict(q=r['q'], options=r['options'], answer='ABCD'.index(r['answer']) if r['answer'] else None, src='ind_' + r['src'], pages=r['pages']))
        if r['cat']: cat = r['cat'] if (t.get('solo_ind') or not cat or cat in ('national', 'states')) else cat
        title = title if (title and not t.get('solo_ind')) else ind_title(r)
    for kind, i in t.get('shots', []):
        r = (shot1 if kind == 'sh1' else shot2)[i]
        body.append(dict(**src_info(kind, r), heading=r['title'], paras=[clean_para(p) for p in r['paras'] if not NOISE.search(p) and clean_para(p)]))
    cat = cat or infer_category(' '.join(' '.join(b['paras']) for b in body))
    # light conflict detection on "Key : value" facts
    facts = collections.defaultdict(set)
    for b in body:
        for p in b['paras']:
            m = FACT_RX.match(p)
            if m:
                k = re.sub(r'[^a-z]', '', m.group(1).lower()); v = re.sub(r'[^a-z0-9]', '', m.group(2).lower())[:30]
                if len(k) > 3: facts[k].add((v, b['src']))
    flags = []
    for k, vs in facts.items():
        srcs = {s for _, s in vs}; vals = {v for v, _ in vs}
        if len(srcs) > 1 and len(vals) > 1 and k in ('host','winner','launched','founded','headquarters','theme','venue','capital'):
            flags.append(k)
    if flags: conflicts += 1
    n = cnt[(t['month'], CAT3.get(cat, 'x'))] = cnt[(t['month'], CAT3.get(cat, 'x'))] + 1
    mkey = t['month'].replace('-', '') if t['month'] != 'ref' else 'ref'
    out.append(dict(id=f"{mkey}-{CAT3.get(cat, 'misc')}-{n:03d}", month=t['month'], cat=cat, title=title or 'Untitled', body=body, source_mcq=mcq, images=[], flags=dict(conflict_keys=flags)))
json.dump(out, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
print('records', len(out), 'conflict-flagged', conflicts)
print(collections.Counter(o['month'] for o in out))
print(collections.Counter(o['cat'] for o in out))
