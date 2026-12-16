"""The tests one runner of several runs (req/checks/ci-sets): GROUP names one of the groups in groups.json, each a part
of the test set by what it covers, and keeps the tests whose files it names, a file going to the first group naming
it. Loaded with pytest -p shard; with no GROUP, every test runs. Run from the repo root:

  python3 dev/tools/test-image/shard.py names     the groups' names, as JSON, for the workflow's runners
  python3 dev/tools/test-image/shard.py paths     the folders the test set is collected from
  python3 dev/tools/test-image/shard.py workers   how many pytest-xdist workers a run starts
  python3 dev/tools/test-image/shard.py totals    each group's time, by what each test last took (long_test_durations.json)
  python3 dev/tools/test-image/shard.py measure OWNER/REPO
                                                  long_test_durations.json from main's last nightly Tests run (through gh)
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
# how far over the groups' average one may run before they are grouped again
OVER = 0.2
SET = ('web-tests', 'studies', 'lab', 'dev/tools/trick_pool', 'dev/tools/recipe_book', 'dev/tools/improvement', 'dev/tools/test-image', '.claudinite/local/packs/nor-finder/tests')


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
    """main's last nightly Tests run whose every group passed, and its groups' logs, every line's timestamp taken off"""
    names = {g['name'] for g in groups()}
    runs = json.loads(gh(f'repos/{repo}/actions/workflows/tests.yml/runs?branch=main&event=schedule&status=completed&per_page=10'))['workflow_runs']
    for run in runs:
        jobs = [j for j in json.loads(gh(f'repos/{repo}/actions/runs/{run["id"]}/jobs?per_page=100'))['jobs'] if j['name'] in names]
        if {j['name'] for j in jobs} == names and all(j['conclusion'] == 'success' for j in jobs):
            break
    else:
        sys.exit(f'none of main\'s last {len(runs)} nightly Tests runs passed in every group')
    log = '\n'.join(gh(f'repos/{repo}/actions/jobs/{j["id"]}/logs') for j in jobs)
    # pytest heads the list "slowest durations" only when it prints every test's, not the slowest N
    if log.count(' slowest durations ') < len(names):
        sys.exit(f'{run["html_url"]}: a group printed the slowest tests alone, not every test\'s time')
    return run, [re.sub(r'^\S+Z ', '', line) for line in log.splitlines()]


def measure(repo):
    """long_test_durations.json from main's last nightly Tests run, whose groups print every test's time."""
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


def pytest_collection_modifyitems(config, items):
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
    else:
        sys.exit(__doc__)
