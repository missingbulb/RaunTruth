"""The page-chance-through-random check, run by the engine on a violating tree and a clean one.

    python3 -m pytest .claudinite/local/packs/nor-finder/tests
"""
from test_async_wait_predicate import findings as found


def findings(tmp_path, files):
    return found(tmp_path, files, 'page-chance-through-random')


def test_each_draw_of_chance_is_found_in_the_shell_a_study_and_a_page(tmp_path):
    assert findings(tmp_path, {
        'web/shell/a.js': ('const n = Math.random();\n'
                           'const id = crypto.randomUUID();\n'),
        'studies/x/web/model-view-layer/b.js': 'crypto.getRandomValues(bytes);\n',
        'web/index.html': '<script>const r = Math.random();</script>\n',
    }) == ['studies/x/web/model-view-layer/b.js:1', 'web/index.html:1', 'web/shell/a.js:1', 'web/shell/a.js:2']


def test_the_one_source_a_call_through_it_a_comment_vendor_and_tests_are_not(tmp_path):
    assert findings(tmp_path, {
        'web/base/random.js': 'export const random = () => Math.random();\n',
        'web/shell/a.js': ('import { random } from "../base/random.js";\n'
                           'const n = random();\n'
                           '// Math.random would draw chance no test fixes\n'),
        'web/vendor/lib.js': 'Math.random();\n',
        'web-tests/a_driver.mjs': 'Math.random();\n',
    }) == []
