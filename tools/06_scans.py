"""Turn OCR text of scanned PDFs into content blocks; treat text PDFs (slide exports) as slide decks."""
import html
import json
import os
import re
import subprocess

WORK = os.environ.get('WORK', '/tmp/work')
PDF = f'{WORK}/pdf'
SLIDES = f'{WORK}/slides'
SLIDE_PDFS = {'s009', 's059'}  # born-digital PDFs exported from presentations

BUL = re.compile(r'^(?:[•·▪■●○◦®©*»✓]|е|о|—|–|-|\+)\s+(?=\S)')
NUM = re.compile(r'^(?:\d{1,3}\s?[.)]|[а-еa-e]\)|[IVX]{1,4}\.)\s*(?=\S)')


def esc(s):
    return html.escape(s, quote=False)


def join(lines):
    out = ''
    for ln in lines:
        ln = ln.strip()
        if out.endswith('-') and ln[:1].islower() and len(out) > 1 and out[-2].isalpha():
            out = out[:-1] + ln
        else:
            out = (out + ' ' + ln).strip()
    return re.sub(r'\s{2,}', ' ', out)


def page_blocks(text):
    blocks, cur, kind = [], [], 'p'

    def flush():
        nonlocal cur, kind
        if cur:
            t = join(cur)
            letters = [c for c in t if c.isalpha()]
            if kind == 'p' and len(t) < 100 and len(letters) > 3 and (
                    sum(c.isupper() for c in letters) / len(letters) > 0.8
                    or re.match(r'^(Лекция|ЛЕКЦИЯ|Тема|Tema|ТЕМА|План|Тесты?)\b', t)):
                blocks.append({'t': 'h', 'l': 3, 'x': esc(t)})
            elif len(letters) >= 2 or re.search(r'\d', t):
                blocks.append({'t': kind, 'x': esc(t)})
        cur, kind = [], 'p'

    for raw in text.splitlines():
        ln = raw.strip()
        if not ln:
            flush()
            continue
        if BUL.match(ln) and len(ln) > 3:
            flush()
            kind = 'li'
            cur = [BUL.sub('', ln)]
        elif NUM.match(ln):
            flush()
            kind = 'p'
            cur = [ln]
        else:
            cur.append(ln)
    flush()
    return blocks


def main():
    items = [i for i in json.load(open(f'{WORK}/index.json', encoding='utf-8')) if i['ext'] == 'pdf']
    for it in items:
        sid = it['id']
        src = f'{WORK}/src/{sid}.pdf'
        if sid in SLIDE_PDFS:
            if os.path.exists(f'{SLIDES}/{sid}.json'):
                continue
            subprocess.run(['pdftoppm', '-r', '110', '-png', src, f'{SLIDES}/{sid}'], check=True)
            pngs = sorted(f for f in os.listdir(SLIDES) if f.startswith(sid + '-') and f.endswith('.png'))
            slides = []
            for n, png in enumerate(pngs, 1):
                subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', f'{SLIDES}/{png}', '-vf',
                                "scale='min(1280,iw)':-1", '-quality', '78', f'{SLIDES}/{sid}-{n:03d}.webp'], check=True)
                os.remove(f'{SLIDES}/{png}')
                txt = subprocess.run(['pdftotext', '-f', str(n), '-l', str(n), '-layout', src, '-'],
                                     capture_output=True, text=True).stdout
                lines = [re.sub(r'\s{2,}', ' ', l).strip() for l in txt.splitlines() if l.strip()]
                slides.append({'title': lines[0] if lines else '', 'lines': lines, 'notes': ''})
            json.dump(slides, open(f'{SLIDES}/{sid}.json', 'w', encoding='utf-8'), ensure_ascii=False)
            print(sid, 'slides', len(slides))
            continue
        pages = sorted(f for f in os.listdir(PDF) if f.startswith(sid + '-') and f.endswith('.txt'))
        blocks = []
        for n, f in enumerate(pages, 1):
            blocks.append({'t': 'page', 'n': n, 'src': f.replace('.txt', '.webp')})
            blocks += page_blocks(open(f'{PDF}/{f}', encoding='utf-8').read())
        json.dump(blocks, open(f'{WORK}/docs/{sid}.json', 'w', encoding='utf-8'), ensure_ascii=False)
        print(sid, 'pages', len(pages), 'blocks', len(blocks))


if __name__ == '__main__':
    main()
