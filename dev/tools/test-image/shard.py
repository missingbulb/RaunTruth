"""The tests one runner of several runs (req/checks/ci-sets): GROUP names one of the groups in groups.json, each a part
of the test set by what it covers, and keeps the tests whose files it names, a file going to the first group naming
it. Loaded with pytest -p shard; with no GROUP, every test runs. Run from the repo root:

  python3 dev/tools/test-image/shard.py names     the groups' names, as JSON, for the workflow's runners
  python3 dev/tools/test-image/shard.py paths     the folders the test set is collected from
  python3 dev/tools/test-image/shard.py totals    each group's time, by what each test last took (durations.json)
"""
import fnmatch
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
TOOK = os.path.join(HERE, 'durations.json')
GROUPS = os.path.join(HERE, 'groups.json')
SET = ('web-tests', 'studies', 'lab', 'dev/tools/trick_pool', 'dev/tools/test-image', '.claudinite/local/packs/nor-finder/tests')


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


def names():
    return json.dumps([g['name'] for g in groups()])


def pytest_collection_modifyitems(config, items):
    if not os.environ.get('GROUP'):
        return
    keep = set(mine([item.nodeid for item in items], os.environ['GROUP'], groups()))
    config.hook.pytest_deselected(items=[item for item in items if item.nodeid not in keep])
    items[:] = [item for item in items if item.nodeid in keep]


if __name__ == '__main__':
    if sys.argv[1:] == ['names']:
        print(names())
    elif sys.argv[1:] == ['paths']:
        print(' '.join(SET))
    elif sys.argv[1:] == ['totals']:
        with open(TOOK, encoding='utf-8') as f:
            took = json.load(f)
        for name, s in totals(took, groups()).items():
            print(f'{s:6.0f} s  {name}')
    else:
        sys.exit(__doc__)
