"""The parts the study's page and Study Setup both carry are one markup kept twice, in the two pages'
HTML, and the copies stay the same: every element both pages hold at the top of their bodies under one id, but for
those each page fills its own way; the scripts both load before their own; and the head, but for what names the page
and the stylesheets it links. Read as text, no browser."""
import os
import re
from html.parser import HTMLParser

WEB = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'web')
PAGES = ('index.html', 'setup.html')
# the status bar: each page's items are its own
OWN = {'statusbar'}
# what names the page, and the stylesheets each links
NAMING = re.compile(r'<title>|<meta (name="description"|property="og:)|<link rel="stylesheet"')
VOID = {'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr'}


class Parts(HTMLParser):
    """The source text of each element at the top of the body, by its id, and of its scripts, in order."""

    def __init__(self, text):
        super().__init__(convert_charrefs=False)
        self.text, self.open, self.parts, self.scripts = text, [], {}, []
        self.offsets = [0]
        for line in text.splitlines(keepends=True):
            self.offsets.append(self.offsets[-1] + len(line))
        self.feed(text)

    def at(self):
        line, col = self.getpos()
        return self.offsets[line - 1] + col

    def handle_starttag(self, tag, attrs):
        top = bool(self.open) and self.open[-1][0] == 'body'
        if tag not in VOID:
            self.open.append((tag, dict(attrs).get('id'), self.at(), top))

    def handle_endtag(self, tag):
        while self.open:
            name, id_, start, top = self.open.pop()
            if top and name == tag:
                source = self.text[start:self.at() + len(f'</{tag}>')]
                if tag == 'script':
                    self.scripts.append(source)
                elif id_:
                    self.parts[id_] = source
            if name == tag:
                break


def read(page, text=None):
    with open(os.path.join(WEB, page), encoding='utf-8') as f:
        text = f.read() if text is None else text
    head = text[text.index('<head>'):text.index('</head>')]
    return Parts(text), [l for l in head.splitlines() if not NAMING.search(l)]


def differences(texts=(None, None)):
    """What the two pages' shared markup says differently: [(part, what)]."""
    (a, head_a), (b, head_b) = (read(p, t) for p, t in zip(PAGES, texts))
    out = [(id_, 'differs') for id_ in sorted(set(a.parts) & set(b.parts) - OWN) if a.parts[id_] != b.parts[id_]]
    # each page's own module comes last; the scripts before it are the shared ones
    if a.scripts[:-1] != b.scripts[:-1]:
        out.append(('scripts', 'differ'))
    if head_a != head_b:
        out.append(('head', 'differs'))
    return out


def shared():
    a, b = (read(p)[0] for p in PAGES)
    return set(a.parts) & set(b.parts) - OWN


def test_the_markup_both_pages_carry_is_the_same():
    # the dialogs both pages open (Request Access, Report a Problem, Version History, the welcome, the guide), the help's
    # tip, the icons, the notice and the stage's popover are what the comparison covers
    assert len(shared()) >= 9, sorted(shared())
    assert differences() == []


def test_a_copy_drifting_is_seen():
    with open(os.path.join(WEB, PAGES[1]), encoding='utf-8') as f:
        setup = f.read()
    drifted = setup.replace('<dialog id="report-dlg"', '<dialog id="report-dlg" data-drift', 1)
    assert drifted != setup
    assert differences((None, drifted)) == [('report-dlg', 'differs')]
