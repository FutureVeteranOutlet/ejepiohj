"""Build the master text («суперлекция») into the site.

Input:  content/master/plan.json   — parts and chapters, with the source units of every chapter
        content/master/kNN.html    — chapter text; every block names its source units in data-src
Output: data/docs/kNN.js and the master entries in data/course.js and data/search.js.
Unit ids: `s005#3.1` = material s005, section 3; `s011#s9-16` = slides 9–16 of material s011.
"""
import html
import json
import os
import re
from html.parser import HTMLParser

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PREFIX, SP = 'window.COURSE=', '__SEARCH('
course = json.loads(open(f'{ROOT}/data/course.js', encoding='utf-8').read().strip()[len(PREFIX):-1])
search = json.loads(open(f'{ROOT}/data/search.js', encoding='utf-8').read().strip()[len(SP):-2])
plan = json.load(open(f'{ROOT}/content/master/plan.json', encoding='utf-8'))
by_id = {d['id']: d for d in course['docs']}
titles = {}


def section_title(doc, sec):
    if doc not in titles:
        d = json.loads(open(f'{ROOT}/data/docs/{doc}.js', encoding='utf-8').read().strip()[6:-2])
        titles[doc] = [s['t'] for s in d.get('sections', [])]
    return titles[doc][sec] if sec < len(titles[doc]) else ''


def target(unit):
    """unit id -> (material, section or slide index, label)."""
    doc, rest = unit.split('#')
    if rest.startswith('s'):
        a, b = rest[1:].split('-')
        return doc, int(a) - 1, f'слайды {a}–{b}'
    sec = int(rest.split('.')[0])
    return doc, sec, section_title(doc, sec)


def plain(s):
    s = re.sub(r'<span class="srefs">.*?</span>', '', s)
    return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', s))).strip()


class Render(HTMLParser):
    """Re-emits the chapter, turning data-src into numbered links to the sources."""

    def __init__(self):
        super().__init__(convert_charrefs=False)
        self.sections, self.cur, self.depth, self.refs, self.sources, self.in_h2 = [], {'t': '', 'h': []}, 0, '', [], False
        self.block, self.has_cap = None, False

    def marks(self, ids):
        out = []
        for u in ids.split():
            key = target(u)
            if key not in self.sources:
                self.sources.append(key)
            n = self.sources.index(key) + 1
            a = f'<a class="sref" href="#/d/{key[0]}/{key[1]}" title="{html.escape(by_id[key[0]]["title"])}">{n}</a>'
            if a not in out:
                out.append(a)
        return '<span class="srefs">' + ''.join(out) + '</span>' if out else ''

    def emit(self, s):
        self.cur['h'].append(s)

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if self.depth == 0:
            self.block, self.refs, self.has_cap = tag, self.marks(a.get('data-src', '')), False
        if tag == 'h2':
            if self.cur['h'] or self.cur['t']:
                self.sections.append(self.cur)
            self.cur, self.in_h2 = {'t': '', 'h': []}, True
        elif tag == 'img':
            full = f' data-full="{a["data-full"]}"' if a.get('data-full') else ''
            self.emit(f'<img loading="lazy" src="{a["src"]}"{full} alt="">')
            return
        elif tag == 'br':
            self.emit('<br>')
            return
        elif tag == 'video':
            v = by_id[a['data-id']]
            self.emit(f'<figure class="vid"><video controls playsinline preload="metadata" poster="{v["poster"]}" src="{v["src"]}"></video>'
                      f'<figcaption>{html.escape(v["title"])}</figcaption></figure>')
        elif tag == 'table':
            self.emit('<div class="tbl"><table>' if self.depth == 0 else '<table>')
        elif tag == 'aside':
            self.emit(f'<aside class="{a.get("class", "key")}">')
        elif tag == 'td':
            self.emit('<td' + ''.join(f' {k}="{a[k]}"' for k in ('colspan', 'rowspan') if a.get(k)) + '>')
        else:
            self.emit(f'<{tag}>')
        self.depth += 1

    def handle_endtag(self, tag):
        if tag in ('img', 'br'):
            return
        self.depth -= 1
        top = self.depth == 0
        if tag == 'h2':
            self.in_h2 = False
            self.cur['h'] = []
        elif tag == 'video':
            pass
        elif tag == 'figcaption' and self.depth == 1 and self.block == 'figure':
            self.has_cap = True
            self.emit(self.refs + '</figcaption>')
        elif top and tag == 'figure':
            self.emit(('' if self.has_cap else f'<figcaption>{self.refs}</figcaption>') + '</figure>')
        elif top and tag == 'table':
            self.emit(f'</table></div><p class="tsrc">Источник таблицы: {self.refs}</p>')
        elif top and tag in ('ul', 'ol'):
            for i in range(len(self.cur['h']) - 1, -1, -1):
                if self.cur['h'][i] == '</li>':
                    self.cur['h'].insert(i, self.refs)
                    break
            self.emit(f'</{tag}>')
        elif top and tag in ('p', 'aside'):
            self.emit(self.refs + f'</{tag}>')
        else:
            self.emit(f'</{tag}>')

    def handle_data(self, data):
        if self.in_h2:
            self.cur['t'] += data
        elif self.depth:
            self.emit(html.escape(data, quote=False))

    def handle_entityref(self, name):
        (self.emit if not self.in_h2 else lambda s: None)(f'&{name};')
        if self.in_h2:
            self.cur['t'] += html.unescape(f'&{name};')

    def handle_charref(self, name):
        self.handle_entityref('#' + name)

    def finish(self):
        if self.cur['h'] or self.cur['t']:
            self.sections.append(self.cur)
        return [{'t': re.sub(r'\s+', ' ', s['t']).strip(), 'h': ''.join(s['h'])} for s in self.sections]


ids = {c['id'] for p in plan['parts'] for c in p['chapters']}
course['docs'] = [d for d in course['docs'] if d.get('cat') != 'master']
search = [r for r in search if not re.fullmatch(r'k\d+', r[0])]
for f in os.listdir(f'{ROOT}/data/docs'):
    if re.fullmatch(r'k\d+\.js', f) and f[:-3] not in ids:
        os.remove(f'{ROOT}/data/docs/{f}')

master, total = [], 0
for p in plan['parts']:
    chapters = []
    for c in p['chapters']:
        path = f'{ROOT}/content/master/{c["id"]}.html'
        if not os.path.exists(path):
            print('  нет текста главы', c['id'], c['title'])
            continue
        r = Render()
        text = open(path, encoding='utf-8').read()
        if len(re.findall(r'<h2>', text)) <= 1:  # the only heading repeats the chapter title: sub-headings become the contents
            text = re.sub(r'<h2>.*?</h2>', '', text, flags=re.S).replace('<h3>', '<h2>').replace('</h3>', '</h2>')
        r.feed(text)
        r.close()
        sections = r.finish()
        rows = ''.join(f'<li><a href="#/d/{d}/{i}">{html.escape(by_id[d]["title"])}{" — " + html.escape(t) if t else ""}</a></li>'
                       for d, i, t in r.sources)
        sections.append({'t': 'Источники главы', 'h': '<p>Глава собрана из этих материалов курса. Номер в тексте ведёт к соответствующему месту первоисточника.</p>'
                         f'<ol class="srclist">{rows}</ol>'})
        chars = sum(len(plain(s['h'])) for s in sections[:-1])
        total += chars
        course['docs'].append({'id': c['id'], 'm': p['n'], 'cat': 'master', 'type': 'text', 'master': 1, 'part': p['n'], 'title': c['title'],
                               'about': c.get('about', ''), 'chars': chars, 'mins': max(1, round(chars / 1100)),
                               'sections': sum(1 for s in sections if s['t']), 'ext': 'html', 'size': 0})
        for n, s in enumerate(sections[:-1]):
            x = plain(s['h'])
            if x:
                search.append([c['id'], n, s['t'][:90], x])
        with open(f'{ROOT}/data/docs/{c["id"]}.js', 'w', encoding='utf-8') as f:
            f.write('__DOC(' + json.dumps({'id': c['id'], 'sections': sections}, ensure_ascii=False, separators=(',', ':')) + ');\n')
        chapters.append(c['id'])
    master.append({'n': p['n'], 'title': p['title'], 'lead': p.get('lead', ''), 'chapters': chapters})
course['master'] = master
course['cats'] = [c for c in course['cats'] if c['id'] != 'master']

with open(f'{ROOT}/data/course.js', 'w', encoding='utf-8') as f:
    f.write(PREFIX + json.dumps(course, ensure_ascii=False, separators=(',', ':')) + ';\n')
with open(f'{ROOT}/data/search.js', 'w', encoding='utf-8') as f:
    f.write(SP + json.dumps(search, ensure_ascii=False, separators=(',', ':')) + ');\n')
print(sum(len(p['chapters']) for p in master), 'chapters;', total, 'chars')
