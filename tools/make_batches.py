"""Create compact input batches for the language-enrichment pass (one JSON file per batch)."""
import sys, json, os, re
topics = json.load(open(sys.argv[1], encoding='utf-8')); out = sys.argv[2]; os.makedirs(out, exist_ok=True)
MAXC, MAXN = 2200, 30; BATCH_CHARS = 42000
def srctext(t):
    parts = []
    for b in t['body']:
        head = (b.get('heading') + ' — ') if b.get('heading') else ''
        parts.append('[' + b['label'].replace(' 2026 Current Affairs', '').replace('Parmar SSC ', 'Parmar ').replace('Current Affairs ', '') + '] ' + head + ' | '.join(b['paras']))
    s = '\n'.join(parts)
    return s if len(s) <= MAXC else s[:MAXC] + ' …[truncated]'
items = []
for t in topics:
    it = dict(id=t['id'], cat=t['cat'], month=t['month'], draft_title=t['title'], text=srctext(t))
    if t['source_mcq']:
        m = t['source_mcq'][0]; it['mcq'] = dict(q=m['q'], options=m['options'], answer=m['options'][m['answer']] if m['answer'] is not None else None)
    items.append(it)
batches = []; cur = []; chars = 0
for it in items:
    c = len(it['text']) + 300
    if cur and (chars + c > BATCH_CHARS or len(cur) >= MAXN): batches.append(cur); cur = []; chars = 0
    cur.append(it); chars += c
if cur: batches.append(cur)
for i, b in enumerate(batches, 1):
    json.dump(b, open(os.path.join(out, f'b{i:03d}.json'), 'w', encoding='utf-8'), ensure_ascii=False)
print(len(items), 'topics ->', len(batches), 'batches')
