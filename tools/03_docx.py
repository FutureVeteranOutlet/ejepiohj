"""Extract DOCX documents into ordered content blocks (headings, paragraphs, lists, tables, images)."""
import hashlib
import html
import json
import os
import re
import subprocess

from docx import Document
from docx.oxml.ns import qn
from docx.table import Table
from docx.text.paragraph import Paragraph

WORK = os.environ.get('WORK', '/tmp/work')
IMG = f'{WORK}/img'
os.makedirs(IMG, exist_ok=True)
os.makedirs(f'{WORK}/docs', exist_ok=True)

BULLET = re.compile(r'^\s*([•·▪■●○◦✓✔►➢➤\-–—*])\s+')
NUMBER = re.compile(r'^\s*(\d{1,2}[.)]|[а-яa-z]\))\s+')
RASTER = {'png': 'png', 'jpeg': 'jpg', 'jpg': 'jpg', 'gif': 'gif', 'webp': 'webp'}


def save_image(part):
    """Store an image part as a web-friendly file and return its file name (or None)."""
    blob = part.blob
    ext = part.partname.rsplit('.', 1)[-1].lower()
    digest = hashlib.sha1(blob).hexdigest()[:16]
    if ext in RASTER:
        name = f'{digest}.{RASTER[ext]}'
        if not os.path.exists(f'{IMG}/{name}'):
            open(f'{IMG}/{name}', 'wb').write(blob)
        return name
    name = f'{digest}.png'
    if not os.path.exists(f'{IMG}/{name}'):
        raw = f'{IMG}/{digest}.{ext}'
        open(raw, 'wb').write(blob)
        if ext in ('emf', 'wmf'):
            subprocess.run(['soffice', '--headless', '--convert-to', 'png', '--outdir', IMG, raw],
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=120)
        else:
            subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', raw, f'{IMG}/{name}'])
        os.remove(raw)
    return name if os.path.exists(f'{IMG}/{name}') else None


def run_html(p, doc):
    """Inline HTML for a paragraph plus the images it anchors."""
    out, images = [], []
    for r in p._p.iter(qn('w:r')):
        for blip in r.iter(qn('a:blip')):
            rid = blip.get(qn('r:embed'))
            if rid and rid in doc.part.related_parts:
                images.append(save_image(doc.part.related_parts[rid]))
        for im in r.iter('{urn:schemas-microsoft-com:vml}imagedata'):
            rid = im.get(qn('r:id'))
            if rid and rid in doc.part.related_parts:
                images.append(save_image(doc.part.related_parts[rid]))
        text = ''
        for node in r:
            if node.tag == qn('w:t'):
                text += node.text or ''
            elif node.tag == qn('w:tab'):
                text += ' '
            elif node.tag in (qn('w:br'), qn('w:cr')):
                text += '\n'
            elif node.tag == qn('w:noBreakHyphen'):
                text += '-'
        if not text:
            continue
        rpr = r.find(qn('w:rPr'))

        def on(tag):
            el = rpr.find(qn(tag)) if rpr is not None else None
            return el is not None and el.get(qn('w:val')) not in ('0', 'false', 'none')
        t = html.escape(text, quote=False).replace('\n', '<br>')
        va = rpr.find(qn('w:vertAlign')) if rpr is not None else None
        if va is not None and va.get(qn('w:val')) == 'superscript':
            t = f'<sup>{t}</sup>'
        elif va is not None and va.get(qn('w:val')) == 'subscript':
            t = f'<sub>{t}</sub>'
        if on('w:i'):
            t = f'<i>{t}</i>'
        if on('w:u'):
            t = f'<u>{t}</u>'
        if on('w:b'):
            t = f'<b>{t}</b>'
        out.append(t)
    s = ''.join(out)
    for tag in ('b', 'i', 'u'):
        s = re.sub(rf'</{tag}>(\s*)<{tag}>', r'\1', s)
    return s.strip(), [i for i in images if i]


def plain(s):
    return html.unescape(re.sub(r'<[^>]+>', '', s)).strip()


def para_blocks(p, doc):
    h, images = run_html(p, doc)
    blocks = [{'t': 'img', 'src': i} for i in images]
    text = plain(h)
    if not text:
        return blocks
    style = (p.style.name or '').lower() if p.style is not None else ''
    ppr = p._p.pPr
    is_list = ppr is not None and ppr.numPr is not None
    all_bold = bool(re.fullmatch(r'(<[^>]+>)*<b>.*</b>(<[^>]+>)*', h, re.S)) and h.count('<b>') == 1
    if style.startswith('heading') or style.startswith('заголовок') or style == 'title':
        lvl = 2 if style in ('title', 'heading 1', 'заголовок 1') else 3
        blocks.append({'t': 'h', 'l': lvl, 'x': re.sub(r'</?[bu]>', '', h)})
    elif len(text) < 110 and not text.endswith(('.', ';', ',')) and (all_bold or (text.isupper() and len(text) > 3)) \
            and not is_list and not BULLET.match(text):
        blocks.append({'t': 'h', 'l': 3, 'x': re.sub(r'</?[bu]>', '', h)})
    elif is_list or 'list' in style or 'список' in style:
        blocks.append({'t': 'li', 'x': h})
    elif BULLET.match(text):
        blocks.append({'t': 'li', 'x': re.sub(r'^((?:<[^>]+>)*)\s*[•·▪■●○◦✓✔►➢➤\-–—*]\s+', r'\1', h, count=1)})
    else:
        blocks.append({'t': 'p', 'x': h})
    return blocks


def table_block(tbl, doc):
    rows = []
    for row in tbl.rows:
        cells, last = [], None
        for cell in row.cells:
            if cell._tc is last:
                continue
            last = cell._tc
            parts = []
            for child in cell._tc.iterchildren():
                if child.tag == qn('w:p'):
                    h, imgs = run_html(Paragraph(child, cell), doc)
                    parts += [f'<img src="{i}">' for i in imgs]
                    if h:
                        parts.append(h)
                elif child.tag == qn('w:tbl'):
                    inner = table_block(Table(child, cell), doc)
                    parts.append('<br>'.join(' | '.join(c for c in r) for r in inner['rows']))
            span = cell._tc.tcPr.gridSpan.val if cell._tc.tcPr is not None and cell._tc.tcPr.gridSpan is not None else 1
            cells.append({'x': '<br>'.join(parts), 'span': span} if span and span > 1 else '<br>'.join(parts))
        rows.append(cells)
    return {'t': 'table', 'rows': rows}


def extract(path):
    doc = Document(path)
    blocks = []
    for child in doc.element.body.iterchildren():
        if child.tag == qn('w:p'):
            blocks += para_blocks(Paragraph(child, doc), doc)
        elif child.tag == qn('w:tbl'):
            tb = table_block(Table(child, doc), doc)
            flat = [c for r in tb['rows'] for c in r]
            if len(tb['rows']) == 1 and len(flat) == 1:
                # single-cell tables are used as framed notes
                cell = flat[0] if isinstance(flat[0], str) else flat[0]['x']
                blocks.append({'t': 'note', 'x': cell})
            elif any(flat):
                blocks.append(tb)
        elif child.tag == qn('w:sdt'):
            for p in child.iter(qn('w:p')):
                blocks += para_blocks(Paragraph(p, doc), doc)
    # text boxes are not part of the body flow; keep their text so nothing is lost
    seen = {plain(b.get('x', '')) for b in blocks}
    for txbx in doc.element.body.iter(qn('w:txbxContent')):
        for p in txbx.iter(qn('w:p')):
            h, _ = run_html(Paragraph(p, doc), doc)
            if plain(h) and plain(h) not in seen:
                seen.add(plain(h))
                blocks.append({'t': 'note', 'x': h})
    return blocks


if __name__ == '__main__':
    items = json.load(open(f'{WORK}/index.json', encoding='utf-8'))
    for it in items:
        if it['ext'] not in ('doc', 'docx'):
            continue
        path = f"{WORK}/src/{it['id']}.docx" if it['ext'] == 'docx' else f"{WORK}/conv/{it['id']}.docx"
        try:
            blocks = extract(path)
        except Exception as e:  # noqa: BLE001
            print('FAIL', it['id'], it['rel'], e)
            continue
        json.dump(blocks, open(f"{WORK}/docs/{it['id']}.json", 'w', encoding='utf-8'), ensure_ascii=False)
        kinds = {}
        for b in blocks:
            kinds[b['t']] = kinds.get(b['t'], 0) + 1
        chars = sum(len(plain(b.get('x', ''))) for b in blocks)
        print(it['id'], chars, kinds, it['rel'])
