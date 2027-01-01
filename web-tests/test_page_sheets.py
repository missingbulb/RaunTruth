"""The page's stylesheets under one declared cascade: both pages link the layer order first, it names exactly the
layers the stylesheets use, every stylesheet under web/ is linked by a page or given to a study's panel, and none imports another; and the light
theme a person picks is the light theme the system asks for. Read as text, no browser.

How it works: it globs every stylesheet under web/ and the studies' web/ and reads their text and the pages' links as
text.
"""
import glob
import os
import re
from html.parser import HTMLParser

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
WEB = os.path.join(ROOT, 'web')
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
    return sorted(f for f in glob.glob(os.path.join(WEB, '**', '*.css'), recursive=True) if '/vendor/' not in f and '/web/www/' not in f)


def panel_sheets():
    """The stylesheets the page gives a study's panel, in a frame of its own (req/shell/study/sandbox/panels)."""
    at = os.path.join(WEB, 'sandbox')
    listed = re.search(r'const SHEETS = \[([^\]]*)\]', open(os.path.join(at, 'realm.js'), encoding='utf8').read())
    return [os.path.relpath(os.path.join(at, f), WEB) for f in re.findall(r'"([^"]+)"', listed.group(1))]


def uncommented(f):
    return re.sub(r'/\*.*?\*/', '', open(f, encoding='utf8').read(), flags=re.S)


def test_both_pages_and_the_panels_take_the_layer_order_first():
    for page in PAGES:
        assert links(page)[:1] == [ORDER], f'{page} links {links(page)[:1]} first'
    assert panel_sheets()[:1] == [ORDER], f'a panel is given {panel_sheets()[:1]} first'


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


def test_every_stylesheet_is_linked_by_a_page_or_given_to_a_panel():
    linked = {h for page in PAGES for h in links(page)} | set(panel_sheets())
    unlinked = [os.path.relpath(f, WEB) for f in sheets() if os.path.relpath(f, WEB) not in linked]
    assert not unlinked, unlinked


def test_no_stylesheet_imports_another():
    found = [os.path.relpath(f, WEB) for f in sheets() if re.search(r'@import\b', uncommented(f))]
    assert not found, found


PICKED, ASKED = ':root[data-theme=light]', ':root:not([data-theme])'
SYSTEM_LIGHT = '@media (prefers-color-scheme: light)'


def rules(text):
    """(the at-rules around it, selector, declarations) for each style rule of a sheet's uncommented text."""
    out, heads, start = [], [], 0
    for i, c in enumerate(text):
        if c == '{':
            heads.append(' '.join(text[start:i].split()))
            start = i + 1
        elif c == '}':
            body = text[start:i]
            if heads and not heads[-1].startswith('@') and '{' not in body:
                out.append((tuple(h for h in heads[:-1] if h.startswith('@media')), heads[-1], body))
            heads.pop()
            start = i + 1
        elif c == ';' and (not heads or heads[-1].startswith('@')):
            start = i + 1
    return out


def declarations(body):
    pairs = (d.split(':', 1) for d in body.split(';') if d.strip())
    return {k.strip(): ' '.join(v.split()) for k, v in pairs}


def light_themes(files):
    """What the picked light theme declares and what the system's light theme declares, each by the selector the
    system's would carry: two copies of one theme, which nothing but this keeps the same."""
    picked, asked = {}, {}
    for f in files:
        for media, selector, body in rules(uncommented(f)):
            for one in (s.strip() for s in selector.split(',')):
                if not media and PICKED in one:
                    picked.setdefault(one.replace(PICKED, ASKED), {}).update(declarations(body))
                elif media == (SYSTEM_LIGHT,) and ASKED in one:
                    asked.setdefault(one, {}).update(declarations(body))
    return picked, asked


def study_sheets():
    return sorted(glob.glob(os.path.join(ROOT, 'studies', '*', 'web', '**', '*.css'), recursive=True))


def test_the_light_theme_picked_and_the_one_the_system_asks_for_declare_the_same():
    picked, asked = light_themes(sheets() + study_sheets())
    assert picked, 'no picked light theme found'
    assert picked == asked
