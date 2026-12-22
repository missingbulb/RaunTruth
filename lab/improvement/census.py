"""Counts what the algorithm-improvement process has built: the trick pool, the recipe book, the ImageJ
dictionary and its oracle, and the live list. A weekly run logs these to see what it gained. What is one study's -
its part of the live list, what each trick did on it - lives in that study's lab/ folder.

How it works: it lists the studies' and the lab's folders to count what each holds.
"""
import collections, json, os, sys

import yaml

HERE = os.path.dirname(os.path.abspath(__file__))
TOOLS = os.path.dirname(HERE)
STUDIES = os.path.join(TOOLS, '..', 'studies')


def _yaml(*parts):
    with open(os.path.join(TOOLS, *parts), encoding='utf-8') as f:
        return yaml.safe_load(f)


def _per_study(name):
    """{study: its lab/<name> list} for every study that keeps one."""
    out = {}
    for study in sorted(os.listdir(STUDIES)):
        f = os.path.join(STUDIES, study, 'lab', name)
        if os.path.exists(f):
            with open(f, encoding='utf-8') as fh:
                out[study] = yaml.safe_load(fh) or []
    return out


def frontier():
    """The live list: the shared items, then each study's."""
    return _yaml('improvement', 'frontier.yaml') + [i for items in _per_study('frontier.yaml').values() for i in items]


def census():
    pool = _yaml('trick_pool', 'pool.yaml')
    rows = _yaml('recipe_book', 'imagej_dictionary.yaml')
    with open(os.path.join(TOOLS, 'recipe_book', 'ij_oracle', 'fixtures', 'manifest.json'), encoding='utf-8') as f:
        oracle = json.load(f)
    live = frontier()
    verified = collections.Counter(r['verified'] for r in rows)
    states = collections.Counter(i['state'] for i in live)
    read = {s: r for s, r in _per_study('trick_readings.yaml').items() if r}
    return {
        'pool_entries': len(pool),
        'pool_runnable': sum(1 for e in pool if e.get('runnable')),
        'pool_invoke_verified': sum(1 for e in pool if e['verified'] is True),
        'pool_readings': sum(len(r) for r in read.values()),
        'pool_studies_read': len(read),
        'recipes': len(os.listdir(os.path.join(TOOLS, 'recipe_book', 'recipes'))),
        'dictionary_rows': len(rows),
        'dictionary_source': verified['source'],
        'dictionary_docs': verified['docs'],
        'dictionary_unverified': verified['unverified'],
        'oracle_cases': len(oracle['cases']),
        **{f'frontier_{s.replace("-", "_")}': states[s] for s in ('to-try', 'trying', 'tried', 'dropped')},
    }


if __name__ == '__main__':
    yaml.safe_dump(census(), sys.stdout, sort_keys=False)
