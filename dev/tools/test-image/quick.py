"""The quick loop (req/checks/quick-loop): the tests to run while working on a change, in well under a minute. Of the tests
that drive no browser and took at most 3 s by long_test_durations.json, those the change reaches, by the files each read
when the map was recorded (read_map.py); with no map, all of them. Run from the repo root:

  python3 dev/tools/test-image/quick.py                 the quick loop for the change
  python3 dev/tools/test-image/quick.py --with PATTERN  the same, and every test whose name holds PATTERN, a browser's or a long one too (may repeat)
  python3 dev/tools/test-image/quick.py failed          the tests that failed last alone, long or short; none: the quick loop
  python3 dev/tools/test-image/quick.py list            what the quick loop would run and why; runs nothing

The change is what differs from where the branch left main, committed or not, and the files not yet tracked. What
follows a run's own options goes to pytest: quick.py -- -x. The rest of the tests run on the pull request.
"""
import datetime
import json
import os
import re
import subprocess
import sys
import tempfile
import time

# loaded as a plugin, quick imports shard ahead of shard's own loading, which rewrites its asserts only where that
# first import is announced; run as a script there is no pytest to announce it to
if 'pytest' in sys.modules:
    sys.modules['pytest'].register_assert_rewrite('shard')
import by_study
import read_map
import reads
import shard

HERE = os.path.dirname(os.path.abspath(__file__))
# each test file's category, the shell's and each study's part
KINDS = os.path.join(HERE, 'test_kinds.GENERATED.txt')

# the longest a test may take and still run in the quick loop, in seconds
QUICK = 3.0
# the longest a green quick loop may take, in seconds, before it says it should be optimized
LIMIT = 60.0
# what every test runs on though none reads it
UNDER_EVERY_TEST = ('requirements.txt',)


def is_test_file(path):
    return os.path.basename(path).startswith('test_') and path.endswith('.py')


def timed_as(test, took):
    """The name the times file has test under: its own, or where it has none, the test's without its parameter, which a
    test split into cases since the file was written still has there."""
    return test if test in took else test.split('[')[0]


def browser_files():
    """The test files that drive a browser."""
    out = set()
    for path in [KINDS, *by_study.parts(KINDS).values()]:
        with open(path, encoding='utf-8') as f:
            out.update(line.split(': ')[0] for line in f if ': playwright' in line and not line.startswith('#'))
    return out


def reach(found, changed, existed, edges):
    """What a change reaches: found the map, changed the files of the change, existed those of them there before it,
    edges every file's imports now (reads.graph). Gives 'all', why every test is reached or None; 'tests', the reached
    tests of the map; 'files', each changed file with how it was placed; 'test_files', the changed test files, whose
    tests are reached whether the map knows them or not."""
    readers = {}
    for test, sets in found['tests'].items():
        for n in sets:
            for f in found['sets'][n]:
                readers.setdefault(f, set()).add(test)
    importers = {}
    for f, deps in edges.items():
        for d in deps:
            importers.setdefault(d, set()).add(f)
    # a test that asks git for every file reads whatever changes
    out = {'all': None, 'tests': set(readers.get(reads.EVERYWHERE, ())) if changed else set(), 'files': {}, 'test_files': set()}
    for f in sorted(changed):
        if is_test_file(f):
            out['test_files'].add(f)
        elif f in found['all'] or f in UNDER_EVERY_TEST:
            out['all'] = out['all'] or f'{f} is under every test'
            out['files'][f] = 'under every test'
            continue
        # a test that read a file importing this one now reads this one too
        hit = set().union(*(readers.get(v, ()) for v in reads.closure({f}, importers)))
        why = 'read'
        if f not in existed:
            # a new file: whoever listed its folder finds it; failing them, and unless it is a test file, which
            # none reads, whoever read its nearest neighbours may
            folder = os.path.dirname(f)
            hit |= readers.get((folder or '.') + '/', set())
            while not hit and folder and not is_test_file(f):
                hit = set().union(*(ts for g, ts in readers.items() if g.startswith(folder + '/')))
                why = f'new, beside what is read in {folder}/'
                folder = os.path.dirname(folder)
        out['tests'] |= hit
        out['files'][f] = f'{why} by {len(hit)} tests' if hit else 'its own tests' if is_test_file(f) else 'read by no test'
    return out


def picks(found, reached):
    """Whether the change reaches the test named id: any does, with no map; one the map has not met, always."""
    def reaches(test):
        return (found is None or bool(reached['all']) or test not in found['tests'] or test in reached['tests']
                or test.split('::')[0] in reached['test_files'])
    return reaches


def files_of(test_files, found, reached, browser):
    """The test files holding a test the loop may run: none that drives a browser, and with a map, those it has not met
    or the change reaches."""
    held = {}
    for t in found['tests'] if found else ():
        held.setdefault(t.split('::')[0], []).append(t)
    reaches = picks(found, reached)
    return sorted(f for f in test_files if f not in browser
                  and (f not in held or f in reached['test_files'] or any(map(reaches, held[f]))))


def named_files(test_files, named, read):
    """The test files holding a test one of the patterns named names (read(path): its text)."""
    wanted = [p.split('[')[0] for p in named]
    return sorted(f for f in test_files if wanted and any(p in f'{f}::{t}' for p in wanted for t in re.findall(r'^\s*(?:async )?def (test_\w+)', read(f), re.M)))


def left_out(reached, browser, took):
    """What of the changed test files the loop runs only by name: a file driving a browser, a test over the line."""
    return sorted({f for f in reached['test_files'] if f in browser}
                  | {t for t, s in took.items() if s > QUICK and t.split('::')[0] in reached['test_files'] - browser})


# ---- the repo's own change

def change(root=reads.ROOT):
    """The files of the change, what differs from where the branch left main and the files not tracked yet, a moved
    file under both its names; and those of them there before it."""
    left = subprocess.run(['git', '-C', root, 'merge-base', 'HEAD', 'origin/main'], capture_output=True, text=True)
    base = left.stdout.strip() if left.returncode == 0 else 'HEAD'
    differs = reads.git('diff', '--name-only', '--no-renames', '-z', base, root=root).split('\0')
    new = reads.git('ls-files', '--others', '--exclude-standard', '-z', root=root).split('\0')
    # a folder git names whole is a checkout of its own, not this repo's files
    changed = sorted({f for f in differs + new if f and not f.endswith('/')})
    return changed, held(base, changed, root)


def held(commit, paths, root=reads.ROOT):
    """Those of paths the commit held."""
    asked = subprocess.run(['git', '-C', root, 'cat-file', '--batch-check'], input=''.join(f'{commit}:{p}\n' for p in paths),
                           capture_output=True, text=True, check=True).stdout.splitlines()
    return {p for p, line in zip(paths, asked) if not line.endswith('missing')}


def test_files_here(files):
    return [f for f in files if is_test_file(f) and f.startswith(tuple(s + '/' for s in shard.SET))]


def age(found, today=None):
    return ((today or datetime.datetime.now(datetime.timezone.utc).date()) - datetime.date.fromisoformat(found['recorded']['at'])).days


def map_said(found, refused):
    line = (f'picking by the map of {found["recorded"]["at"]}, {age(found)} days old' if found
            else 'no map of what each test reads, so every test of the loop runs')
    return line + (f' (GitHub gave none: {refused})' if refused else '')


# ---- the pytest plugin (-p quick), which a run of this file loads with its plan in QUICK_PLAN

def of_the_loop():
    """Whether the loop holds a collected test, whatever the change: it drives no browser, and took at most QUICK, or
    is marked every_loop."""
    browser, took = browser_files(), shard.took()
    return lambda item: (item.nodeid.split('::')[0] not in browser
                         and (took.get(timed_as(item.nodeid, took), 0) <= QUICK or bool(item.get_closest_marker('every_loop'))))


def keep(config, items, wanted):
    kept = [item for item in items if wanted(item)]
    config.hook.pytest_deselected(items=[item for item in items if not wanted(item)])
    items[:] = kept


def pytest_collection_modifyitems(config, items):
    if not os.environ.get('QUICK_PLAN'):
        return
    with open(os.environ['QUICK_PLAN'], encoding='utf-8') as f:
        plan = json.load(f)
    reaches, held_by = picks(plan['found'], plan['reached']), of_the_loop()
    keep(config, items, lambda item: any(p in item.nodeid for p in plan['named']) or held_by(item) and reaches(item.nodeid))


_ran = {}


def pytest_runtest_logreport(report):
    _ran[report.nodeid] = _ran.get(report.nodeid, 0) + report.duration


def pytest_terminal_summary(terminalreporter):
    if not os.environ.get('QUICK_PLAN'):
        return
    took = shard.took()
    # a short test that took far longer here is one the times file has not caught up with
    for t in sorted(t for t, s in _ran.items() if took.get(timed_as(t, took), 0) <= QUICK and s > 2 * QUICK):
        terminalreporter.write_line(f'quick: {t} ran as a short test and took {_ran[t]:.0f} s here')


# ---- the commands

def planned(named=()):
    files = reads.tracked()
    found, refused = read_map.current()
    changed, existed = change()
    reached = reach(found or {'tests': {}, 'sets': [], 'all': []}, changed, existed, reads.graph(files, reads.text))
    browser = browser_files()
    tests = test_files_here(sorted({*files, *(f for f in changed if os.path.isfile(os.path.join(reads.ROOT, f)))}))
    run = sorted({*files_of(tests, found, reached, browser), *named_files(tests, named, reads.text)})
    return found, refused, reached, run, browser


def slow_note(code, seconds, plain):
    """What a run says of its own time: only a green quick loop, run plain, past its minute."""
    if code == 0 and plain and seconds > LIMIT:
        return (f'quick: the quick loop took {seconds:.0f} s, over its {LIMIT:.0f}: it should be optimized '
                '(quick.py list names the tests nearest its line)')
    return None


def start_pytest(plugins, paths, more, **env):
    env = {**os.environ, **env, 'PYTHONPATH': os.pathsep.join(p for p in (HERE, os.environ.get('PYTHONPATH')) if p)}
    return subprocess.run([sys.executable, '-m', 'pytest', *(a for p in plugins for a in ('-p', p)), *paths, '-q', '-n', str(shard.workers()),
                           '--dist', 'worksteal', *more], env=env, cwd=reads.ROOT).returncode


# what pytest ends with where it collected no test to run
NONE_RAN = 5


def run_tests(named, more):
    start = time.monotonic()
    found, refused, reached, run, browser = planned(named)
    print(f'quick: {map_said(found, refused)}', flush=True)
    code = NONE_RAN
    if run:
        with tempfile.NamedTemporaryFile('w', suffix='.json', delete=False, encoding='utf-8') as f:
            json.dump({'found': found and {'tests': {t: [] for t in found['tests']}}, 'named': list(named),
                       'reached': {'all': reached['all'], 'tests': sorted(reached['tests']), 'test_files': sorted(reached['test_files'])}}, f)
        try:
            code = start_pytest(('quick', 'shard'), run, more, QUICK_PLAN=f.name)
        finally:
            os.unlink(f.name)
    if code == NONE_RAN:
        if named:
            print(f'quick: no test is named {" or ".join(named)}, and the change reaches none of the loop')
            return code
        print('quick: the change reaches no test of the loop')
        code = 0
    left = [t for t in left_out(reached, browser, shard.took()) if not any(p in t for p in named)]
    if left:
        print('quick: changed, and run only by name (--with) or on the pull request: ' + ', '.join(left))
    note = slow_note(code, time.monotonic() - start, plain=not named)
    if note:
        print(note)
    return code


# what the last run in the repo failed, as pytest keeps it
LAST_FAILED = os.path.join(reads.ROOT, '.pytest_cache', 'v', 'cache', 'lastfailed')


def run_failed(more, path=LAST_FAILED):
    """Runs the tests that failed last alone, whatever they take, so a failure a fixed one hid comes next; where none
    failed, the quick loop."""
    failed = []
    if os.path.exists(path):
        with open(path, encoding='utf-8') as f:
            failed = sorted(json.load(f))
    if not failed:
        print('quick: no test failed last; the quick loop runs')
        return run_tests((), more)
    for t in failed:
        print(f'quick: + {t}: failed last')
    return start_pytest(('shard',), shard.SET, ['--lf', '--lfnf', 'none', *more])


def listing():
    found, refused, reached, run, browser = planned()
    took = shard.took()
    print(map_said(found, refused))
    print(f'the change: {len(reached["files"])} files' + (f'; {reached["all"]}' if reached['all'] else ''))
    if found:
        for f, why in reached['files'].items():
            print(f'  {f}: {why}')
    print(f'quick: {len(run)} test files hold a test to run')
    for f in run:
        print(f'  + {f}')
    for t in left_out(reached, browser, took):
        print(f'  - {t}: only by name (--with), or on the pull request')
    near = sorted((s, t) for t, s in took.items() if QUICK < s <= QUICK + 2 and t.split('::')[0] not in browser)
    print(f'nearest the quick loop, to shorten first: {len(near)} tests of {QUICK:g} to {QUICK + 2:g} s')
    for s, t in near:
        print(f'  {s:.1f} s  {t}')


if __name__ == '__main__':
    args, more = sys.argv[1:], []
    if '--' in args:
        args, more = args[:args.index('--')], args[args.index('--') + 1:]
    named = [args[n + 1] for n, a in enumerate(args[:-1]) if a == '--with']
    rest = [a for n, a in enumerate(args) if a != '--with' and (n == 0 or args[n - 1] != '--with')]
    if rest == []:
        sys.exit(run_tests(named, more))
    elif rest == ['failed'] and not named:
        sys.exit(run_failed(more))
    elif rest == ['list'] and not named:
        listing()
    else:
        sys.exit(__doc__)
