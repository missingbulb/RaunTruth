"""The tests one runner of several runs (req/checks/ci-sets): GROUP names one of the groups in groups.json, each a part
of the test set by what it covers, and keeps the tests whose files it names, a file going to the first group naming
it. Loaded with pytest -p shard; with no GROUP, every test runs. A test marked alone runs only where ALONE is set, which
`run` sets for a second pass on one worker. Run from the repo root:

  python3 dev/tools/test-image/shard.py names     the groups' names, as JSON, for the workflow's runners
  python3 dev/tools/test-image/shard.py paths     the folders the test set is collected from
  python3 dev/tools/test-image/shard.py workers   how many pytest-xdist workers a run starts
  python3 dev/tools/test-image/shard.py run ARGS  pytest ARGS, then the tests marked alone on their own (-n 0)
  python3 dev/tools/test-image/shard.py totals    each group's time, by what each test last took (long_test_durations.json)
  python3 dev/tools/test-image/shard.py measure OWNER/REPO
                                                  long_test_durations.json from main's last green Full tests run (through gh)
  python3 dev/tools/test-image/shard.py check     exits 1 when a group runs more than 20% over the groups' average
"""
import fnmatch
import json
import os
import re
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
TOOK = os.path.join(HERE, 'long_test_durations.json')
GROUPS = os.path.join(HERE, 'groups.json')
# the Full tests job that prints every test's time
FULL_JOB = 'Every test on chromium'
# how far over the groups' average one may run before they are grouped again
OVER = 0.2
SET = ('web-tests', 'studies', 'lab', 'dev/tools/trick_pool', 'dev/tools/recipe_book', 'dev/tools/improvement', 'dev/tools/storage-migration', 'dev/tools/test-image', '.claudinite/local/packs/nor-finder/tests')


def groups():
    with open(GROUPS, encoding='utf-8') as f:
        return json.load(f)


def group_of(test, gs):
    path = test.split('::')[0]
    return next((g['name'] for g in gs if any(fnmatch.fnmatch(path, p) for p in g['files'])), None)


def mine(ids, name, gs):
    """The tests named ids that the group called name runs."""
    return [i for i in ids if group_of(i, gs) == name]


def unplaced(ids, gs):
    return [i for i in ids if group_of(i, gs) is None]


def totals(took, gs):
    out = {g['name']: 0.0 for g in gs}
    for i, s in took.items():
        if group_of(i, gs):
            out[group_of(i, gs)] += s
    return out


def uneven(totals):
    """The groups running more than OVER past the groups' average."""
    mean = sum(totals.values()) / len(totals)
    return [name for name, s in totals.items() if s > mean * (1 + OVER)]


def took_from_log(log):
    """What each test took, from a job log of a run with --durations=0, each line led by its timestamp."""
    import durations
    return durations.took(re.sub(r'^\S+Z ', '', line) for line in log.splitlines())


def gh(*args):
    # a newer gh refuses a job log's colour codes unless told to pass them; an older one knows no such flag
    helped = subprocess.run(['gh', 'api', '--help'], capture_output=True, text=True)
    passes = '--allow-escape-sequences' in helped.stdout + helped.stderr
    done = subprocess.run(['gh', 'api', *args, *(['--allow-escape-sequences'] if passes else [])], capture_output=True, text=True)
    if done.returncode:
        sys.exit(f'gh api {" ".join(args)}: {done.stderr.strip()}')
    return done.stdout


def full_run_log(repo):
    """main's last green Full tests run and its tests job's log, every line's timestamp taken off"""
    run = json.loads(gh(f'repos/{repo}/actions/workflows/tests-full.yml/runs?branch=main&event=push&status=success&per_page=1'))['workflow_runs'][0]
    jobs = json.loads(gh(f'repos/{repo}/actions/runs/{run["id"]}/jobs?per_page=100'))['jobs']
    job = next(j for j in jobs if j['name'] == FULL_JOB)
    log = gh(f'repos/{repo}/actions/jobs/{job["id"]}/logs')
    # pytest heads the list "slowest durations" only when it prints every test's, not the slowest N
    if ' slowest durations ' not in log:
        sys.exit(f'{run["html_url"]}: its tests job printed the slowest tests alone, not every test\'s time')
    return run, [re.sub(r'^\S+Z ', '', line) for line in log.splitlines()]


def measure(repo):
    """long_test_durations.json from the tests job of main's last green Full tests run, which prints every test's time."""
    import durations
    run, lines = full_run_log(repo)
    took = durations.took(lines)
    with open(TOOK, 'w', encoding='utf-8') as f:
        json.dump({i: round(s, 1) for i, s in sorted(took.items())}, f, indent=0, sort_keys=True)
    print(f'{len(took)} tests timed, from {run["html_url"]}')


def names():
    return json.dumps([g['name'] for g in groups()])


def longest_first(ids, took):
    """ids reordered so the tests that took longest start first, and no worker is left running one alone at the end."""
    return sorted(ids, key=lambda i: -took.get(i, 0))


# the browser tests spend most of their time waiting on the page, so twice the cores keeps them busy
PER_CORE = 2


def workers():
    return PER_CORE * (os.cpu_count() or 1)


def apart(items, alone):
    """The tests of one part of a run: those timed against a bound (marked alone) when alone, the rest otherwise."""
    return [i for i in items if bool(i.get_closest_marker('alone')) == alone]


def verdict(parallel, alone):
    """A run's exit code from its two parts', where 5 is pytest's for a part that held no test."""
    found = [c for c in (parallel, alone) if c != 5]
    return max(found) if found else 5


def run(args, env, cwd=None):
    """pytest with args, then its tests timed against a bound alone, on one worker, so nothing else shares the CPU."""
    first = subprocess.run(args, env=env, cwd=cwd).returncode
    alone = list(args)
    if '-n' in alone:
        alone[alone.index('-n') + 1] = '0'
    second = subprocess.run(alone, env={**env, 'ALONE': '1'}, cwd=cwd).returncode
    return verdict(first, second)


def pytest_collection_modifyitems(config, items):
    keep = apart(items, alone=bool(os.environ.get('ALONE')))
    if len(keep) < len(items):
        config.hook.pytest_deselected(items=[item for item in items if item not in keep])
        items[:] = keep
    if os.environ.get('GROUP'):
        keep = set(mine([item.nodeid for item in items], os.environ['GROUP'], groups()))
        config.hook.pytest_deselected(items=[item for item in items if item.nodeid not in keep])
        items[:] = [item for item in items if item.nodeid in keep]
    with open(TOOK, encoding='utf-8') as f:
        took = json.load(f)
    order = {i: n for n, i in enumerate(longest_first([item.nodeid for item in items], took))}
    items.sort(key=lambda item: order[item.nodeid])


if __name__ == '__main__':
    if sys.argv[1:] == ['names']:
        print(names())
    elif sys.argv[1:] == ['workers']:
        print(workers())
    elif sys.argv[1:] == ['paths']:
        print(' '.join(SET))
    elif sys.argv[1:] in (['totals'], ['check']):
        with open(TOOK, encoding='utf-8') as f:
            each = totals(json.load(f), groups())
        for name, s in each.items():
            print(f'{s:6.0f} s  {name}')
        over = uneven(each) if sys.argv[1] == 'check' else []
        if over:
            print('more than 20% over the average: ' + ', '.join(over))
            sys.exit(1)
    elif sys.argv[1:2] == ['measure'] and len(sys.argv) == 3:
        measure(sys.argv[2])
    elif sys.argv[1:2] == ['run']:
        sys.exit(run([sys.executable, '-m', 'pytest', *sys.argv[2:]], dict(os.environ)))
    else:
        sys.exit(__doc__)
