"""req/checks/store-matrix: the store matrix on the page as it is: the census passes (dev/tools/build/store_census.py), its
document is the one committed, and every change of store_matrix.json names world intents and an explorer event the tests
have, or lists them as still to add."""
import collections
import json
import os
import re
import sys

import pytest

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, '..'))
sys.path.insert(0, os.path.join(ROOT, 'dev', 'tools', 'build'))
import store_census  # noqa: E402 - found in its folder, once that is on the path

pytestmark = pytest.mark.every_loop

# what a failure prints of each kind of thing missing: enough to start on
SHOWN = 6
# where a test says a change behind the page: the world's verbs and a device's, and the explorer's events
WORLD = os.path.join(HERE, 'world.mjs')
EXPLORER = os.path.join(HERE, 'explore', 'world.mjs')


@pytest.fixture(scope='module')
def census():
    return store_census.census(ROOT)


@pytest.fixture(scope='module')
def matrix():
    with open(os.path.join(ROOT, store_census.MATRIX), encoding='utf-8') as f:
        return json.load(f)


def compact(fails):
    """The fails said briefly: each rule's count and its first few, the escapes counted by file."""
    by = collections.defaultdict(list)
    for rule, what in fails:
        by[rule].append(what)
    out = []
    for rule, whats in by.items():
        if rule == 'escape':
            files = collections.Counter(w.split(':')[0] for w in whats)
            out.append(f'escape: {len(whats)} answers reached with no handler per outcome (orThrow, peek, answer) outside the layer: '
                       + ', '.join(f'{f} {n}' for f, n in sorted(files.items())))
            continue
        out.append(f'{rule}: {len(whats)}')
        out += [f'  {w}' for w in whats[:SHOWN]] + ([f'  and {len(whats) - SHOWN} more'] if len(whats) > SHOWN else [])
    return '\n'.join(out)


def test_every_cell_of_the_page_is_claimed_or_recorded_unsupported(census):
    fails = [f for f in census['fails'] if f[0] != 'doc']
    assert not fails, f'{census["summary"]}; python3 dev/tools/build/store_census.py lists each:\n{compact(fails)}'


def test_the_generated_document_is_the_one_the_census_writes(census):
    assert not [what for rule, what in census['fails'] if rule == 'doc'], 'python3 dev/tools/build/store_census.py --write'


def said_in(path, form):
    """The names a script declares in that form, a pattern with one group."""
    with open(path, encoding='utf-8') as f:
        return set(re.findall(form, store_census.code(f.read()), re.M))


@pytest.mark.parametrize('what, path, form', [
    # a verb of the world's or a device's: a method, or a name given one
    ('intents', WORLD, r'^\s*(?:async\s+)?(\w+)\s*(?:\(|:\s*(?:async\s*)?(?:\(|\w+\s*=>|folders\.))'),
    # an event of the explorer's world
    ('explorer', EXPLORER, r'^\s*(\w+):\s*\{\s*when:'),
])
def test_every_change_names_what_the_tests_have_or_lists_it_to_add(matrix, what, path, form):
    have, to_add = said_in(path, form), set(matrix['to_add'][what])
    assert len(have) >= 8, f'{len(have)} names read off {os.path.basename(path)}'
    named = {n for c in matrix['changes'].values() for n in ([c['explorer']] if what == 'explorer' else c['intents'])}
    assert len(named) >= len(matrix['changes'])
    missing = sorted(named - have - to_add)
    assert not missing, f'named by a change, neither in {os.path.relpath(path, ROOT)} nor under to_add.{what}: {missing}'
    stale = sorted(to_add & have) + sorted(to_add - named)
    assert not stale, f'under to_add.{what}, yet there already or named by no change: {stale}'
