"""Render every presentation slide to an image and extract slide text and speaker notes."""
import json
import os
import subprocess

from pptx import Presentation
from pptx.util import Emu

WORK = os.environ.get('WORK', '/tmp/work')
OUT = f'{WORK}/slides'
os.makedirs(OUT, exist_ok=True)


def shape_text(shape, out):
    if shape.shape_type == 6:  # group
        for s in shape.shapes:
            shape_text(s, out)
        return
    if shape.has_text_frame:
        for p in shape.text_frame.paragraphs:
            t = ''.join(r.text for r in p.runs).strip()
            if t:
                out.append(t)
    if getattr(shape, 'has_table', False) and shape.has_table:
        for row in shape.table.rows:
            cells = [c.text.strip() for c in row.cells]
            if any(cells):
                out.append(' | '.join(cells))


items = json.load(open(f'{WORK}/index.json', encoding='utf-8'))
for it in items:
    if it['ext'] not in ('ppt', 'pptx'):
        continue
    sid = it['id']
    if os.path.exists(f'{OUT}/{sid}.json'):
        continue
    pptx = f'{WORK}/src/{sid}.pptx' if it['ext'] == 'pptx' else f'{WORK}/conv/{sid}.pptx'
    prs = Presentation(pptx)
    slides = []
    for sl in prs.slides:
        lines = []
        title = sl.shapes.title.text.strip() if sl.shapes.title is not None and sl.shapes.title.has_text_frame else ''
        for sh in sorted(sl.shapes, key=lambda s: (s.top or Emu(0), s.left or Emu(0))):
            shape_text(sh, lines)
        notes = ''
        if sl.has_notes_slide and sl.notes_slide.notes_text_frame is not None:
            notes = sl.notes_slide.notes_text_frame.text.strip()
        slides.append({'title': title, 'lines': lines, 'notes': notes})
    subprocess.run(['pdftoppm', '-r', '110', '-png', f'{WORK}/conv/{sid}.pdf', f'{OUT}/{sid}'], check=True)
    pngs = sorted(f for f in os.listdir(OUT) if f.startswith(sid + '-') and f.endswith('.png'))
    for n, png in enumerate(pngs, 1):
        subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', f'{OUT}/{png}', '-vf', "scale='min(1280,iw)':-1",
                        '-quality', '78', f'{OUT}/{sid}-{n:03d}.webp'], check=True)
        os.remove(f'{OUT}/{png}')
    json.dump(slides, open(f'{OUT}/{sid}.json', 'w', encoding='utf-8'), ensure_ascii=False)
    print(sid, len(slides), 'slides', len(pngs), 'images', sum(len(' '.join(s['lines'])) for s in slides), 'chars',
          sum(len(s['notes']) for s in slides), 'notes', it['rel'], flush=True)
