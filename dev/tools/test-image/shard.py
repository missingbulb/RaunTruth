"""The tests one runner of several runs (req/checks/ci-sets): GROUP names one of the groups in groups.json, each a part
of the test set by what it covers, and keeps the tests whose files it names, a file going to the first group naming
it. Loaded with pytest -p shard; with no GROUP, every test runs. Run from the repo root:

  python3 dev/tools/test-image/shard.py names     the groups' names, as JSON, for the workflow's runners
  python3 dev/tools/test-image/shard.py paths     the folders the test set is collected from
  python3 dev/tools/test-image/shard.py workers   how many pytest-xdist workers a run starts
  python3 dev/tools/test-image/shard.py totals    each group's time, by what each test last took (long_test_durations.json)
  python3 dev/tools/test-image/shard.py check     exits 1 when a group runs more than 20% over the groups' average
"""
import fnmatch
import json
import os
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


def gh(*args):
    # a newer gh refuses a job log's colour codes unless told to pass them; an older one knows no such flag
    helped = subprocess.run(['gh', 'api', '--help'], capture_output=True, text=True)
    passes = '--allow-escape-sequences' in helped.stdout + helped.stderr
    done = subprocess.run(['gh', 'api', *args, *(['--allow-escape-sequences'] if passes else [])], capture_output=True, text=True)
    if done.returncode:
        sys.exit(f'gh api {" ".join(args)}: {done.stderr.strip()}')
    return done.stdout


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
    else:
        sys.exit(__doc__)
