"""req/shell/study/sandbox: no test puts a file of its own in the place of the sandbox (web/sandbox/) or of the page's side
of a study's Python (web/study/study_python.js), so that what the page tests pass on is the sandbox itself. What runs
inside it, a study or its Python (web/python_worker.js), may be the test's own.

How it works: the page tests' sources are read for an address of either served, routed or written over. The wrappers of
study_python.js, which each still call the real one, are listed here by name.
"""
import pathlib
import re

import pytest

REPO = pathlib.Path(__file__).resolve().parent.parent
# the exports of python_stand_in.mjs that wrap study_python.js, and why each cannot do without
WRAPPERS = {
    'WORK_TOLD_WHEN_DONE': "the status bar's CPU flash is checked on a rise of one step, which Python's time told as it "
                           'goes makes depend on how busy the machine is',
    'livePython': 'a study\'s answers come from its own Python on the test\'s machine, which a sandboxed stand-in, with no '
                  'network, cannot ask',
}
# an address of the sandbox's, as a test writes one: whole, or a route's pattern
GUARDED = r'(?:web|app|\*\*|)/(?:sandbox/[^"\'`\s]*|(?:study/)?study_python\.js)'
SERVED = re.compile(
    rf'["\'`][^"\'`\n]*{GUARDED}["\'`]\s*\]?\s*(?::|=(?!=))'  # a key of the addresses a test answers
    rf'|===?\s*["\'`][^"\'`\n]*{GUARDED}["\'`]'  # an address asked for, met by the test's own answer
    rf'|\b(?:route|serves|cdnFile|edit|copy\w*|write\w*)\([^\n]*?{GUARDED}', re.I)


def sources():
    for at in ('web-tests', 'studies', 'unsupported-studies'):
        for f in (REPO / at).rglob('*'):
            if f.suffix in ('.mjs', '.js', '.py') and 'node_modules' not in f.parts and (at == 'web-tests' or 'web-tests' in f.parts):
                yield f


def stood_in(text):
    return [line.strip() for line in text.splitlines() if SERVED.search(line)]


@pytest.mark.parametrize('line', [
    '  "/web/sandbox/realm.js": "export const studyRealm = () => {};",',
    "  '/web/sandbox/inside/boot.js': (q) => mine,",
    '  "/web/study/study_python.js": fake,',
    'served["/web/sandbox/protocol.js"] = { file };',
    'w.serves("/web/study/study_python.js", file);',
    'if (u === "/app/sandbox/realm.js") return mine;',
    'await ctx.route("**/sandbox/realm.js", (r) => r.fulfill({ body: "" }));',
])
def test_a_sandbox_served_by_a_test_is_seen(line):
    assert stood_in(line)


@pytest.mark.parametrize('line', [
    '  "/web/python_worker.js": pythonStandIn(script),',
    'const { studyRealm } = await import("/web/sandbox/realm.js");',
    '  "/web/study/sandboxed.js": \'export const SANDBOXED = new Set(["teststudy"]);\',',
])
def test_what_runs_inside_it_or_reads_it_is_let_be(line):
    assert not stood_in(line)


def test_no_test_stands_the_sandbox_in():
    own = pathlib.Path(__file__).resolve()
    found = [(f.name, line) for f in sources() if f.resolve() != own for line in stood_in(f.read_text(encoding='utf-8'))]
    assert [name for name, _ in found] == ['python_stand_in.mjs'], found


def test_each_wrapper_of_the_page_s_side_is_listed_and_calls_the_real_one():
    text = (REPO / 'web-tests' / 'python_stand_in.mjs').read_text(encoding='utf-8')
    exports = re.split(r'^export const ', text, flags=re.M)[1:]
    assert {re.match(r'\w+', e).group() for e in exports if re.search(r'\bpageSide\(', e.split('\n// ')[0])} == set(WRAPPERS)
    assert not re.search(r'^export .*\bpageSide\b *=', text, re.M) and 'import { studyPython as real }' in text
    assert all('real(study' in e for e in exports if re.match(r'\w+', e).group() in WRAPPERS)
