"""req/shell/study/request-form: the Add my Study dialog is one dialog, written out on the study page and on Study Setup alike, as
each page carries its own markup and the walk's code (web/shared/study_request.js) serves both."""
import os
import re

WEB = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'web')


def dialog(page):
    with open(os.path.join(WEB, page), encoding='utf-8') as f:
        found = re.findall(r'<dialog id="request-dlg".*?</dialog>', f.read(), re.S)
    assert len(found) == 1, f'{page} holds {len(found)} Add my Study dialogs'
    return found[0]


def test_both_pages_carry_the_same_dialog():
    assert dialog('index.html') == dialog('setup.html')
