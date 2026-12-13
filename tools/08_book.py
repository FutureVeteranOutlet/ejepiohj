"""Add the textbook (photographed pages) to the site as extra materials.

Input:  content/book/pages/NNN.json — page-by-page transcription checked against the photos
        BOOK_SRC/NNN.jpg            — page photos (only needed when media/book/ is incomplete)
Output: data/docs/bN.js, media/book/*, and the textbook entries in data/course.js and data/search.js.
Run after 07_build.py and before 09_anchors.py.
"""
import glob
import html
import json
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.environ.get('BOOK_SRC', '/tmp/book/pg')
MODULE, CAT = 1, 'textbook'
CAT_ROW = {'id': CAT, 'title': 'Учебник', 'hint': 'Дополнительный материал из учебника: главы приведены полностью, по страницам'}
os.makedirs(f'{ROOT}/media/book', exist_ok=True)

pages = [json.load(open(p, encoding='utf-8')) for p in sorted(glob.glob(f'{ROOT}/content/book/pages/*.json'))]
pages.sort(key=lambda p: (p['page'] is None, p['page'] or 0, p['n']))
# The only page without a printed number is the start of table 1.3, which precedes page 16.
for i, p in enumerate(pages):
    if p['page'] is None:
        nxt = min((q['page'] for q in pages if q['page'] and q['n'] > p['n']), default=None)
        p['page'], p['guess'] = (nxt - 1 if nxt else 0), True
pages.sort(key=lambda p: p['page'])


def plain(s):
    return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', s))).strip()


def scan(p):
    """Page photo -> media/book/pNNN.webp (kept if already there)."""
    out = f'media/book/p{p["page"]:03d}.webp'
    if not os.path.exists(f'{ROOT}/{out}'):
        from PIL import Image
        im = Image.open(f'{SRC}/{p["n"]}.jpg').convert('RGB')
        im.thumbnail((1200, 1700))
        im.save(f'{ROOT}/{out}', quality=72, method=6)
    return out


def crop(p, k, box):
    out = f'media/book/p{p["page"]:03d}-f{k}.webp'
    if not os.path.exists(f'{ROOT}/{out}'):
        from PIL import Image
        im = Image.open(f'{SRC}/{p["n"]}.jpg').convert('RGB')
        w, h = im.size
        pad = 0.05  # boxes were estimated by eye, so keep a generous margin
        x0, y0, x1, y1 = box
        im = im.crop((int(max(0, x0 - pad) * w), int(max(0, y0 - pad) * h), int(min(1, x1 + pad) * w), int(min(1, y1 + pad) * h)))
        im.thumbnail((1100, 1400))
        im.save(f'{ROOT}/{out}', quality=74, method=6)
    return out


def join(a, b):
    """Join text split by a page break; a trailing hyphen is a line-wrap hyphen."""
    if a.endswith('-'):
        print('  joined:', a[-25:], '|', b[:25])
        return a[:-1] + b
    return a + ' ' + b


def table_html(b):
    width = max(len(r) for r in b['rows'])
    rows = []
    for r in b['rows']:
        r = [c.replace('\n', '<br>') for c in r]
        # merged cells were transcribed as text followed by empty cells: let the text span them
        last = max((i for i, c in enumerate(r) if c != ''), default=0)
        span = width - last
        cells = [f'<td>{c}</td>' for c in r[:last]] + [f'<td colspan="{span}">{r[last]}</td>' if span > 1 else f'<td>{r[last]}</td>']
        rows.append('<tr>' + ''.join(cells) + '</tr>')
    cap = f'<p class="tcap"><b>{b["cap"]}</b></p>' if b.get('cap') else ''
    return cap + '<div class="tbl"><table>' + ''.join(rows) + '</table></div>'


def build(chapter_pages):
    """Pages -> sections [{t, h, x}] in the format the reader uses."""
    sections, cur, items = [], {'t': '', 'h': [], 'x': []}, []

    def close_list():
        nonlocal items
        if items:
            cur['h'].append('<ul>' + ''.join(f'<li>{i}</li>' for i in items) + '</ul>')
            items = []

    prev = None
    for p in chapter_pages:
        blocks = p['blocks']
        # A paragraph or list item split by the page break is joined back; the page mark follows it.
        if p.get('cont') and prev is not None and p['page'] - prev == 1 and blocks and blocks[0]['t'] in ('p', 'li'):
            head = blocks[0]['x']
            if blocks[0]['t'] == 'li' and items:
                items[-1] = join(items[-1], head)
                cur['x'][-1] = join(cur['x'][-1], plain(head))
                blocks = blocks[1:]
            elif blocks[0]['t'] == 'p' and not items and cur['h'] and cur['h'][-1].startswith('<p>'):
                cur['h'][-1] = '<p>' + join(cur['h'][-1][3:-4], head) + '</p>'
                cur['x'][-1] = join(cur['x'][-1], plain(head))
                blocks = blocks[1:]
        close_list()
        if prev is not None and p['page'] - prev > 1:
            a, b = prev + 1, p['page'] - 1
            gap = f'страница {a}' if a == b else f'страницы {a}–{b}'
            cur['h'].append(f'<p class="gap">В предоставленных фотографиях учебника {gap} отсутству{"ет" if a == b else "ют"} — текст продолжается со страницы {p["page"]}.</p>')
        prev = p['page']
        label = f'Страница {p["page"]}' + (' (номер не напечатан)' if p.get('guess') else '')
        cur['h'].append(f'<button class="pagemark" data-scan="{scan(p)}"><span>{label}</span><em>показать оригинал</em></button>')
        figs = 0
        for b in blocks:
            t = b['t']
            if t != 'li':
                close_list()
            if t == 'h' and b.get('lvl', 2) <= 2:
                title = plain(b['x']).strip(' :')
                # the page mark belongs to the section that starts on this page
                mark = cur['h'].pop() if cur['h'] and cur['h'][-1].startswith('<button class="pagemark"') else None
                if cur['h'] or cur['t']:
                    sections.append(cur)
                cur = {'t': title, 'h': [mark] if mark else [], 'x': [title]}
            elif t == 'h':
                cur['h'].append(f'<h3>{b["x"]}</h3>')
                cur['x'].append(plain(b['x']))
            elif t == 'p':
                cur['h'].append(f'<p>{b["x"]}</p>')
                cur['x'].append(plain(b['x']))
            elif t == 'li':
                items.append(b['x'])
                cur['x'].append(plain(b['x']))
            elif t == 'note':
                cur['h'].append(f'<aside class="note">{b["x"]}</aside>')
                cur['x'].append(plain(b['x']))
            elif t == 'table':
                cur['h'].append(table_html(b))
                cur['x'].append(plain(b.get('cap', '')))
                cur['x'] += [plain(c) for r in b['rows'] for c in r if c]
            elif t == 'fig':
                figs += 1
                cap = b.get('cap', '')
                src = crop(p, figs, b['box']) if b.get('box') else scan(p)
                cur['h'].append(f'<figure><img loading="lazy" src="{src}" data-full="{scan(p)}" alt="{html.escape(plain(b.get("desc", "") or cap))}">'
                                + (f'<figcaption>{cap}</figcaption>' if cap else '') + '</figure>')
                cur['x'].append(plain(cap))
    close_list()
    if cur['h'] or cur['t']:
        sections.append(cur)
    return [{'t': s['t'], 'h': ''.join(s['h']), 'x': ' '.join(x for x in s['x'] if x)} for s in sections]


chapters = json.load(open(f'{ROOT}/content/book/chapters.json', encoding='utf-8'))
PREFIX = 'window.COURSE='
course = json.loads(open(f'{ROOT}/data/course.js', encoding='utf-8').read().strip()[len(PREFIX):].rstrip(';'))
SP = '__SEARCH('
search = json.loads(open(f'{ROOT}/data/search.js', encoding='utf-8').read().strip()[len(SP):-2])
ids = {c['id'] for c in chapters}
course['docs'] = [d for d in course['docs'] if d['id'] not in ids]
search = [r for r in search if r[0] not in ids]
if not any(c['id'] == CAT for c in course['cats']):
    course['cats'].append(CAT_ROW)

used = 0
for c in chapters:
    cp = [p for p in pages if c['from'] <= p['page'] <= c['to']]
    used += len(cp)
    sections = build(cp)
    chars = sum(len(s['x']) for s in sections)
    course['docs'].append({'id': c['id'], 'm': MODULE, 'cat': CAT, 'title': c['title'], 'ext': 'jpg', 'type': 'scan', 'book': 1,
                           'chars': chars, 'mins': max(1, round(chars / 1100)), 'sections': sum(1 for s in sections if s['t']),
                           'pages': len(cp), 'range': f'{cp[0]["page"]}–{cp[-1]["page"]}'})
    for n, s in enumerate(sections):
        if s['x']:
            search.append([c['id'], n, s['t'][:90], s['x']])
    with open(f'{ROOT}/data/docs/{c["id"]}.js', 'w', encoding='utf-8') as f:
        f.write('__DOC(' + json.dumps({'id': c['id'], 'sections': [{'t': s['t'], 'h': s['h']} for s in sections]},
                                      ensure_ascii=False, separators=(',', ':')) + ');\n')
    print(c['id'], len(cp), 'pages', len(sections), 'sections', chars, 'chars')
assert used == len(pages), f'{len(pages) - used} pages are outside every chapter range'

with open(f'{ROOT}/data/course.js', 'w', encoding='utf-8') as f:
    f.write(PREFIX + json.dumps(course, ensure_ascii=False, separators=(',', ':')) + ';\n')
with open(f'{ROOT}/data/search.js', 'w', encoding='utf-8') as f:
    f.write(SP + json.dumps(search, ensure_ascii=False, separators=(',', ':')) + ');\n')
