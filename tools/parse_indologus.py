"""Parse Indologus monthly MCQ+notes PDFs (one topic per page, English lines only)."""
import sys, re, json
sys.path.insert(0, __import__('os').path.dirname(__file__))
from common import *

TAGWORDS = {w.lower() for w in """Award Awards Days Theme Central Scheme Appointment First Sports Sport Summit Index Exercise Environment
Defence State Banking Art Culture Sci Tech Book International MoU Economic Space Film PM President Passed Away GI Tag
Operation Polity Renamed Rename National Bill Report Governor App Portal Upcoming Festival Infrastructure Initiative Mission
CM Heritage Days& & ISRO""".split()}
TAGMAP = [  # (regex over lowercased tag line, category)
 (r'appointment|pm president|governor|\bcm\b','appointments'),
 (r'award|film','awards'), (r'book','books'),
 (r'index|report','rankings'), (r'sport','sports'),
 (r'exercise|defence|operation','defence'), (r'sci tech|space|isro','scitech'),
 (r'days|theme','days'), (r'banking|economic','economy'), (r'environment','environment'),
 (r'summit','summits'), (r'scheme|app|portal|initiative|mission','schemes'),
 (r'international|mou','international'), (r'passed away','obituary'),
 (r'art|culture|festival|heritage|gi tag','artculture'),
 (r'polity|bill|national|state|renam|infrastructure','national'),
]
def is_tag(line):
    t = re.sub(r'[&]', ' ', line).split()
    return 0 < len(t) <= 5 and all(w.lower().strip('.') in TAGWORDS for w in t)

def tag_cat(tag):
    t = tag.lower()
    for rx, c in TAGMAP:
        if re.search(rx, t): return c
    return None

def clean_lines(raw):
    out = []
    for l in raw.split('\n'):
        l = l.rstrip()
        if not l.strip() or l.strip() == 'I N D O L O G U S': continue
        if has_dev(l):
            l = strip_dev(l)
            if not l or len(re.findall(r'[A-Za-z]', l)) < 3: continue
        out.append(l.strip())
    return out

def join_notes(lines):
    """Merge wrapped lines; a new item starts at a bullet marker, divider or heading-looking line."""
    items = []
    for l in lines:
        if re.fullmatch(r'[_\-–—\s]{3,}', l):
            continue
        bullet = bool(BULLET_RE.match(l)) or bool(re.match(r'^(o|\d+[.)])\s+\S', l))
        txt = BULLET_RE.sub('', l)
        txt = re.sub(r'^(o\s+)', '', txt).strip()
        if not txt: continue
        if bullet or not items or re.match(r'^[A-Z0-9][A-Za-z0-9 &\'’./()-]{0,40}\s*:\s', txt) and False:
            items.append(txt)
        else:
            # wrapped continuation unless the previous item clearly ended a sentence and this starts a capitalised title
            items[-1] = (items[-1] + ' ' + txt).strip()
    return [re.sub(r'\s+', ' ', i) for i in items]

def parse(path, month):
    text = open(path, encoding='utf-8').read()
    pages = text.split('<<<PAGE ')[1:]
    topics = []
    for p in pages:
        num = int(p.split('>>>')[0]); body = p.split('>>>', 1)[1]
        if num == 1: continue
        lines = clean_lines(body)
        if not lines: continue
        ai = next((i for i, l in enumerate(lines) if re.match(r'Ans\s*:', l)), None)
        if ai is None:
            # continuation page -> attach to previous topic
            if topics:
                topics[-1]['notes_extra'].extend(join_notes([l for l in lines if not is_tag(l)]))
                topics[-1]['pages'].append(num)
            continue
        ans = re.match(r'Ans\s*:\s*([A-D])', lines[ai]).group(1) if re.match(r'Ans\s*:\s*([A-D])', lines[ai]) else None
        # question = lines before first option "A."
        oi = next((i for i, l in enumerate(lines) if re.match(r'A[.)]\s', l)), None)
        if oi is None: continue
        q = ' '.join(lines[:oi]).strip()
        opts = []
        notes_lines = []; tag = None
        for k in range(oi, len(lines)):
            l = lines[k]
            m = re.match(r'([A-D])[.)]\s*(.*)', l)
            if k < ai and m and len(opts) < 4 and m.group(1) == 'ABCD'[len(opts)]:
                opts.append(m.group(2).strip()); continue
            if k == ai: continue
            if k < ai and opts and len(opts) <= 4 and not BULLET_RE.match(l) and not is_tag(l):
                opts[-1] += ' ' + l; continue          # wrapped option text
            if is_tag(l): tag = (tag + ' ' + l) if tag else l; continue
            notes_lines.append(l)
        if len(opts) < 4: continue
        notes = join_notes(notes_lines)
        topics.append(dict(month=month, page=num, pages=[num], q=q, options=opts, answer=ans, tag=tag,
                           cat=tag_cat(tag) if tag else None, notes=notes, notes_extra=[]))
    return topics

if __name__ == '__main__':
    import glob
    src = json.load(open(sys.argv[1]))
    out = {}
    MAP = {'1797953695':'2026-01','1797953754':'2026-02','1797953787':'2026-03','1797954047':'2026-04','1797954067':'2026-05',
           '1797954080':'2026-06','1797954099':'2026-07','1797954112':'2026-08','1797954128':'2026-09','1797954160':'2026-10','1797954178':'2026-11'}
    allt = []
    for k, m in MAP.items():
        t = parse(f'{sys.argv[2]}/ind_{k}.txt', m)
        for x in t: x['src'] = k
        allt += t
        print(m, len(t), sum(1 for x in t if x['cat']), 'with cat')
    json.dump(allt, open(sys.argv[3], 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
