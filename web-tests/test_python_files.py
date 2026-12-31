"""req/shell/python/on-run: the page fetches, of a study's Python, the modules its folders hold on the release, as its
offline list names them (web/study/python_files.js), run under Node.

How it works: a Node script (an inline script run through run_driver(None, node_args=...)) runs the page's own
functions against a drawn offline list.
"""
import json
import os

import pytest

pytestmark = pytest.mark.full

HERE = os.path.dirname(os.path.abspath(__file__))
from drivers import run_driver
MODULE = os.path.join(HERE, '..', 'web', 'study', 'python_files.js')


def run(call):
    code = f'import * as m from {json.dumps("file://" + os.path.abspath(MODULE))};console.log(JSON.stringify(await ({call})(m)))'
    r = run_driver(None, node_args=['--input-type=module', '-e', code], check=False)
    assert r.returncode == 0, r.stderr
    return json.loads(r.stdout)


def modules(listing, bases, app):
    return run(f'(m) => m.studyModules({json.dumps(listing)}, {json.dumps(bases)}, {json.dumps(app)})')


APP = 'https://acme.example/app/'
BASES = ['https://acme.example/studies/acme/py/', 'https://acme.example/studies/acme/analysis/']


def test_each_module_directly_in_a_folder_is_found_there():
    listing = {'files': [{'path': '../studies/acme/py/entry.py'}, {'path': '../studies/acme/analysis/lab.py'},
                         {'path': '../studies/acme/analysis/deep/hidden.py'}, {'path': '../studies/acme/py/notes.md'},
                         {'path': '../studies/other/py/theirs.py'}, {'path': 'shell.js'}]}
    assert modules(listing, BASES, APP) == {'entry': BASES[0] + 'entry.py', 'lab': BASES[1] + 'lab.py'}


def test_a_name_two_folders_hold_is_the_first_folders():
    listing = {'files': [{'path': '../studies/acme/analysis/x.py'}, {'path': '../studies/acme/py/x.py'}]}
    assert modules(listing, BASES, APP) == {'x': BASES[0] + 'x.py'}


def test_a_study_is_handed_the_modules_its_folders_hold_by_name_and_nothing_else():
    """req/shell/study/sandbox/algorithm: a module not among them is missing, never fetched."""
    listing = {'files': [{'path': '../studies/acme/py/two.py', 'sha256': 'b'}, {'path': '../studies/acme/analysis/one.py', 'sha256': 'a'},
                         {'path': '../studies/other/py/theirs.py', 'sha256': 'c'}, {'path': 'shell.js', 'sha256': 'd'}]}
    got = run(f'(m) => m.studyPythonFiles({json.dumps(listing)}, {json.dumps(BASES)}, {json.dumps(APP)}, async (url) => "text of " + url)')
    assert got == {'modules': [['one', f'text of {BASES[1]}one.py'], ['two', f'text of {BASES[0]}two.py']], 'code': code_hash(listing)}


def code_hash(listing, bases=BASES, app=APP):
    return run(f'(m) => m.codeHash({json.dumps(listing)}, {json.dumps(bases)}, {json.dumps(app)})')


def test_the_code_hash_moves_with_a_study_python_file_and_with_nothing_else():
    """req/shell/extractions/file: the hash a run records is over the study's own Python files in the release's list."""
    def listing(entry='aa', lab='bb', other='cc', note='dd'):
        return {'files': [{'path': '../studies/acme/py/entry.py', 'sha256': entry}, {'path': '../studies/acme/analysis/lab.py', 'sha256': lab},
                          {'path': '../studies/other/py/theirs.py', 'sha256': other}, {'path': '../studies/acme/py/notes.md', 'sha256': note}]}
    base = code_hash(listing())
    assert len(base) == 64 and base == code_hash(listing())
    assert code_hash(listing(entry='ab')) != base and code_hash(listing(lab='bc')) != base
    assert code_hash(listing(other='zz', note='zz')) == base


def test_no_module_gives_no_code_hash_never_a_guess():
    assert code_hash({'files': [{'path': 'shell.js', 'sha256': 'aa'}]}) is None
