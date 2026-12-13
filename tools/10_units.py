"""Cut every source material into small numbered units for writing the master text.

Output (WORK/master): src/<doc>.html — the units of one material, index.tsv — one line per unit.
Unit ids look like `s005#3.1` (document, section, chunk) or `s011#s9-16` (slides 9..16).
Test banks and the paediatric ambulance handbook (s038) are reference materials and are not cut.
"""
import html
import json
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.environ.get('WORK', '/tmp/work') + '/master'
SKIP_CATS = {'tests', 'video', 'master'}
SKIP_DOCS = {'s038'}
LIMIT = 3800
BLOCK = re.compile(r'<p\b[^>]*>.*?</p>|<ul>.*?</ul>|<div class="tbl">.*?</div>|<figure>.*?</figure>|<aside\b[^>]*>.*?</aside>'
                   r'|<button class="pagemark".*?</button>|<h3>.*?</h3>', re.S)

os.makedirs(f'{OUT}/src', exist_ok=True)
course = json.loads(open(f'{ROOT}/data/course.js', encoding='utf-8').read().strip()[len('window.COURSE='):-1])


def plain(s):
    return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', s))).strip()


def clean(b):
    """Source block -> the form the writers see (and may copy)."""
    if b.startswith('<button'):
        return ''
    if b.startswith('<figure>'):
        src = re.search(r'src="([^"]+)"', b).group(1)
        full = re.search(r'data-full="([^"]+)"', b)
        cap = re.search(r'<figcaption>(.*?)</figcaption>', b, re.S)
        alt = re.search(r'alt="([^"]*)"', b)
        return (f'<figure><img src="{src}"' + (f' data-full="{full.group(1)}"' if full else '') + '>'
                + (f'<figcaption>{cap.group(1)}</figcaption>' if cap else '') + '</figure>'
                + (f'<!-- на рисунке: {alt.group(1)} -->' if alt and alt.group(1) else ''))
    b = re.sub(r'<div class="tbl">(.*)</div>', r'\1', b, flags=re.S)
    b = re.sub(r'<p class="[^"]*">', '<p>', b)
    b = re.sub(r'<aside class="note">', '<aside>', b)
    return re.sub(r' loading="lazy"| alt=""', '', b)


rows = []
for d in course['docs']:
    if d['cat'] in SKIP_CATS or d['id'] in SKIP_DOCS:
        continue
    doc = json.loads(open(f'{ROOT}/data/docs/{d["id"]}.js', encoding='utf-8').read().strip()[6:-2])
    out = [f'<!-- МАТЕРИАЛ {d["id"]}: {d["title"]} -->']

    def emit(uid, title, body):
        text = plain(body)
        if not text and '<img' not in body:
            return
        out.append(f'\n<!-- ===== UNIT {uid} | {title} ===== -->\n{body}')
        rows.append([uid, str(len(text)), d['title'], title, text[:170]])

    if d['type'] == 'slides':
        S = doc['slides']
        for a in range(0, len(S), 8):
            part = S[a:a + 8]
            body = '\n'.join(f'<!-- слайд {a + k + 1}: изображение {s["i"]} -->\n<p><b>{html.escape(s["t"])}</b></p>\n'
                             + '\n'.join(f'<p>{html.escape(l)}</p>' for l in s['l'] if l != s['t'])
                             + (f'\n<p>Заметки к слайду: {html.escape(s["n"])}</p>' if s.get('n') else '')
                             for k, s in enumerate(part))
            emit(f'{d["id"]}#s{a + 1}-{a + len(part)}', f'слайды {a + 1}–{a + len(part)}', body)
    else:
        for i, s in enumerate(doc['sections']):
            blocks = BLOCK.findall(s['h'])
            assert len(''.join(blocks)) == len(s['h']), (d['id'], i, BLOCK.sub('', s['h'])[:200])
            chunks, cur, size = [], [], 0
            for b in blocks:
                c = clean(b)
                if not c:
                    continue
                n = len(plain(c))
                if cur and size + n > LIMIT:
                    chunks.append(cur)
                    cur, size = [], 0
                cur.append(c)
                size += n
            if cur:
                chunks.append(cur)
            for k, ch in enumerate(chunks):
                head = f'<h3>{html.escape(s["t"])}</h3>\n' if s['t'] and k == 0 else ''
                emit(f'{d["id"]}#{i}.{k}', s['t'] or '(без заголовка)', head + '\n'.join(ch))
    with open(f'{OUT}/src/{d["id"]}.html', 'w', encoding='utf-8') as f:
        f.write('\n'.join(out) + '\n')

with open(f'{OUT}/index.tsv', 'w', encoding='utf-8') as f:
    f.write('unit\tсимволов\tматериал\tраздел\tначало текста\n')
    f.writelines('\t'.join(r) + '\n' for r in rows)
print(len(rows), 'units;', sum(int(r[1]) for r in rows), 'chars')
