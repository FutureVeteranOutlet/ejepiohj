"""Collect unique source files and normalise legacy Office formats with LibreOffice."""
import hashlib
import json
import os
import shutil
import subprocess
import sys

SRC = 'lekcii'
WORK = os.environ.get('WORK', '/tmp/work')
os.makedirs(f'{WORK}/src', exist_ok=True)
os.makedirs(f'{WORK}/conv', exist_ok=True)


def soffice(fmt, path):
    subprocess.run(['soffice', '--headless', '--convert-to', fmt, '--outdir', f'{WORK}/conv', path],
                   check=False, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=600)


seen = {}
items = []
for root, _, files in sorted(os.walk(SRC)):
    for name in sorted(files):
        if name.startswith('~$'):
            continue
        path = os.path.join(root, name)
        digest = hashlib.sha256(open(path, 'rb').read()).hexdigest()
        rel = os.path.relpath(path, SRC)
        if digest in seen:
            seen[digest]['also'].append(rel)
            continue
        ext = name.rsplit('.', 1)[-1].lower()
        item = {'id': f's{len(items) + 1:03d}', 'rel': rel, 'name': name.rsplit('.', 1)[0].strip(),
                'ext': ext, 'size': os.path.getsize(path), 'also': []}
        seen[digest] = item
        items.append(item)
        shutil.copy(path, f"{WORK}/src/{item['id']}.{ext}")

for it in items:
    p = f"{WORK}/src/{it['id']}.{it['ext']}"
    if it['ext'] == 'doc':
        soffice('docx', p)
    elif it['ext'] == 'ppt':
        soffice('pptx', p)
    if it['ext'] in ('ppt', 'pptx'):
        soffice('pdf', p)
    print(it['id'], it['ext'], it['rel'], flush=True)

json.dump(items, open(f'{WORK}/index.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(len(items), 'unique files', file=sys.stderr)
