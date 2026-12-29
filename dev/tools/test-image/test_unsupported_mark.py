"""The unsupported mark (pytest_ci.py, req/checks/unsupported): a test of a case the owner declared unsupported asserts
the behaviour the case has today, wrong as it is, and passes; once that behaviour changes it fails like any test, saying
which unsupported case moved. A mark naming no issue or no reason fails the test.

How it works: it writes a file of marked tests and runs pytest on it with the plugin in a process, and reads the
outcome and the message pytest reports for each.
"""
import os
import subprocess
import sys

BUILD = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'build')

TESTS = '''
import pytest

@pytest.mark.unsupported(issue=1, why='two devices at once')
def test_unsupported_as_it_is():
    pass

@pytest.mark.unsupported(issue=1, why='two devices at once')
def test_unsupported_moved():
    assert False

@pytest.mark.unsupported(issue=1)
def test_unsupported_with_no_reason():
    pass
'''


def outcomes(tmp_path):
    (tmp_path / 'conftest.py').write_text(
        f'import sys\nsys.path.insert(0, {BUILD!r})\nfrom pytest_ci import pytest_configure, pytest_runtest_makereport\n')
    (tmp_path / 'test_cases.py').write_text(TESTS)
    env = {k: v for k, v in os.environ.items() if k not in ('PW_ENGINE', 'PYTEST_ADDOPTS')}
    env.update(CI='true')
    out = subprocess.run([sys.executable, '-m', 'pytest', '-p', 'no:cacheprovider', '-p', 'no:xdist', '-rA', '-q', 'test_cases.py'],
                         cwd=tmp_path, env=env, capture_output=True, text=True, timeout=120).stdout
    got = {}
    for line in out.splitlines():
        word = line.split()
        if len(word) > 1 and word[0] in ('PASSED', 'FAILED', 'XFAIL', 'XPASS', 'SKIPPED') and '::' in word[1]:
            got[word[1].split('::')[-1]] = word[0]
    assert len(got) == 3, out
    return got, out


def test_an_unsupported_case_behaving_as_recorded_passes(tmp_path):
    assert outcomes(tmp_path)[0]['test_unsupported_as_it_is'] == 'PASSED'


def test_an_unsupported_case_that_behaves_otherwise_fails_naming_its_issue(tmp_path):
    got, out = outcomes(tmp_path)
    assert got['test_unsupported_moved'] == 'FAILED' and 'unsupported case #1' in out, out


def test_a_mark_with_no_reason_fails_the_test(tmp_path):
    assert outcomes(tmp_path)[0]['test_unsupported_with_no_reason'] == 'FAILED'
