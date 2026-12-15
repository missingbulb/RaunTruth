"""Runs the full test set on another browser engine (req/checks/other-engines): PW_ENGINE tells each page test's driver
which engine to launch. Its failures fail the run only once the page supports that engine's browser
(web/browsers.json); before then they are reported as a warning, and the run stays green. GROUP, set, runs that group
of the set alone (shard.py), as each of the nightly's runners for the engine does.

    python3 dev/tools/build/other_engines.py firefox|webkit
"""
import json
import os
import subprocess
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
# the browser each Playwright engine stands for
BROWSER = {'chromium': 'Chrome', 'firefox': 'Firefox', 'webkit': 'Safari'}
# the full set, but what needs what only Playwright's Chromium offers, and what is timed against a bound, which the
# Chromium runs time with nothing else on the CPU
SELECTED = ['-m', 'full and not chromium_only and not alone']
# where its tests are
PATHS = ['web-tests', 'studies', 'lab']


def counts(engine, supported):
    """Whether a failure on this engine is a failure of the page: its browser is one the page supports."""
    if engine not in BROWSER:
        raise ValueError(f'no browser known for the engine "{engine}"; known: {", ".join(BROWSER)}')
    return any(b['name'] == BROWSER[engine] for b in supported)


def verdict(engine, code, supported):
    """The run's exit code from the tests' own."""
    # only tests failing are forgiven: a run that could not collect them, or stopped, fails whatever the engine
    if code != 1 or counts(engine, supported):
        return code
    # expected while the browser is not supported: the failures are reported, and the night stays green
    print(f'::warning title={BROWSER[engine]} not yet supported::the full set failed on {engine}; '
          f'{BROWSER[engine]} is not in web/browsers.json, so the run stays green')
    return 0


def command(engine):
    """The run's pytest command and its environment: where GROUP names one of the Chromium runners' groups, that group's
    tests alone, as one of several runners, the longest first (shard.py)."""
    shard = os.path.join(ROOT, 'dev', 'tools', 'test-image')
    path = os.pathsep.join(p for p in (shard, os.environ.get('PYTHONPATH')) if p)
    return ([sys.executable, '-m', 'pytest', *PATHS, *SELECTED, '-p', 'shard', '-q', '-rxXf', '-n', 'auto', '--dist', 'worksteal', '--durations=10'],
            {**os.environ, 'PW_ENGINE': engine, 'PYTHONPATH': path})


def main(engine):
    supported = json.load(open(os.path.join(ROOT, 'web', 'browsers.json')))['supported']
    counts(engine, supported)
    args, env = command(engine)
    return verdict(engine, subprocess.run(args, cwd=ROOT, env=env).returncode, supported)


if __name__ == '__main__':
    sys.exit(main(sys.argv[1]))
