"""Extract educationally useful images from source PDFs and map them to topics (originals untouched)."""
import sys, os, io, json, hashlib, collections, warnings
sys.path.insert(0, r"C:\Users\jneyyala\AppData\Roaming\Python\Python312\site-packages")
warnings.filterwarnings("ignore")
import pymupdf
from PIL import Image

topics_path, sources_path, outdir, report = sys.argv[1:5]
topics = json.load(open(topics_path, encoding='utf-8'))
src = json.load(open(sources_path)); src['shot1'] = src.pop('shot_1st'); src['shot2'] = src.pop('comp_1796110180')
for k in list(src):
    if k.startswith('ind_') or k.startswith('parmar_') or k.startswith('shot'): pass
# (src key, page) -> topic ids
pagemap = collections.defaultdict(list)
for t in topics:
    for b in t['body']:
        for p in b['pages']: pagemap[(b['src'], p)].append(t['id'])
bysrc = collections.defaultdict(set)
for (s, p) in pagemap: bysrc[s].add(p)
os.makedirs(outdir, exist_ok=True)
results = collections.defaultdict(list); log = []
for s, pages in sorted(bysrc.items()):
    if s not in src: continue
    d = pymupdf.open(src[s]); counts = collections.Counter()
    infos = {}
    for pn in pages:
        if pn - 1 >= d.page_count: continue
        page = d[pn - 1]; pa = page.rect.width * page.rect.height
        lst = []
        for im in page.get_image_info(xrefs=True):
            x = im.get('xref')
            if not x: continue
            w, h = im['width'], im['height']; bb = pymupdf.Rect(im['bbox'])
            if w < 140 or h < 140: continue
            area = bb.width * bb.height
            if area / pa > 0.82 or area / pa < 0.03: continue
            ar = bb.width / max(bb.height, 1)
            if ar > (3.3) or ar < 0.25: continue
            lst.append((x, bb, w, h))
            counts[x] += 1
        infos[pn] = lst
    # drop recurring decoration (logos/backgrounds appear on many pages)
    for pn, lst in infos.items():
        tids = pagemap[(s, pn)]
        keep = [(x, bb, w, h) for x, bb, w, h in lst if counts[x] <= 3]
        if not keep or len(tids) != 1: 
            if keep and len(tids) > 1: log.append(f'{s} p{pn}: {len(keep)} image(s) skipped (page shared by {len(tids)} topics)')
            continue
        keep.sort(key=lambda z: -(z[2] * z[3]))
        for n, (x, bb, w, h) in enumerate(keep[:2]):
            tid = tids[0]
            if len(results[tid]) >= 3: break
            try:
                info = d.extract_image(x); img = Image.open(io.BytesIO(info['image']))
                if info.get('smask'):
                    m = Image.open(io.BytesIO(d.extract_image(info['smask'])['image'])).convert('L')
                    img = img.convert('RGBA'); img.putalpha(m.resize(img.size))
                if img.mode in ('RGBA', 'LA', 'P'):
                    bg = Image.new('RGB', img.size, (255, 255, 255)); img = img.convert('RGBA'); bg.paste(img, mask=img.split()[-1]); img = bg
                else: img = img.convert('RGB')
                img.thumbnail((560, 560))
                g = img.convert('L'); px = g.getdata(); nonwhite = sum(1 for v in px if v < 235) / len(px)
                if nonwhite < 0.10:
                    log.append(f'{s} p{pn}: near-blank overlay dropped (likely handwritten annotation layer)'); continue
                rgb = list(img.getdata()); ink = [p for p in rgb if min(p) < 225]
                red = sum(1 for r, gg, b in ink if r > 170 and gg < 110 and b < 110) / max(len(ink), 1)
                if red > 0.6 and nonwhite < 0.35:
                    log.append(f'{s} p{pn}: red pen-stroke overlay dropped'); continue
                hsh = hashlib.md5(img.tobytes()[:20000]).hexdigest()[:8]
                if any(r['hash'] == hsh for r in results[tid]): continue
                mdir = os.path.join(outdir, tids[0].split('-')[0]); os.makedirs(mdir, exist_ok=True)
                fn = f"{tid}-{len(results[tid]) + 1}.jpg"; img.save(os.path.join(mdir, fn), 'JPEG', quality=74, optimize=True)
                results[tid].append(dict(file=f"{tid.split('-')[0]}/{fn}", hash=hsh, pdf=os.path.basename(src[s]), src=s, page=pn, w=img.width, h=img.height,
                                         origin='extracted', cleaned=False, desc=''))
            except Exception as e:
                log.append(f'{s} p{pn} xref{x}: {e}')
    print(s, 'done', sum(1 for t in results if t.split('-')[0] and any(r['src'] == s for r in results[t])), flush=True)
json.dump(results, open(report, 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
open(report + '.log', 'w', encoding='utf-8').write('\n'.join(log))
print('topics with images', len(results), 'images', sum(len(v) for v in results.values()))
