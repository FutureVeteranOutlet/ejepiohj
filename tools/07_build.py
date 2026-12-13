"""Assemble the static site data (data/, media/) from the extracted sources."""
import html
import json
import os
import re
import shutil
import sys

sys.path.insert(0, os.path.dirname(__file__))
from catalog import CATS, DOCS, MODULES  # noqa: E402

WORK = os.environ.get('WORK', '/tmp/work')
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
for d in ('data/docs', 'media/img', 'media/slides', 'media/scans', 'media/video'):
    os.makedirs(f'{ROOT}/{d}', exist_ok=True)

CALLOUT = re.compile(r'^(?:<[^>]+>)*\s*(Внимание|Запомните|Запомни|Важно|ВАЖНО|ВНИМАНИЕ|ЗАПОМНИТЕ|Помните|NB|Примечание|Нельзя|НЕЛЬЗЯ)\b')


def plain(s):
    return html.unescape(re.sub(r'<[^>]+>', ' ', s)).replace('\xa0', ' ').strip()


def cell_html(c):
    x = c if isinstance(c, str) else c['x']
    return re.sub(r'<img src="([^"]+)">', r'<img loading="lazy" src="media/img/\1" alt="">', x)


def render(blocks):
    """Blocks -> list of sections {t: title, h: html, x: plain text}."""
    sections, cur, items = [], {'t': '', 'h': [], 'x': []}, []

    def close_list():
        nonlocal items
        if items:
            cur['h'].append('<ul>' + ''.join(f'<li>{i}</li>' for i in items) + '</ul>')
            items = []

    for b in blocks:
        t = b['t']
        if t != 'li':
            close_list()
        if t == 'h':
            if cur['h'] or cur['t']:
                sections.append(cur)
            title = re.sub(r'\s+', ' ', plain(b['x'])).strip(' :')
            cur = {'t': title, 'h': [], 'x': [title]}
        elif t == 'p':
            x = b['x']
            cls = ' class="callout"' if CALLOUT.match(x) else ''
            cur['h'].append(f'<p{cls}>{x}</p>')
            cur['x'].append(plain(x))
        elif t == 'li':
            items.append(b['x'])
            cur['x'].append(plain(b['x']))
        elif t == 'note':
            cur['h'].append(f'<aside class="note">{cell_html(b["x"])}</aside>')
            cur['x'].append(plain(b['x']))
        elif t == 'img':
            cur['h'].append(f'<figure><img loading="lazy" src="media/img/{b["src"]}" alt=""></figure>')
        elif t == 'page':
            cur['h'].append(f'<button class="pagemark" data-scan="media/scans/{b["src"]}">'
                            f'<span>Страница {b["n"]}</span><em>показать оригинал</em></button>')
        elif t == 'table':
            rows = []
            for r in b['rows']:
                tds = []
                for c in r:
                    span = f' colspan="{c["span"]}"' if isinstance(c, dict) else ''
                    tds.append(f'<td{span}>{cell_html(c)}</td>')
                    cur['x'].append(plain(c if isinstance(c, str) else c['x']))
                rows.append('<tr>' + ''.join(tds) + '</tr>')
            cur['h'].append('<div class="tbl"><table>' + ''.join(rows) + '</table></div>')
    close_list()
    if cur['h'] or cur['t']:
        sections.append(cur)
    return [{'t': s['t'], 'h': ''.join(s['h']), 'x': ' '.join(x for x in s['x'] if x)} for s in sections]


def write_js(path, call, obj):
    with open(path, 'w', encoding='utf-8') as f:
        f.write(f'{call}(' + json.dumps(obj, ensure_ascii=False, separators=(',', ':')) + ');\n')


index = {i['id']: i for i in json.load(open(f'{WORK}/index.json', encoding='utf-8'))}
missing = set(index) - set(DOCS)
assert not missing, f'not in catalogue: {missing}'

docs, search = [], []
for sid, (mod, cat, title) in DOCS.items():
    it = index[sid]
    meta = {'id': sid, 'm': mod, 'cat': cat, 'title': title, 'ext': it['ext'], 'size': it['size'],
            'orig': 'lekcii/' + it['rel'], 'file': os.path.basename(it['rel'])}
    if it['ext'] == 'mp4':
        meta.update(type='video', src=f'media/video/{sid}.mp4', poster=f'media/video/{sid}.jpg')
    elif os.path.exists(f'{WORK}/slides/{sid}.json'):
        slides = json.load(open(f'{WORK}/slides/{sid}.json', encoding='utf-8'))
        out = []
        for n, s in enumerate(slides, 1):
            img = f'{sid}-{n:03d}.webp'
            if not os.path.exists(f'{ROOT}/media/slides/{img}'):
                shutil.copy(f'{WORK}/slides/{img}', f'{ROOT}/media/slides/{img}')
            lines = [l for l in s['lines'] if l.strip()]
            out.append({'i': f'media/slides/{img}', 't': s['title'] or (lines[0] if lines else ''), 'l': lines,
                        'n': s['notes']})
            text = ' '.join(lines + [s['notes']]).strip()
            if text:
                search.append([sid, n - 1, out[-1]['t'][:90], text])
        meta.update(type='slides', count=len(out), chars=sum(len(' '.join(o['l'])) for o in out))
        write_js(f'{ROOT}/data/docs/{sid}.js', '__DOC', {'id': sid, 'slides': out})
    else:
        blocks = json.load(open(f'{WORK}/docs/{sid}.json', encoding='utf-8'))
        for b in blocks:
            if b['t'] == 'page' and not os.path.exists(f'{ROOT}/media/scans/{b["src"]}'):
                shutil.copy(f'{WORK}/pdf/{b["src"]}', f'{ROOT}/media/scans/{b["src"]}')
        sections = render(blocks)
        chars = sum(len(s['x']) for s in sections)
        pages = sum(1 for b in blocks if b['t'] == 'page')
        meta.update(type='scan' if pages else 'text', chars=chars, mins=max(1, round(chars / 1100)),
                    sections=sum(1 for s in sections if s['t']))
        if pages:
            meta['pages'] = pages
        for n, s in enumerate(sections):
            if s['x']:
                search.append([sid, n, s['t'][:90], s['x']])
        write_js(f'{ROOT}/data/docs/{sid}.js', '__DOC',
                 {'id': sid, 'sections': [{'t': s['t'], 'h': s['h']} for s in sections]})
    docs.append(meta)

for f in os.listdir(f'{WORK}/img'):
    if not os.path.exists(f'{ROOT}/media/img/{f}'):
        shutil.copy(f'{WORK}/img/{f}', f'{ROOT}/media/img/{f}')

trainers = {}
for m in MODULES:
    p = f"{ROOT}/content/trainers/l{m['n']}.json"
    if os.path.exists(p):
        trainers[m['n']] = json.load(open(p, encoding='utf-8'))

course = {'modules': MODULES, 'cats': [{'id': c[0], 'title': c[1], 'hint': c[2]} for c in CATS], 'docs': docs,
          'trainers': trainers}
with open(f'{ROOT}/data/course.js', 'w', encoding='utf-8') as f:
    f.write('window.COURSE=' + json.dumps(course, ensure_ascii=False, separators=(',', ':')) + ';\n')
write_js(f'{ROOT}/data/search.js', '__SEARCH', search)

total = sum(d.get('chars', 0) for d in docs)
print(len(docs), 'docs;', total, 'chars;', sum(d.get('count', 0) for d in docs), 'slides;',
      sum(d.get('pages', 0) for d in docs), 'scan pages;', len(search), 'search rows; trainers', sorted(trainers))
