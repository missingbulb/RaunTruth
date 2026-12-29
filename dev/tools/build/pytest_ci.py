"""In CI every test must run: a test that skips there for a missing slide, node, Pyodide or
Chromium would leave the run green while covering nothing, so a skip fails the run instead. The one
exception is a test marked flaky on the engine running it: its failure is reported as an expected one,
and the issue the mark names is where it gets fixed. A test marked unsupported records how a case the owner declared
unsupported behaves today, and passes; the mark names its issue and why (req/checks/unsupported)."""
import os
import shutil
import subprocess
from importlib import metadata
import sys
import tempfile

import pytest

import wait_ledger

BUILD = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'build.py')
STORE_SITES = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'store_sites.mjs')
TYPESCRIPT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..', 'web-tests', 'node_modules', 'typescript')
_built = []


@pytest.hookimpl(hookwrapper=True)
def pytest_runtest_makereport(item, call):
    outcome = yield
    report = outcome.get_result()
    unsupported = item.get_closest_marker('unsupported')
    if unsupported and report.when == 'call':
        issue, why = unsupported.kwargs.get('issue'), unsupported.kwargs.get('why')
        if not issue or not why:
            report.outcome = 'failed'
            report.longrepr = 'an unsupported mark names its issue and why the case is not supported: unsupported(issue=N, why="...")'
        elif report.failed:
            report.longrepr = (f'the unsupported case #{issue} ({why}) no longer behaves as recorded: where it is now '
                               f'supported, the test asserts that and the mark comes off\n{report.longreprtext}')
        return
    flaky = item.get_closest_marker('flaky')
    if flaky and report.failed and os.environ.get('PW_ENGINE', 'chromium') in flaky.kwargs['engines']:
        report.outcome = 'skipped'
        report.wasxfail = f"flaky on {os.environ.get('PW_ENGINE', 'chromium')}, #{flaky.kwargs['issue']}"
        return
    if os.environ.get('CI') and report.skipped:
        report.outcome = 'failed'
        report.longrepr = f'skipped in CI, where every test must run: {report.longrepr}'


class _FailuresAsTheyCome:
    """Each failure told with its traceback the moment its report reaches the run that prints, so whoever watches the
    output can start on it while the rest still runs, rather than meeting it in the summary after the last test."""

    def __init__(self, config):
        self.config = config

    def pytest_runtest_logreport(self, report):
        if not report.failed:
            return
        terminal = self.config.pluginmanager.get_plugin('terminalreporter')
        if terminal is None:
            return
        word = 'FAILED' if report.when == 'call' else 'ERROR'
        terminal.write_line('')
        terminal.write_line(f'{word} {report.nodeid} ({report.when})', red=True, bold=True)
        terminal.write_line(report.longreprtext)
        terminal.flush()


# Where a run's temporary files go, the browsers' profiles, caches and shared memory among them: a memory filesystem
# with room, that runs what a test writes there (req/checks/test-browser). The test image's own temporary folder is one
# (run.sh); elsewhere it moves to MEMORY where that is one.
MEMORY = '/dev/shm'
MEMORY_ROOM = 2 << 30
_temp = []


def _memory_lack(folder):
    """Why folder cannot hold the run's temporary files, or None where it can."""
    point, options = '', ''
    for line in open('/proc/mounts'):
        _, at, kind, opts, *_ = line.split()
        if (folder == at or folder.startswith(at.rstrip('/') + '/')) and len(at) >= len(point):
            point, options = at, opts if kind == 'tmpfs' else None
    if options is None:
        return 'not in memory'
    if 'noexec' in options.split(','):
        return 'runs nothing written there'
    stat = os.statvfs(folder)
    return None if stat.f_bavail * stat.f_frsize >= MEMORY_ROOM else f'under {MEMORY_ROOM >> 30} GiB free'


def _temp_in_memory():
    if _temp:
        return _temp[0]
    here = os.path.realpath(tempfile.gettempdir())
    lack = _memory_lack(here)
    if lack and os.path.isdir(MEMORY) and not _memory_lack(MEMORY):
        here = os.path.join(MEMORY, f'rauntruth-tests-{os.getuid()}')
        os.makedirs(here, exist_ok=True)
        os.environ['TMPDIR'] = here
        tempfile.tempdir = None
        lack = None
    _temp.append(f'in memory, {here}' if not lack else f'on disk, {here}: {lack}, and so is {MEMORY}')
    return _temp[0]


def pytest_report_header(config):
    return f'temporary files: {_temp_in_memory()}'


def pytest_configure(config):
    _temp_in_memory()
    # every conftest importing this hook calls it; one teller per run, and none in an xdist worker, whose output no one sees
    if not hasattr(config, 'workerinput') and not config.pluginmanager.has_plugin('failures-as-they-come'):
        config.pluginmanager.register(_FailuresAsTheyCome(config), 'failures-as-they-come')
    wait_ledger.register(config)
    config.addinivalue_line('markers', 'full:drives Node, Pyodide or Chromium, or measures speed or memory; '
                                       'left out where neither is installed (-m "not full")')
    config.addinivalue_line('markers', "chromium_only: needs what only Playwright's Chromium offers (its DevTools, or routing a "
                                       "service worker's requests), so the run on the other engines leaves it out "
                                       '(req/checks/other-engines)')
    config.addinivalue_line('markers', 'every_loop: runs in the quick loop of a change that reaches it, whatever it takes (quick.py)')
    config.addinivalue_line('markers', 'flaky(issue, engines): fails now and then on those engines (chromium, firefox, '
                                       'webkit), so a failure there is reported as expected until the issue is fixed')
    config.addinivalue_line('markers', 'unsupported(issue, why): asserts how a case the owner declared unsupported behaves '
                                       'today, wrong as it is (req/checks/unsupported)')
    # A deliberate suppression (owner's call, #685): scikit-image before 0.27 sets an array's shape in
    # grayreconstruct, which NumPy 2.5 deprecates; 0.27 reshapes instead, and the filter stops applying there.
    if _version('scikit-image') < (0, 27):
        config.addinivalue_line('filterwarnings', 'ignore:Setting the shape on a NumPy array has been deprecated'
                                                  ':DeprecationWarning:skimage\\.morphology\\.grayreconstruct')


def _version(dist):
    try:
        return tuple(int(''.join(c for c in p if c.isdigit()) or 0) for p in metadata.version(dist).split('.')[:2])
    except metadata.PackageNotFoundError:
        return (0,)


def pytest_sessionstart(session):
    """The site as the build makes it before any test reads it: the files it writes into web/ (the list of studies, the
    version history, the vendored wheels), which a page reads, written once by the run that hands the tests out, so a
    test that builds the site itself midway changes nothing another one sees. A run that only collects the tests reads
    none of them, and builds nothing."""
    if hasattr(session.config, 'workerinput') or _built or session.config.option.collectonly:
        return
    _built.append(True)
    subprocess.run([sys.executable, BUILD], check=True, timeout=300, stdout=subprocess.DEVNULL)
    # the page's store sites, listed once for the page tests' drivers (store_cells.mjs) rather than by each worker's first;
    # where Node or its TypeScript is missing, no driver can list them either
    if shutil.which('node') and os.path.isdir(TYPESCRIPT):
        subprocess.run(['node', STORE_SITES, '--keep'], check=True, timeout=300)
