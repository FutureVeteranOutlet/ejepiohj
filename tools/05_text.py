"""Dump plain text of extracted documents (for review and for authoring the trainers)."""
import html
import json
import os
import re

WORK = os.environ.get('WORK', '/tmp/work')
os.makedirs(f'{WORK}/text', exist_ok=True)


def plain(s):
    return html.unescape(re.sub(r'<[^>]+>', '', s.replace('<br>', '\n'))).strip()


for it in json.load(open(f'{WORK}/index.json', encoding='utf-8')):
    p = f"{WORK}/docs/{it['id']}.json"
    if not os.path.exists(p):
        continue
    out = [f"# FILE {it['rel']}"]
    for b in json.load(open(p, encoding='utf-8')):
        if b['t'] == 'h':
            out.append('\n## ' + plain(b['x']))
        elif b['t'] == 'li':
            out.append('- ' + plain(b['x']))
        elif b['t'] in ('p', 'note'):
            out.append(plain(b['x']))
        elif b['t'] == 'table':
            for r in b['rows']:
                out.append(' | '.join(plain(c if isinstance(c, str) else c['x']) for c in r))
        elif b['t'] == 'img':
            out.append(f"[image {b['src']}]")
    open(f"{WORK}/text/{it['id']}.txt", 'w', encoding='utf-8').write('\n'.join(out))
