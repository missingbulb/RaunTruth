"""The list-rebuilt-whole check, run by the engine on a violating tree and a clean one.

    python3 -m pytest .claudinite/local/packs/nor-finder/tests
"""
from test_async_wait_predicate import findings as found


def findings(tmp_path, files):
    return found(tmp_path, files, 'list-rebuilt-whole')


def test_a_part_redrawn_whole_with_no_reason_is_found_however_it_is_written(tmp_path):
    assert findings(tmp_path, {
        'web/shell/image_dialog.js': '      $("#remote-chips").replaceChildren(...all.map((t) => chip(t)));\n',
        'web/study-management/setup.js': ('  const rows = all.map(row);\n'
                                          '  box.replaceChildren(...rows);\n'
                                          '  box.replaceChildren(\n'
                                          '    head, body);\n'
                                          '  setHTML(list, html`${items.map((x) => html`<li>${x}</li>`)}`);\n'),
        'studies/x/web/summary-box/view.js': "  shell.setHTML(this.ul, shell.html`${names.map((n) => shell.html`<li>${n}</li>`)}`);\n",
    }) == ['studies/x/web/summary-box/view.js:1', 'web/shell/image_dialog.js:1', 'web/study-management/setup.js:2',
           'web/study-management/setup.js:3', 'web/study-management/setup.js:5']


def test_a_reason_above_the_call_or_on_its_line_clears_it_and_an_empty_one_or_another_comment_does_not(tmp_path):
    assert findings(tmp_path, {
        'web/study/a.js': ('  // redrawn whole: every row differs when the study changes\n'
                           '  box.replaceChildren(...rows);\n'
                           '  pic.replaceChildren(i); // redrawn whole: one picture for another\n'
                           '  // redrawn whole:\n'
                           '  box.replaceChildren(...rows);\n'
                           '  // the rows of the list\n'
                           '  box.replaceChildren(...rows);\n'),
    }) == ['web/study/a.js:5', 'web/study/a.js:7']


def test_a_clearing_a_comment_vendored_code_and_a_test_are_not(tmp_path):
    assert findings(tmp_path, {
        'web/study/shell.js': ('  box.replaceChildren();\n'
                               '  setHTML(box, html`<b>${n}</b>`);\n'
                               '  // list.replaceChildren(...items.map(row)) dropped the focus\n'),
        'web/vendor/lib.js': 'e.replaceChildren(...xs.map(f));\n',
        'web-tests/a_driver.mjs': 'e.replaceChildren(...xs.map(f));\n',
    }) == []
