"""The tests one runner of several runs (req/checks/ci-sets): GROUP names one of the groups in groups.json, each a part
of the test set by what it covers, and keeps the tests whose files it names, a file going to the first group naming
it. Loaded with pytest -p shard; with no GROUP, every test runs. A test marked alone runs only where ALONE is set, which
`run` sets for a second pass on one worker where TIMED is set; a test marked reached runs, where REACHED is set, only if
the change reaches it (quick.py). Run from the repo root:

  python3 dev/tools/test-image/shard.py names     the groups' names, as JSON, for the workflow's runners
  python3 dev/tools/test-image/shard.py paths     the folders the test set is collected from
  python3 dev/tools/test-image/shard.py workers   how many pytest-xdist workers a run starts
  python3 dev/tools/test-image/shard.py run ARGS  pytest ARGS, then the tests marked alone on their own (-n 0)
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

import by_study

HERE = os.path.dirname(os.path.abspath(__file__))
TOOK = os.path.join(HERE, 'long_test_durations.json')
GROUPS = os.path.join(HERE, 'groups.json')
# how far over the groups' average one may run before they are grouped again
OVER = 0.2
SET = ('web-tests', 'studies', 'lab', 'dev/tools/trick_pool', 'dev/tools/recipe_book', 'dev/tools/improvement', 'dev/tools/test-image', '.claudinite/local/packs/nor-finder/tests')


def groups():
    """The shared groups, each with the files a study's own part adds to it; a study's file is matched first."""
    parts = by_study.read(GROUPS)
    gs = parts.pop(None)
    named = {g['name']: g for g in gs}
    for study, part in sorted(parts.items()):
        for g in part:
            if g['name'] not in named:
                sys.exit(f'studies/{study}/{by_study.FOLDER}/groups.json: no shared group is called {g["name"]}')
            named[g['name']].setdefault('first', []).extend(g['files'])
    return gs


def group_of(test, gs):
    path = test.split('::')[0]
    for key in ('first', 'files'):
        found = next((g['name'] for g in gs if any(fnmatch.fnmatch(path, p) for p in g.get(key, []))), None)
        if found:
            return found
    return None


def took():
    """What each test last took, the shared part and every study's as one."""
    out = {}
    for part in by_study.read(TOOK).values():
        out.update(part)
    return out


def _dump_took(part, path):
    with open(path, 'w', encoding='utf-8') as f:
        json.dump({i: round(s, 1) for i, s in sorted(part.items())}, f, indent=0, sort_keys=True)
        f.write('\n')


def write_took(each):
    """What each test took, a study's tests in that study's part."""
    by_study.write(TOOK, by_study.split(each, lambda i, _: by_study.owner(i)), _dump_took)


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
    write_took(took)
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


def reach_plan():
    """What the change reaches, for reaching: whether every test, the reached tests of the map, the changed test
    files and the tests the map names."""
    import quick
    import reads
    found = reads.load()
    reached = quick.reached_here(found)
    return {'all': reached['all'], 'tests': sorted(reached['tests']), 'test_files': sorted(reached['test_files']), 'mapped': sorted(found['tests'])}


def reaching(items, plan):
    """items but the tests marked reached that the change does not reach; one the map does not name, it cannot tell."""
    tests, files, mapped = set(plan['tests']), set(plan['test_files']), set(plan['mapped'])

    def reached(item):
        name = item.nodeid if item.nodeid in mapped else item.nodeid.split('[')[0]
        return plan['all'] or name not in mapped or name in tests or item.nodeid.split('::')[0] in files
    return [i for i in items if not i.get_closest_marker('reached') or reached(i)]


def run(args, env, cwd=None):
    """pytest with args, then, where TIMED is set, its tests timed against a bound alone, on one worker, so nothing
    else shares the CPU; where REACHED is set, each part told what the change reaches."""
    if env.get('REACHED'):
        path = os.path.join(cwd or '.', '.pytest_cache', 'reached.json')
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, 'w', encoding='utf-8') as f:
            json.dump(reach_plan(), f)
        env = {**env, 'REACHED_PLAN': os.path.abspath(path)}
    first = subprocess.run(args, env=env, cwd=cwd).returncode
    if not env.get('TIMED'):
        return first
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
    if os.environ.get('REACHED_PLAN'):
        with open(os.environ['REACHED_PLAN'], encoding='utf-8') as f:
            keep = reaching(items, json.load(f))
        if len(keep) < len(items):
            config.hook.pytest_deselected(items=[item for item in items if item not in keep])
            items[:] = keep
    if os.environ.get('GROUP'):
        keep = set(mine([item.nodeid for item in items], os.environ['GROUP'], groups()))
        config.hook.pytest_deselected(items=[item for item in items if item.nodeid not in keep])
        items[:] = [item for item in items if item.nodeid in keep]
    order = {i: n for n, i in enumerate(longest_first([item.nodeid for item in items], took()))}
    items.sort(key=lambda item: order[item.nodeid])


if __name__ == '__main__':
    if sys.argv[1:] == ['names']:
        print(names())
    elif sys.argv[1:] == ['workers']:
        print(workers())
    elif sys.argv[1:] == ['paths']:
        print(' '.join(SET))
    elif sys.argv[1:] in (['totals'], ['check']):
        each = totals(took(), groups())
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
