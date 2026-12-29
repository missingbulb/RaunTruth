"""req/shell/report/control-names: every control in the pages' markup and the studies' has a name for the log that its
words do not give: an id, a name, which of its row it is, or a mark of its own or of the list it is in.

A control a script builds is not in the markup: the page warns of one with no name as it is used, which fails any page
test that meets it.

How it works: it parses each HTML file under web/ and the studies' web/, the site's own pages aside, keeping the open
elements above each control.
"""
import glob
import os
from html.parser import HTMLParser

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
CONTROLS = ('button', 'summary', 'input', 'select')
VOID = ('area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr')
OWN = ('data-log', 'id', 'name', 'data-tab', 'data-chip', 'data-section')


class Controls(HTMLParser):
    def __init__(self):
        super().__init__()
        self.open, self.met, self.unnamed = [], 0, []

    def handle_startendtag(self, tag, attrs):
        pass

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag in CONTROLS:
            self.met += 1
            named = any(a.get(k) for k in OWN) or (tag == 'button' and a.get('value')) or any(marked for _, marked in self.open)
            if not named:
                self.unnamed.append(self.get_starttag_text())
        if tag not in VOID:
            self.open.append((tag, 'data-log' in a))

    def handle_endtag(self, tag):
        for i in range(len(self.open) - 1, -1, -1):
            if self.open[i][0] == tag:
                del self.open[i:]
                return


def pages():
    out = glob.glob(os.path.join(ROOT, 'web', '*.html'))
    for d in ('studies/*/web', 'web-tests/studies/*/web'):
        out += glob.glob(os.path.join(ROOT, d, '**', '*.html'), recursive=True)
    return sorted(out)


def test_every_control_in_the_markup_has_a_name():
    met, unnamed = 0, {}
    for path in pages():
        c = Controls()
        with open(path, encoding='utf-8') as f:
            c.feed(f.read())
        met += c.met
        if c.unnamed:
            unnamed[os.path.relpath(path, ROOT)] = c.unnamed
    assert met >= 200, f'only {met} controls met: the sweep lost its way'
    assert not unnamed, f'controls the log has no name for; give each an id or a data-log: {unnamed}'
