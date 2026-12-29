"""The typed-glyph-control check, run by the engine on a violating tree and a clean one.

    python3 -m pytest .claudinite/local/packs/nor-finder/tests
"""
from test_async_wait_predicate import findings as found


def findings(tmp_path, files):
    return found(tmp_path, files, 'typed-glyph-control')


def test_a_control_whose_whole_face_is_a_typed_symbol_is_found_in_the_page_a_script_and_a_study(tmp_path):
    assert findings(tmp_path, {
        'web/index.html': ('<button id="prev" class="link" type="button" aria-label="Previous">‹</button>\n'
                           '<p>1</p><button id="zoom-in" aria-label="Zoom in"> + </button>\n'),
        'web/shell/list.js': '  setHTML(t, html`<button type="button" class="off" aria-label="Close">×</button>`);\n',
        'studies/x/web/tasks.html': '<button aria-label="Next">›</button>\n',
    }) == ['studies/x/web/tasks.html:1', 'web/index.html:1', 'web/index.html:2', 'web/shell/list.js:1']


def test_a_drawn_symbol_a_drawn_close_words_and_text_are_not(tmp_path):
    assert findings(tmp_path, {
        'web/index.html': ('<button data-glyph="left" aria-label="Previous">‹</button>\n'
                           '<button id="x" class="x" type="button" aria-label="Close">×</button>\n'
                           '<button>Next ›</button><p>2 × 3</p><span class="help">?</span>\n'),
        'web-tests/page.html': '<button>+</button>\n',
        'web/vendor/lib.html': '<button>+</button>\n',
    }) == []
