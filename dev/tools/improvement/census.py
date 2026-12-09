"""Counts what the algorithm-improvement process has built: the trick pool, the recipe book, the ImageJ
dictionary and its oracle, and the live list. A weekly run logs these to see what it gained."""
import collections, json, os, sys

import yaml

HERE = os.path.dirname(os.path.abspath(__file__))
TOOLS = os.path.dirname(HERE)


def _yaml(*parts):
    with open(os.path.join(TOOLS, *parts), encoding='utf-8') as f:
        return yaml.safe_load(f)


def census():
    pool = _yaml('trick_pool', 'pool.yaml')
    rows = _yaml('recipe_book', 'imagej_dictionary.yaml')
    with open(os.path.join(TOOLS, 'recipe_book', 'ij_oracle', 'fixtures', 'manifest.json'), encoding='utf-8') as f:
        oracle = json.load(f)
    frontier = _yaml('improvement', 'frontier.yaml')
    verified = collections.Counter(r['verified'] for r in rows)
    states = collections.Counter(i['state'] for i in frontier)
    readings = [r for e in pool for r in e.get('readings', [])]
    return {
        'pool_entries': len(pool),
        'pool_runnable': sum(1 for e in pool if e.get('runnable')),
        'pool_invoke_verified': sum(1 for e in pool if e['verified'] is True),
        'pool_readings': len(readings),
        'pool_studies_read': len({r['study'] for r in readings}),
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
