"""The github-in-one-file check, run by the engine on a violating tree and a clean one.

    python3 -m pytest .claudinite/local/packs/nor-finder/tests
"""
from test_async_wait_predicate import findings as found


def findings(tmp_path, files):
    return found(tmp_path, files, 'github-in-one-file')


def test_a_github_host_in_page_code_is_found_in_the_shell_a_study_and_a_page(tmp_path):
    assert findings(tmp_path, {
        'web/study/shell.js': 'const RAW = "https://raw.githubusercontent.com/x/y/HEAD/a.json";\n',
        'studies/x/web/view.js': 'fetch("https://api.github.com/repos/x/y");\n',
        'web/setup.html': '<script src="https://gist.githubusercontent.com/a.js"></script>\n',
    }) == ['studies/x/web/view.js:1', 'web/setup.html:1', 'web/study/shell.js:1']


def test_the_github_module_a_comment_vendor_and_tests_are_not(tmp_path):
    assert findings(tmp_path, {
        'web/storage/github.js': 'const RAW = "https://raw.githubusercontent.com/x/y/HEAD";\n',
        'web/study/shell.js': '// raw.githubusercontent.com is read by storage/github.js alone\nconst ok = 1;\n',
        'web/vendor/lib.js': 'fetch("https://api.github.com/x");\n',
        'web-tests/fakes/github_repo.mjs': 'const RAW = /^https:\\/\\/raw\\.githubusercontent\\.com/;\n',
    }) == []
