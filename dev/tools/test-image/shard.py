"""The tests one runner of several runs (req/checks/ci-sets). groups.json names the areas of the test set by what they
cover and the files each holds, a file going to the first area naming it. RUNNERS runners share them: each area one,
then each runner left to the area whose runners carry the most CPU seconds each (cpu_costs.json); one of several is named `<area> i/n` and runs
its share of the area's files, the costliest file first to the least loaded part. GROUP names the runner; loaded with
pytest -p shard; with no GROUP, every test runs. Run from the repo root:

  python3 dev/tools/test-image/shard.py names     the runners' names, as JSON, for the workflow
  python3 dev/tools/test-image/shard.py paths     the folders the test set is collected from
  python3 dev/tools/test-image/shard.py workers   how many pytest-xdist workers a run starts
  python3 dev/tools/test-image/shard.py totals    each runner's CPU seconds, and its seconds on the clock at full cores

How it works: the timings come from CI's runs through gh api, run in a process; splitting the tests into groups by
those timings is plain code, which its tests call on drawn timings.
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
COSTS = os.path.join(HERE, 'cpu_costs.json')
# how many runners the test set aims at
RUNNERS = 7
SET = ('web-tests', 'studies', 'lab', 'dev/tools/test-image', '.claudinite/local/packs/nor-finder/tests')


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


def costs():
    """What each test last cost in CPU seconds, the shared part and every study's as one."""
    out = {}
    for part in by_study.read(COSTS).values():
        out.update(part)
    return out


def _weights(costs, gs):
    out = {g['name']: 0.0 for g in gs}
    for i, s in costs.items():
        if group_of(i, gs):
            out[group_of(i, gs)] += s
    return out


def runners(costs, gs, aim):
    """The runners' names: each area one runner, then each of the aim's runners left to the area whose runners carry
    the most each, an area of several named `<area> i/n`."""
    weights = _weights(costs, gs)
    n = {g['name']: 1 for g in gs}
    for _ in range(aim - len(gs)):
        top = max(gs, key=lambda g: weights[g['name']] / n[g['name']])['name']
        if not weights[top]:
            break
        n[top] += 1
    out = []
    for g in gs:
        k = n[g['name']]
        out += [g['name']] if k == 1 else [f'{g["name"]} {i}/{k}' for i in range(1, k + 1)]
    return out


def _runner(name, gs):
    """The area a runner's name names, and its part and parts (1, 1 for a whole area)."""
    areas = {g['name'] for g in gs}
    if name in areas:
        return name, 1, 1
    m = re.fullmatch(r'(.+) (\d+)/(\d+)', name)
    if not m or m.group(1) not in areas or not 1 <= int(m.group(2)) <= int(m.group(3)):
        sys.exit(f'no area or part of one is called {name}')
    return m.group(1), int(m.group(2)), int(m.group(3))


def _parts(files, costs, n):
    """files dealt to n parts, the costliest first, each to the least loaded part; by name where they weigh alike."""
    weight = {}
    for i, s in costs.items():
        f = i.split('::')[0]
        if f in files:
            weight[f] = weight.get(f, 0.0) + s
    load, out = [0.0] * n, {}
    for f in sorted(files, key=lambda f: (-weight.get(f, 0.0), f)):
        k = load.index(min(load))
        out[f] = k + 1
        load[k] += weight.get(f, 0.0)
    return out


def mine(ids, name, gs, costs=None):
    """The tests named ids that the runner called name runs."""
    area, part, parts = _runner(name, gs)
    here = [i for i in ids if group_of(i, gs) == area]
    if parts == 1:
        return here
    dealt = _parts(sorted({i.split('::')[0] for i in here}), costs or {}, parts)
    return [i for i in here if dealt[i.split('::')[0]] == part]


def unplaced(ids, gs):
    return [i for i in ids if group_of(i, gs) is None]


def totals(costs, gs, aim):
    """Each runner's CPU seconds, its tests' costs added."""
    return {name: round(sum(costs.get(i, 0.0) for i in mine(list(costs), name, gs, costs)), 1)
            for name in runners(costs, gs, aim)}


def gh(*args):
    # a newer gh refuses a job log's colour codes unless told to pass them; an older one knows no such flag
    helped = subprocess.run(['gh', 'api', '--help'], capture_output=True, text=True)
    passes = '--allow-escape-sequences' in helped.stdout + helped.stderr
    done = subprocess.run(['gh', 'api', *args, *(['--allow-escape-sequences'] if passes else [])], capture_output=True, text=True)
    if done.returncode:
        sys.exit(f'gh api {" ".join(args)}: {done.stderr.strip()}')
    return done.stdout


def names():
    return json.dumps(runners(costs(), groups(), RUNNERS))


def longest_first(ids, took):
    """ids reordered so the tests that took longest start first, and no worker is left running one alone at the end."""
    return sorted(ids, key=lambda i: -took.get(i, 0))


# the browser tests spend most of their time waiting on the page, so twice the cores keeps them busy
PER_CORE = 2


def workers():
    return PER_CORE * (os.cpu_count() or 1)


def pytest_collection_modifyitems(config, items):
    if os.environ.get('GROUP'):
        keep = set(mine([item.nodeid for item in items], os.environ['GROUP'], groups(), costs()))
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
    elif sys.argv[1:] == ['totals']:
        cores = os.cpu_count() or 1
        for name, s in totals(costs(), groups(), RUNNERS).items():
            print(f'{s:6.0f} CPU s  {s / cores:5.0f} s on {cores} cores  {name}')
    else:
        sys.exit(__doc__)
