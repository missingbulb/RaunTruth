"""A failing test is told, with its traceback, the moment it fails (pytest_ci.py), not in the summary after the last
test: the run's own output names it while later tests still run, with pytest-xdist's workers as without them, and
written to a file as to a terminal.

How it works: it writes a file of passing and failing tests, starts pytest on it in a process with the plugin, with
and without workers, and reads the output as it grows, polling it against a deadline, to see a failure told before the
run ends.
"""
import os
import subprocess
import sys
import time

import pytest

BUILD = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'build')

TESTS = '''
import os
import time


def test_fails():
    assert 1 == 2, 'boom'


def test_waits_for_the_failure_to_be_told():
    deadline = time.monotonic() + 30
    while not os.path.exists('told'):
        assert time.monotonic() < deadline, 'the failure was not told before the run went on'
        time.sleep(0.05)
'''


@pytest.mark.parametrize('workers', [['-p', 'no:xdist'], ['-n', '2']], ids=['alone', 'xdist'])
def test_a_failure_is_told_before_the_run_ends(tmp_path, workers):
    (tmp_path / 'conftest.py').write_text(
        f'import sys\nsys.path.insert(0, {BUILD!r})\nfrom pytest_ci import pytest_configure, pytest_runtest_makereport\n')
    (tmp_path / 'test_cases.py').write_text(TESTS)
    log = tmp_path / 'run.log'
    env = {k: v for k, v in os.environ.items() if k not in ('PYTEST_ADDOPTS', 'CI')}
    with open(log, 'w') as out:
        run = subprocess.Popen([sys.executable, '-m', 'pytest', '-p', 'no:cacheprovider', '-q', *workers, 'test_cases.py'],
                               cwd=tmp_path, env=env, stdout=out, stderr=subprocess.STDOUT)
    try:
        while run.poll() is None and 'FAILED test_cases.py::test_fails' not in log.read_text():
            time.sleep(0.05)  # waits on purpose (a slow computer): reads the log as it grows, bounded by the run's end
        (tmp_path / 'told').touch()
        run.wait(timeout=60)
        # the waiting test passes only if the failure was told while it still ran
        assert '1 failed, 1 passed' in log.read_text(), log.read_text()
    finally:
        run.kill()
