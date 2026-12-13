"""The element-helper-in-one-file check, run by the engine on a violating tree and a clean one.

    python3 -m pytest .claudinite/local/packs/nor-finder/tests
"""
from test_async_wait_predicate import findings as found


def findings(tmp_path, files):
    return found(tmp_path, files, 'element-helper-in-one-file')


def test_each_shape_of_a_copied_helper_is_found_in_the_shell_setup_and_a_study(tmp_path):
    assert findings(tmp_path, {
        'web/study/actions.js': ('  const html = (tag, { help, ...props } = {}) => { const e = Object.assign(document.createElement(tag), props); return e; };\n'
                                 'const esc = t => String(t);\n'),
        'web/study-management/sharing.js': ('  let n = 0, h = (tag, attrs = {}, ...kids) => document.createElement(tag);\n'
                                            'function el_(tag) { return document.createElement(tag); }\n'),
        'studies/x/web/ground-truth-tasks/tasks.js': "const el = (tag, cls, text) => { const e = document.createElement(tag); return e; };\n",
        'web/index.html': '<script>var esc = (t) => t;</script>\n',
        'web/formats/rows.js': '  const html = (tag, props) => document.createElement(tag); // made here: formats/ may not reach base/\n',
    }) == ['studies/x/web/ground-truth-tasks/tasks.js:1', 'web/formats/rows.js:1', 'web/index.html:1', 'web/study-management/sharing.js:1',
           'web/study-management/sharing.js:2', 'web/study/actions.js:1', 'web/study/actions.js:2']


def test_the_two_homes_a_lent_name_arithmetic_a_comment_vendor_and_tests_are_not(tmp_path):
    assert findings(tmp_path, {
        'web/base/dom.js': 'export const el = (tag, props = {}, ...kids) => document.createElement(tag);\n',
        'web/base/text.js': 'export const esc = (t) => String(t);\n',
        'studies/x/web/summary-box/view.js': ('const { el, esc } = shell;\n'
                                              'const h = (d[k] / top) * H, x = L + 8;\n'
                                              '// const esc = (t) => t would drift\n'),
        'web/study/image/load_box.js': 'const h = (Date.now() - at) / 3600000, d = h / 24;\n',
        'web/vendor/lib.js': 'const h = (t) => t;\n',
        'web-tests/a_driver.mjs': 'const h = (e) => e;\n',
    }) == []
