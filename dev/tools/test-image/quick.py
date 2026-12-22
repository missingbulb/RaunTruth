"""The quick loop (req/checks/quick-loop): the tests to run while working on a change, about a minute of them. Every
test that took at most 3 s by long_test_durations.json runs, a test that file does not name among them, and one marked
every_loop whatever it took; of the longer ones, those the change reaches narrowly, by the files each test read when
the map was recorded (reads.py). Run from the repo root:

  python3 dev/tools/test-image/quick.py                 the quick tier for the change
  python3 dev/tools/test-image/quick.py --with PATTERN  the same, and the long tests whose name holds PATTERN (may repeat)
  python3 dev/tools/test-image/quick.py affected        every short test and every long one the change reaches
  python3 dev/tools/test-image/quick.py failed          the tests that failed last alone, long or short; none: the quick loop
  python3 dev/tools/test-image/quick.py list            what each of those would run and why; runs nothing
  python3 dev/tools/test-image/quick.py missed FAILED   the failed tests the change would not have picked, as warnings (FAILED: pytest's lastfailed)

The change is what differs from where the branch left main, committed or not, and the files not yet tracked. What
follows a run's own options goes to pytest: quick.py -- -x.

How it works: it asks git in a process what changed since main, picks the tests that read it, and runs them with
pytest in a process; the picking is plain code, which its tests call on drawn maps.
"""
import datetime
import json
import os
import subprocess
import sys
import tempfile
import time

# loaded as a plugin, quick imports shard ahead of shard's own loading, which rewrites its asserts only where that
# first import is announced; run as a script there is no pytest to announce it to
if 'pytest' in sys.modules:
    sys.modules['pytest'].register_assert_rewrite('shard')
import reads
import shard

HERE = os.path.dirname(os.path.abspath(__file__))

# the longest a test may take and still run in the quick loop, in seconds
QUICK = 3.0
# how many seconds of long tests the quick loop adds for the change by itself
FOCUS = 40.0
# a changed file read by this many long tests at most is one whose tests the change is about
FEW = 5
# the longest a green quick loop may take, in seconds, before it says it should be optimized
LIMIT = 60.0
# past this share of the long tests' time, the tests a change reaches are the whole set
MOST = 0.8
# what every test runs on: a change there reaches them all
UNDER_EVERY_TEST = ('.github/', 'dev/tools/build/', 'dev/tools/test-image/')


def is_test_file(path):
    return os.path.basename(path).startswith('test_') and path.endswith('.py')


def long_tests(took):
    return {t: s for t, s in took.items() if s > QUICK}


def timed_as(test, took):
    """The name the times file has test under: its own, or where it has none, the test's without its parameter, which a
    test split into cases since the file was written still has there."""
    return test if test in took else test.split('[')[0]


def reach(found, changed, existed, edges):
    """What a change reaches: found the map, changed the files of the change, existed those of them the recorded
    commit held, edges every file's imports now (reads.graph). Gives 'all', why every test is reached or None;
    'tests', each reached test of the map with the changed files reaching it; 'files', each changed file with how it
    was placed; 'test_files', the changed test files, whose tests are reached whether the map knows them or not."""
    readers = {}
    for test, sets in found['tests'].items():
        for n in sets:
            for f in found['sets'][n]:
                readers.setdefault(f, set()).add(test)
    importers = {}
    for f, deps in edges.items():
        for d in deps:
            importers.setdefault(d, set()).add(f)
    out = {'all': None, 'tests': {}, 'files': {}, 'test_files': set()}

    def to(tests, f):
        for t in tests:
            out['tests'].setdefault(t, []).append(f)
        return len(tests)

    for f in sorted(changed):
        if is_test_file(f):
            out['test_files'].add(f)
            to({t for t in found['tests'] if t.split('::')[0] == f}, f)
        elif f in found['all'] or f.startswith(UNDER_EVERY_TEST) or ('/' not in f and not f.endswith('.md')):
            out['all'] = out['all'] or f'{f} is under every test'
            out['files'][f] = 'under every test'
            continue
        # a test that read a file importing this one now reads this one too
        via = reads.closure({f}, importers)
        hit = set().union(*(readers.get(v, ()) for v in via))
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
        hit |= readers.get(reads.EVERYWHERE, set())
        n = to(hit, f)
        out['files'][f] = (f'{why} by {n} tests' if n else 'its own tests' if is_test_file(f) else 'read by no test')
    return out


def pick(took, found, reached, named=(), every=False):
    """The long tests a run adds to the short ones, each with why, and those the change reaches that it leaves:
    named, the patterns asked for; every, all the change reaches rather than the quick loop's few."""
    longs = long_tests(took)

    def reaching(t):
        if reached['all']:
            return [reached['all']]
        if t not in found['tests']:
            return ['not in the map']
        return reached['tests'].get(t, [])

    run = {t: 'named' for t in longs if any(p in t for p in named)}
    reached_long = {t: reaching(t) for t in longs if reaching(t)}
    if every:
        run.update({t: why[0] for t, why in reached_long.items() if t not in run})
    else:
        # how many long tests each changed file reaches: the few of a file that reaches few are what the change is about
        width = {}
        for t in reached_long:
            for f in reached['tests'].get(t, ()):
                width[f] = width.get(f, 0) + 1
        narrow = {}
        for t in reached_long:
            if t.split('::')[0] in reached['test_files']:
                narrow[t] = 'its file changed'
            else:
                few = [f for f in reached['tests'].get(t, ()) if width[f] <= FEW]
                if few:
                    narrow[t] = few[0]
        spent = 0.0
        for t in sorted(narrow, key=lambda t: (longs[t], t)):
            if t not in run and spent + longs[t] <= FOCUS:
                run[t] = narrow[t]
                spent += longs[t]
    left = {t: why[0] for t, why in reached_long.items() if t not in run}
    return run, left


def said(took, run, left):
    """The line a run ends on: what ran, what the change reaches that did not, and how to run that."""
    longs = long_tests(took)
    line = f'{len(run)} long tests ran with the short ones'
    if left:
        seconds = sum(longs[t] for t in left)
        whole = seconds > MOST * sum(longs.values())
        line += (f'; {len(left)} long tests the change reaches did not, {seconds / 60:.0f} min of them summed: '
                 + ('nearly the whole set, so run that, in the background' if whole else 'python3 dev/tools/test-image/quick.py affected, in the background'))
    return line


# ---- the repo's own change

def change(root=reads.ROOT):
    """The files of the change: what differs from where the branch left main, and the files not tracked yet."""
    base = subprocess.run(['git', '-C', root, 'merge-base', 'HEAD', 'origin/main'], capture_output=True, text=True)
    differs = reads.git('diff', '--name-only', '-z', base.stdout.strip() if base.returncode == 0 else 'HEAD', root=root).split('\0')
    new = reads.git('ls-files', '--others', '--exclude-standard', '-z', root=root).split('\0')
    # a folder git names whole is a checkout of its own, not this repo's files
    return sorted({f for f in differs + new if f and not f.endswith('/')})


def held(commit, paths, root=reads.ROOT):
    """Those of paths the commit held."""
    asked = subprocess.run(['git', '-C', root, 'cat-file', '--batch-check'], input=''.join(f'{commit}:{p}\n' for p in paths),
                           capture_output=True, text=True, check=True).stdout.splitlines()
    return {p for p, line in zip(paths, asked) if not line.endswith('missing')}


def reached_here(found):
    files = reads.tracked()
    changed = change()
    return reach(found, changed, held(found['recorded']['commit'], changed), reads.graph(files, reads.text))


def took_here():
    return shard.took()


def short_seconds(took):
    return sum(s for s in took.values() if s <= QUICK)


def age(found, today=None):
    return ((today or datetime.date.today()) - datetime.date.fromisoformat(found['recorded']['at'])).days


def missed(failed, took, found, reached):
    """The failed tests a run of what the change reaches would have left out."""
    run, _ = pick(took, found, reached, every=True)
    return sorted(t for t in failed if timed_as(t, took) in long_tests(took) and timed_as(t, took) not in run)


# ---- the pytest plugin (-p quick), which a run of this file loads with its plan in QUICK_PLAN

def _plan():
    with open(os.environ['QUICK_PLAN'], encoding='utf-8') as f:
        return json.load(f)


def pytest_collection_modifyitems(config, items):
    if not os.environ.get('QUICK_PLAN'):
        return
    took, run = took_here(), _plan()['run']
    keep = [item for item in items if took.get(timed_as(item.nodeid, took), 0) <= QUICK or timed_as(item.nodeid, took) in run
            or item.get_closest_marker('every_loop')]
    config.hook.pytest_deselected(items=[item for item in items if item not in keep])
    order = {i: n for n, i in enumerate(shard.longest_first([item.nodeid for item in keep], took))}
    items[:] = sorted(keep, key=lambda item: order[item.nodeid])


_ran = {}


def pytest_runtest_logreport(report):
    _ran[report.nodeid] = _ran.get(report.nodeid, 0) + report.duration


def pytest_terminal_summary(terminalreporter):
    if not os.environ.get('QUICK_PLAN'):
        return
    took, plan = took_here(), _plan()
    # a short test that took far longer here is one the times file has not caught up with
    slow = sorted(t for t, s in _ran.items() if took.get(timed_as(t, took), 0) <= QUICK and s > 2 * QUICK)
    for t in slow:
        terminalreporter.write_line(f'quick: {t} ran as a short test and took {_ran[t]:.0f} s here')
    ran = {timed_as(t, took) for t in _ran}
    terminalreporter.write_line('quick: ' + said(took, {t: w for t, w in plan['run'].items() if t in ran}, plan['left']))


# ---- the commands

def planned(named=(), every=False):
    found, took = reads.load(), took_here()
    reached = reached_here(found)
    run, left = pick(took, found, reached, named, every)
    return found, took, reached, run, left


def slow_note(code, seconds, plain):
    """What a run says of its own time: only a green quick loop, run plain, past its minute."""
    if code == 0 and plain and seconds > LIMIT:
        return (f'quick: the quick loop took {seconds:.0f} s, over its {LIMIT:.0f}: it should be optimized '
                '(quick.py list names the tests nearest its line)')
    return None


def run_tests(named, every, more):
    found, took, reached, run, left = planned(named, every)
    for t, why in sorted(run.items()):
        print(f'quick: + {t} ({took[t]:.0f} s): {why}')
    with tempfile.NamedTemporaryFile('w', suffix='.json', delete=False, encoding='utf-8') as f:
        json.dump({'run': run, 'left': left}, f)
    env = {**os.environ, 'QUICK_PLAN': f.name, 'PYTHONPATH': os.pathsep.join(p for p in (HERE, os.environ.get('PYTHONPATH')) if p)}
    start = time.monotonic()
    try:
        code = subprocess.run([sys.executable, '-m', 'pytest', '-p', 'quick', '-p', 'shard', *shard.SET, '-q', '-n', str(shard.workers()), '--dist', 'worksteal', *more],
                              env=env, cwd=reads.ROOT).returncode
        note = slow_note(code, time.monotonic() - start, plain=not named and not every)
        if note:
            print(note)
        return code
    finally:
        os.unlink(f.name)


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
        return run_tests((), False, more)
    for t in failed:
        print(f'quick: + {t}: failed last')
    env = {**os.environ, 'PYTHONPATH': os.pathsep.join(p for p in (HERE, os.environ.get('PYTHONPATH')) if p)}
    return subprocess.run([sys.executable, '-m', 'pytest', '-p', 'shard', *shard.SET, '-q', '-n', str(shard.workers()), '--dist', 'worksteal',
                           '--lf', '--lfnf', 'none', *more], env=env, cwd=reads.ROOT).returncode


def listing():
    found, took, reached, run, left = planned()
    longs = long_tests(took)
    print(f'the map: recorded at {found["recorded"]["commit"][:8]}, {age(found)} days ago')
    print(f'the change: {len(reached["files"])} files' + (f'; {reached["all"]}' if reached['all'] else ''))
    for f, why in reached['files'].items():
        print(f'  {f}: {why}')
    print(f'quick: every test of at most {QUICK:g} s ({short_seconds(took):.0f} s summed), and {len(run)} long tests ({sum(longs[t] for t in run):.0f} s summed)')
    for t, why in sorted(run.items()):
        print(f'  + {t} ({longs[t]:.0f} s): {why}')
    print(f'affected: {len(left)} long tests more ({sum(longs[t] for t in left) / 60:.1f} min summed)')
    for t, why in sorted(left.items()):
        print(f'  + {t} ({longs[t]:.0f} s): {why}')
    print(f'no change reaches {len(longs) - len(run) - len(left)} long tests ({sum(s for t, s in longs.items() if t not in run and t not in left) / 60:.1f} min summed)')
    near = sorted(((s, t) for t, s in longs.items() if s <= QUICK + 2))
    print(f'nearest the quick loop, to shorten first: {len(near)} tests of {QUICK:g} to {QUICK + 2:g} s')
    for s, t in near:
        print(f'  {s:.1f} s  {t}')


def missed_here(path):
    if not os.path.exists(path):
        # the run stopped before any test did: nothing failed that a change could have picked
        print(f'{path}: no test failed')
        return
    with open(path, encoding='utf-8') as f:
        failed = sorted(json.load(f))
    found, took = reads.load(), took_here()
    out = missed(failed, took, found, reached_here(found))
    for t in out:
        print(f'::warning title=A failed test the change-based selection would have left out::{t}')
    lines = [f'{len(failed)} tests failed here; `quick.py affected` would have left out {len(out)} of them.'] + [f'- `{t}`' for t in out]
    if os.environ.get('GITHUB_STEP_SUMMARY'):
        with open(os.environ['GITHUB_STEP_SUMMARY'], 'a', encoding='utf-8') as f:
            f.write('\n'.join(lines) + '\n')
    print('\n'.join(lines))


if __name__ == '__main__':
    args, more = sys.argv[1:], []
    if '--' in args:
        args, more = args[:args.index('--')], args[args.index('--') + 1:]
    named = [args[n + 1] for n, a in enumerate(args[:-1]) if a == '--with']
    rest = [a for n, a in enumerate(args) if a != '--with' and (n == 0 or args[n - 1] != '--with')]
    if rest == [] or rest == ['affected']:
        sys.exit(run_tests(named, rest == ['affected'], more))
    elif rest == ['failed'] and not named:
        sys.exit(run_failed(more))
    elif rest == ['list'] and not named:
        listing()
    elif rest[:1] == ['missed'] and len(rest) == 2 and not named:
        missed_here(rest[1])
    else:
        sys.exit(__doc__)
