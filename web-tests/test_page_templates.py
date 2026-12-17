"""The settings page's sections draw their fixed frame from markup: setup.html holds a <template data-panel-template="NAME">
for each panel that builds one, with something in it. Read as text, no browser."""
import os
from html.parser import HTMLParser

WEB = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'web')
FRAMED = ('study', 'article', 'view_defaults', 'tagging', 'algorithm', 'sources')


class Templates(HTMLParser):
    """{name: the tags inside it} of every <template data-panel-template="name">."""

    def __init__(self, text):
        super().__init__()
        self.found, self.inside = {}, None
        self.feed(text)

    def handle_starttag(self, tag, attrs):
        name = dict(attrs).get('data-panel-template')
        if tag == 'template' and name:
            self.inside = name
            self.found[name] = []
        elif self.inside:
            self.found[self.inside].append(tag)

    def handle_endtag(self, tag):
        if tag == 'template':
            self.inside = None


def test_each_study_settings_panel_has_its_frame_as_a_template():
    with open(os.path.join(WEB, 'setup.html'), encoding='utf-8') as f:
        found = Templates(f.read()).found
    assert sorted(found) == sorted(FRAMED)
    assert [name for name in FRAMED if not found[name]] == []
