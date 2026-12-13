"""The watch-keys-in-one-call check, run by the engine on a violating tree and a clean one.

    python3 -m pytest .claudinite/local/packs/nor-finder/tests
"""
from test_async_wait_predicate import findings as found


def findings(tmp_path, files):
    return found(tmp_path, files, 'watch-keys-in-one-call')


def test_a_watch_per_key_in_a_loop_or_on_one_line_is_found_in_the_shell_and_a_study(tmp_path):
    assert findings(tmp_path, {
        'web/study/shell.js': 'for (const key of ["imageView", "flat"]) page.watch(key, () => { drawViews(); });\n',
        'web/study/image/load_box.js': '  page.watch("image", imageBox); page.watch("opening", imageBox);\n',
        'studies/x/web/summary-box/view.js': ('  for (const k of keys) { page.watch(k, draw); }\n'
                                              '  for (const k of ks) shell.page.watch(k, f);\n'
                                              '  for (const k of Object.keys(x)) page.watch(k, f);\n'
                                              '  ks.forEach((k) => shell.page.watch(k, f));\n'
                                              '  ["a", "b"].forEach(k => page.watch(k, f));\n'),
    }) == ['studies/x/web/summary-box/view.js:1', 'studies/x/web/summary-box/view.js:2', 'studies/x/web/summary-box/view.js:3',
           'studies/x/web/summary-box/view.js:4', 'studies/x/web/summary-box/view.js:5', 'web/study/image/load_box.js:1',
           'web/study/shell.js:1']


def test_one_call_over_several_keys_watches_on_their_own_lines_a_comment_vendor_and_tests_are_not(tmp_path):
    assert findings(tmp_path, {
        'web/study/shell.js': ('page.watch(["imageView", "flat"], () => { drawViews(); keys.refresh(); });\n'
                               'page.watch("image", drawRun);\n'
                               'page.watch("analysis", showBoxes);\n'
                               'for (const k of ks) list.push(k);\n'
                               'items.forEach((it) => draw(it));\n'
                               '// for (const k of ks) page.watch(k, draw) drew once per key\n'),
        'web/vendor/lib.js': 'for (const k of ks) page.watch(k, f);\n',
        'web-tests/a_driver.mjs': 'for (const k of ks) page.watch(k, f);\n',
    }) == []
