"""Render scanned PDF pages and OCR them (Russian). Resumable; run with N parallel workers."""
import json
import os
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor

WORK = os.environ.get('WORK', '/tmp/work')
OUT = f'{WORK}/pdf'
os.makedirs(OUT, exist_ok=True)
items = [i for i in json.load(open(f'{WORK}/index.json', encoding='utf-8')) if i['ext'] == 'pdf']


def pages(pdf):
    out = subprocess.run(['pdfinfo', pdf], capture_output=True, text=True).stdout
    return int([l for l in out.splitlines() if l.startswith('Pages')][0].split()[1])


def work(job):
    sid, pdf, n = job
    base = f'{OUT}/{sid}-{n:03d}'
    if os.path.exists(base + '.hocr') and os.path.exists(base + '.webp'):
        return
    subprocess.run(['pdftoppm', '-r', '220', '-f', str(n), '-l', str(n), '-singlefile', '-png', pdf, base], check=True)
    subprocess.run(['tesseract', base + '.png', base, '-l', 'rus+eng', '--psm', '3', 'txt', 'hocr'],
                   check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                   env={**os.environ, 'OMP_THREAD_LIMIT': '1'})
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', base + '.png', '-vf', 'scale=1200:-1',
                    '-quality', '70', base + '.webp'], check=True)
    os.remove(base + '.png')
    print(base, flush=True)


jobs = []
for it in items:
    pdf = f"{WORK}/src/{it['id']}.pdf"
    jobs += [(it['id'], pdf, n) for n in range(1, pages(pdf) + 1)]
with ThreadPoolExecutor(int(sys.argv[1]) if len(sys.argv) > 1 else 2) as ex:
    list(ex.map(work, jobs))
print('OCR DONE', len(jobs))
