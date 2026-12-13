"""Point every trainer item at the passage that supports it.

Reads data/course.js and data/docs/*.js, and writes `at: [docId, sectionOrSlideIndex, snippet]`
into each quiz question, flashcard, algorithm and case step. The reader uses the snippet to
scroll to and highlight the exact paragraph, list item or table row. Run after 07/08.
"""
import html
import json
import math
import os
import re
from collections import Counter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PREFIX = 'window.COURSE='
raw = open(f'{ROOT}/data/course.js', encoding='utf-8').read().strip()
course = json.loads(raw[len(PREFIX):].rstrip(';'))

BLOCK = re.compile(r'<(p|li|tr)\b[^>]*>(.*?)</\1>', re.S)
WORD = re.compile(r'[а-яёa-z0-9]+')


def text_of(h):
    """Same text the browser exposes as textContent, whitespace collapsed."""
    return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', '', h))).strip()


def stems(s):
    out = []
    for w in WORD.findall(s.lower().replace('ё', 'е')):
        if w.isdigit() or len(w) >= 4:
            out.append(w if w.isdigit() else w[:6])
    return out


def load(doc_id):
    src = open(f'{ROOT}/data/docs/{doc_id}.js', encoding='utf-8').read().strip()
    return json.loads(src[len('__DOC('):-2])


# passages[doc] = [(index, snippet, stem set, length)]
passages = {}
for d in course['docs']:
    if d['type'] == 'video':
        continue
    doc, rows = load(d['id']), []
    if d['type'] == 'slides':
        for i, s in enumerate(doc['slides']):
            t = ' '.join(s['l'] + [s.get('n') or ''])
            if t.strip():
                rows.append((i, '', set(stems(t)), len(t)))
    else:
        for i, s in enumerate(doc['sections']):
            found = False
            for m in BLOCK.finditer(s['h']):
                t = text_of(m.group(2))
                if len(t) >= 25:
                    rows.append((i, t[:60], set(stems(s['t'] + ' ' + t)), len(t)))
                    found = True
            if not found and s['t']:
                rows.append((i, '', set(stems(s['t'])), len(s['t'])))
    passages[d['id']] = rows

text_ids = {d['id'] for d in course['docs'] if d['type'] in ('text', 'scan') and d.get('cat') != 'master'}
by_mod = {}
for d in (d for d in course['docs'] if d.get('cat') != 'master'):
    by_mod.setdefault(d['m'], []).append(d['id'])


def best(query, doc_ids, idf):
    top = (0, None)
    for doc_id in doc_ids:
        for i, snip, st, ln in passages.get(doc_id, []):
            score = sum(w * idf.get(s, 0) for s, w in query.items() if s in st)
            score /= 1 + math.log(1 + ln / 400)
            if score > top[0]:
                top = (score, [doc_id, i, snip])
    return top


stats = Counter()
for n, T in course['trainers'].items():
    ids = [i for i in by_mod.get(int(n), []) if i in passages]
    texts = [i for i in ids if i in text_ids]
    df, total = Counter(), 0
    for i in ids:
        for _, _, st, _ in passages[i]:
            df.update(st)
            total += 1
    idf = {s: math.log(1 + total / c) for s, c in df.items()}

    def anchor(item, parts):
        query = Counter()
        for text, weight in parts:
            for s in set(stems(text)):
                query[s] = max(query[s], weight)
        full = sum(w * idf.get(s, 0) for s, w in query.items()) or 1
        src = item.get('src')
        score, at = best(query, [src], idf) if src in passages else (0, None)
        # The named source may only mention the topic; prefer a clearly better passage in the same lecture.
        if score < 0.35 * full:
            score2, at2 = best(query, texts, idf)
            if at2 and score2 > score * 1.4:
                score, at = score2, at2
        if at:
            item['at'] = at
            stats['anchored' if at[2] or at[0] != src else 'section'] += 1
        else:
            stats['none'] += 1

    for q in T.get('quiz', []):
        anchor(q, [(q['options'][q['answer']], 2), (q['q'], 1), (q.get('explain', ''), 1)])
    for c in T.get('flashcards', []):
        anchor(c, [(c['q'], 2), (c['a'], 1)])
    for o in T.get('order', []):
        anchor(o, [(o['title'], 2), (' '.join(o['steps']), 1)])
    for c in T.get('cases', []):
        for s in c['steps']:
            if c.get('src'):
                s.setdefault('src', c['src'])
            anchor(s, [(s['options'][s['answer']], 2), (s['q'], 1), (s.get('explain', ''), 1)])

with open(f'{ROOT}/data/course.js', 'w', encoding='utf-8') as f:
    f.write(PREFIX + json.dumps(course, ensure_ascii=False, separators=(',', ':')) + ';\n')
print(dict(stats))
