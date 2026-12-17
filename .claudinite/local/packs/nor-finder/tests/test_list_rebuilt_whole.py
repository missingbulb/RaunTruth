"""The list-rebuilt-whole check, run by the engine on a violating tree and a clean one.

    python3 -m pytest .claudinite/local/packs/nor-finder/tests
"""
from test_async_wait_predicate import findings as found


def findings(tmp_path, files):
    return found(tmp_path, files, 'list-rebuilt-whole')


def test_a_list_rebuilt_whole_is_found_in_the_shell_setup_and_a_study(tmp_path):
    assert findings(tmp_path, {
        'web/study/image/image_dialog.js': '      $("#remote-chips").replaceChildren(...all.map((t) => chip(t)));\n',
        'web/study-management/setup.js': ('  box.replaceChildren( ...rows.flatMap((r) => [r.head, r.body]));\n'
                                          '  list.innerHTML = items.map((x) => `<li>${esc(x)}</li>`).join("");\n'),
        'studies/x/web/summary-box/view.js': "  ul.innerHTML = names.map((n) => '<li>' + n + '</li>').join('');\n",
    }) == ['studies/x/web/summary-box/view.js:1', 'web/study-management/setup.js:1', 'web/study-management/setup.js:2',
           'web/study/image/image_dialog.js:1']


def test_a_comment_vendor_tests_one_child_swapped_and_a_fixed_set_are_not(tmp_path):
    assert findings(tmp_path, {
        'web/study/shell.js': ('  box.replaceChildren(...(c ? [card] : []));\n'
                               '  box.replaceChildren(head, body);\n'
                               '  if (list.innerHTML == rows.map(String).join("")) return;\n'
                               '  // list.replaceChildren(...items.map(row)) dropped the focus\n'),
        'web/vendor/lib.js': 'e.replaceChildren(...xs.map(f));\n',
        'web-tests/a_driver.mjs': 'e.replaceChildren(...xs.map(f));\n',
    }) == []
