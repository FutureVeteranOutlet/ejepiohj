"""Check one master-text chapter against the source units it was written from.

Usage: python3 tools/12_master_check.py k07   (reads WORK/master/{brief,out,src})
Reports markup errors (exit code 1) and likely omissions: source numbers and source blocks
that do not show up in the chapter, plus chapter numbers that no source contains.
"""
import glob
import html
import json
import os
import re
import sys
from html.parser import HTMLParser

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WORK = os.environ.get('WORK', '/tmp/work') + '/master'
ALLOWED = {'h2', 'h3', 'p', 'ul', 'ol', 'li', 'table', 'tr', 'td', 'b', 'i', 'sub', 'sup', 'br', 'figure', 'img', 'figcaption', 'aside', 'video'}
NEED_SRC = {'p', 'ul', 'ol', 'table', 'figure', 'aside'}
ATTRS = {'td': {'colspan', 'rowspan'}, 'img': {'src', 'data-full'}, 'aside': {'class', 'data-src'}, 'video': {'data-id'}}
VOID = {'br', 'img'}


def units_of(doc):
    text = open(f'{WORK}/src/{doc}.html', encoding='utf-8').read()
    parts = re.split(r'<!-- ===== UNIT (\S+) \|.*?===== -->', text)
    return dict(zip(parts[1::2], parts[2::2]))


def plain(s):
    s = re.sub(r'<!--.*?-->', ' ', s, flags=re.S)
    return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', s))).strip()


def norm(s):
    return s.lower().replace('ё', 'е').replace('–', '-').replace('—', '-').replace('−', '-')


NUM = re.compile(r'(?<![\w,.])(\d+(?:[.,]\d+)?)(?:\s{0,2}([а-яa-z%°]{1,}))?')


def facts(text, skip_markers=True):
    """number + the start of the word after it, e.g. ('120', 'в'), ('0.5', 'мг')."""
    out = {}
    t = norm(text)
    for m in NUM.finditer(t):
        after = t[m.end(1):m.end(1) + 1]
        if skip_markers and after in '.)' and (m.start() == 0 or t[m.start() - 2:m.start()] in ('. ', '; ', ': ') or t[m.start() - 1] in '>'):
            continue
        key = (m.group(1).replace(',', '.'), (m.group(2) or '')[:3])
        out.setdefault(key, t[max(0, m.start() - 45):m.end() + 35])
    return out


def stems(text):
    return {w[:6] for w in re.findall(r'[а-яa-z]{5,}', norm(text))}


class Check(HTMLParser):
    def __init__(self, known):
        super().__init__(convert_charrefs=True)
        self.known, self.stack, self.errors, self.cited, self.imgs, self.videos = known, [], [], set(), set(), []

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        line = self.getpos()[0]
        if tag not in ALLOWED:
            self.errors.append(f'строка {line}: недопустимый тег <{tag}>')
        extra = set(a) - ATTRS.get(tag, set()) - ({'data-src'} if tag in NEED_SRC else set())
        if extra:
            self.errors.append(f'строка {line}: лишние атрибуты у <{tag}>: {sorted(extra)}')
        if not self.stack and tag in NEED_SRC:
            ids = (a.get('data-src') or '').split()
            if not ids:
                self.errors.append(f'строка {line}: у <{tag}> нет data-src')
            for i in ids:
                if i not in self.known:
                    self.errors.append(f'строка {line}: неизвестный или чужой фрагмент {i}')
                self.cited.add(i)
        if not self.stack and tag not in NEED_SRC | {'h2', 'h3', 'video'}:
            self.errors.append(f'строка {line}: <{tag}> вне блока')
        if tag == 'aside' and a.get('class') not in ('key', 'conflict'):
            self.errors.append(f'строка {line}: aside должен иметь class="key" или "conflict"')
        if tag == 'img':
            self.imgs.add(a.get('src', ''))
            for k in ('src', 'data-full'):
                if a.get(k) and not os.path.exists(f'{ROOT}/{a[k]}'):
                    self.errors.append(f'строка {line}: нет файла {a[k]}')
        if tag == 'video':
            self.videos.append(a.get('data-id'))
        if tag not in VOID:
            self.stack.append(tag)

    def handle_endtag(self, tag):
        if tag in VOID:
            return
        if not self.stack or self.stack[-1] != tag:
            self.errors.append(f'строка {self.getpos()[0]}: закрывается </{tag}>, а открыт <{self.stack[-1] if self.stack else "ничего"}>')
            if tag in self.stack:
                while self.stack and self.stack.pop() != tag:
                    pass
        else:
            self.stack.pop()

    def handle_data(self, data):
        if not self.stack and data.strip():
            self.errors.append(f'строка {self.getpos()[0]}: текст вне блока: {data.strip()[:50]}')


def chapter_html(cid):
    files = sorted(glob.glob(f'{WORK}/out/{cid}.*.html'), key=lambda p: int(p.split('.')[-2]))
    return '\n'.join(open(f, encoding='utf-8').read() for f in files), len(files)


def check(cid, verbose=True):
    brief = json.load(open(f'{WORK}/brief/{cid}.json', encoding='utf-8'))
    cache, units = {}, {}
    for u in brief['units']:
        doc = u.split('#')[0]
        cache.setdefault(doc, units_of(doc))
        units[u] = cache[doc][u]
    text, nfiles = chapter_html(cid)
    say = print if verbose else (lambda *a, **k: None)
    if not nfiles:
        say('Нет файлов главы')
        return {'errors': 1}
    p = Check(set(units))
    p.feed(text)
    p.close()
    errors = p.errors + [f'не закрыт <{t}>' for t in p.stack]
    body = plain(text)
    say(f'Глава {cid}: частей {nfiles}, символов текста {len(body)}; источников: {len(units)} фрагментов, {sum(len(plain(v)) for v in units.values())} символов')
    for v in brief.get('videos', []):
        if v not in p.videos:
            errors.append(f'не вставлено видео {v}')
    for u, src in units.items():
        for img in re.findall(r'<img src="(media/book/[^"]+)"', src):
            if img not in p.imgs:
                errors.append(f'пропущен рисунок учебника {img} (фрагмент {u})')
    say(f'\n== Ошибки разметки: {len(errors)}')
    for e in errors[:60]:
        say('  ' + e)
    uncited = [u for u in units if u not in p.cited]
    say(f'\n== Фрагменты без единой ссылки: {len(uncited)}')
    say('  ' + ' '.join(uncited))

    have, have_stems = facts(body, False), stems(body)
    have_nums = {k[0] for k in have}
    missing = []
    for u, src in units.items():
        for (n, w), ctx in facts(plain(src)).items():
            if (n, w) not in have and not (w == '' and n in have_nums):
                missing.append((u, n, w, ctx))
    say(f'\n== Числа из источников, которых нет в главе: {len(missing)} (показаны первые 120)')
    for u, n, w, ctx in missing[:120]:
        say(f'  {u}: «{n} {w}» …{ctx}…')

    lost = []
    for u, src in units.items():
        for m in re.finditer(r'<(p|li|tr)\b[^>]*>(.*?)</\1>', src, re.S):
            st = stems(plain(m.group(2)))
            if len(st) >= 6 and len(st & have_stems) / len(st) < 0.6:
                lost.append((u, plain(m.group(2))[:120]))
    say(f'\n== Блоки источников, которые, похоже, не вошли: {len(lost)} (показаны первые 100)')
    for u, t in lost[:100]:
        say(f'  {u}: {t}')

    src_facts = set()
    for src in units.values():
        src_facts |= set(facts(plain(src), False))
    src_nums = {k[0] for k in src_facts}
    extra = [(k, c) for k, c in have.items() if k[0] not in src_nums]
    say(f'\n== Числа в главе, которых нет в источниках: {len(extra)} (показаны первые 40)')
    for (n, w), ctx in extra[:40]:
        say(f'  «{n} {w}» …{ctx}…')
    return {'errors': len(errors), 'uncited': len(uncited), 'missing': len(missing), 'lost': len(lost), 'extra': len(extra),
            'chars': len(body), 'src': sum(len(plain(v)) for v in units.values())}


if __name__ == '__main__':
    r = check(sys.argv[1])
    sys.exit(1 if r['errors'] else 0)
