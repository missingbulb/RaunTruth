"""The page's stylesheets under one declared cascade: both pages link the layer order first, it names exactly the
layers the stylesheets use, every stylesheet under web/ is linked by a page, and none imports another. Read as text,
no browser."""
import glob
import os
import re
from html.parser import HTMLParser

WEB = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'web')
PAGES = ('index.html', 'setup.html')
ORDER = 'base/tokens.css'


class Links(HTMLParser):
    """The stylesheets a page links, in order."""

    def __init__(self):
        super().__init__()
        self.sheets = []

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == 'link' and a.get('rel') == 'stylesheet':
            self.sheets.append(a['href'])


def links(page):
    p = Links()
    p.feed(open(os.path.join(WEB, page), encoding='utf8').read())
    return p.sheets


def sheets():
    return sorted(f for f in glob.glob(os.path.join(WEB, '**', '*.css'), recursive=True) if '/vendor/' not in f)


def uncommented(f):
    return re.sub(r'/\*.*?\*/', '', open(f, encoding='utf8').read(), flags=re.S)


def test_both_pages_link_the_layer_order_first():
    for page in PAGES:
        assert links(page)[:1] == [ORDER], f'{page} links {links(page)[:1]} first'


def test_the_layer_order_opens_its_sheet_and_names_exactly_the_layers_used():
    text = uncommented(os.path.join(WEB, ORDER)).lstrip()
    m = re.match(r'@layer\s+([\w\s,-]+);', text)
    assert m, 'the layer order is not the first statement of its sheet'
    declared = [n.strip() for n in m.group(1).split(',')]
    used = {n for f in sheets() for n in re.findall(r'@layer\s+([\w-]+)\s*\{', uncommented(f))}
    # the studies' stylesheets are the studies layer's, loaded by the shell as each study mounts
    assert sorted(declared) == sorted(used | {'studies'}), (declared, sorted(used))
    assert len(set(declared)) == len(declared)


def test_every_rule_of_a_sheet_is_in_a_layer():
    """An unlayered rule beats every layer whatever its specificity, so a sheet holds @layer blocks alone, and the
    layer order the one statement besides."""
    loose = []
    for f in sheets():
        text, depth, start = uncommented(f), 0, 0
        for i, c in enumerate(text):
            if c == '{':
                if depth == 0:
                    head = text[start:i].strip()
                    if not re.fullmatch(r'@layer\s+[\w-]+', head):
                        loose.append(f'{os.path.relpath(f, WEB)}: {head[:60]}')
                depth += 1
            elif c == '}':
                depth -= 1
                if depth == 0:
                    start = i + 1
            elif c == ';' and depth == 0:
                head = text[start:i].strip()
                if not (os.path.relpath(f, WEB) == ORDER and head.startswith('@layer')):
                    loose.append(f'{os.path.relpath(f, WEB)}: {head[:60]}')
                start = i + 1
        if text[start:].strip():
            loose.append(f'{os.path.relpath(f, WEB)}: {text[start:].strip()[:60]}')
    assert not loose, loose


def test_every_stylesheet_is_linked_by_a_page():
    linked = {h for page in PAGES for h in links(page)}
    unlinked = [os.path.relpath(f, WEB) for f in sheets() if os.path.relpath(f, WEB) not in linked]
    assert not unlinked, unlinked


def test_no_stylesheet_imports_another():
    found = [os.path.relpath(f, WEB) for f in sheets() if re.search(r'@import\b', uncommented(f))]
    assert not found, found
