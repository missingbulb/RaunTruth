"""req/checks/types, req/checks/types/signatures: the page's files type-check under strict, and the signatures
TypeScript declares from them hold no any. The page runs in a window and its two workers in a worker's scope, so each
is its own program."""
import os
import re
import subprocess

import pytest

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
TSC = os.path.join(ROOT, 'web-tests', 'node_modules', '.bin', 'tsc')
PROGRAMS = {'page': 'tsconfig.json', 'workers': 'tsconfig.workers.json'}
ANY = re.compile(r'\bany\b')
# the prose TypeScript carries over from JSDoc, where "any" is a word
COMMENT = re.compile(r'/\*.*?\*/|//[^\n]*', re.S)
# what a failure prints of each: enough to start on, not the whole list
SHOWN = 40

pytestmark = [pytest.mark.full, pytest.mark.every_loop]


@pytest.fixture(scope='module')
def checked():
    """Each program's errors, and the declarations it wrote, by file."""
    out = {}
    for name, config in PROGRAMS.items():
        run = subprocess.run([TSC, '-p', config, '--pretty', 'false'], cwd=ROOT, capture_output=True, text=True)
        errors = [line for line in run.stdout.splitlines() if ': error TS' in line]
        assert run.returncode == 0 or errors, run.stdout + run.stderr
        folder = os.path.join(ROOT, '.pytest_cache', 'types', name)
        declared = {}
        for d, _, fs in os.walk(folder):
            for f in fs:
                if f.endswith('.d.ts'):
                    path = os.path.join(d, f)
                    declared[os.path.relpath(path, folder)] = open(path, encoding='utf-8').read()
        out[name] = errors, declared
    return out


@pytest.mark.parametrize('program', PROGRAMS)
def test_the_page_type_checks_under_strict(checked, program):
    errors, _ = checked[program]
    assert not errors, f'{len(errors)} type errors:\n' + '\n'.join(errors[:SHOWN])


@pytest.mark.parametrize('program', PROGRAMS)
def test_no_signature_the_page_declares_holds_any(checked, program):
    _, declared = checked[program]
    found = [f'{path}:{n}: {line.strip()}' for path, text in sorted(declared.items())
             for n, line in enumerate(COMMENT.sub(lambda m: '\n' * m.group().count('\n'), text).splitlines(), 1)
             if ANY.search(line)]
    assert not found, f'{len(found)} declared lines hold any:\n' + '\n'.join(found[:SHOWN])
