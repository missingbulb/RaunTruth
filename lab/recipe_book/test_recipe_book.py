"""The recipe book is one closed vocabulary: every recipe step names an op the vocabulary holds, every op
links a trick or says its Python, every value comes from the taxonomy, every source is pinned and
licensed, no third-party code is copied in, and match.py ranks a recipe at the top against itself.

How it works: it globs the book's recipe files and checks each against the vocabulary and the taxonomy, and runs
match.py's command line in a process to rank a recipe against itself.
"""
import glob
import os
import re
import subprocess
import sys

import pytest
import yaml

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import match as M


def load(name):
    with open(os.path.join(HERE, name), encoding='utf-8') as f:
        return yaml.safe_load(f)


TAX = load('taxonomy.yaml')
OPS = load('ops.yaml')
DICT = load('imagej_dictionary.yaml')
SOURCES = load('sources.yaml')
POOL = yaml.safe_load(open(os.path.join(HERE, '..', 'trick_pool', 'pool.yaml'), encoding='utf-8'))
FILES = sorted(glob.glob(os.path.join(HERE, 'recipes', '*.yaml')))
RECIPES = [(os.path.basename(f)[:-5], r) for f in FILES for r in (yaml.safe_load(open(f, encoding='utf-8')) or [])]
OP_IDS = {o['id'] for o in OPS}
KEYS = {'id', 'name', 'problem_class', 'modality', 'assumptions', 'source', 'license', 'language', 'verified',
        'steps', 'unit', 'outputs', 'failure_modes', 'borrow', 'hooks'}
# a line of someone else's code rather than our paraphrase of it
CODE = re.compile(r'run\("|^\s*(import |from \S+ import |def |function |var |public |private )|;\s*$|\)\s*\{\s*$')


def test_the_book_holds_hundreds_of_recipes_over_most_classes_and_a_full_dictionary():
    assert len(RECIPES) >= 250, len(RECIPES)
    assert len({r['problem_class'] for _, r in RECIPES}) >= 20
    assert len(DICT) >= 150, len(DICT)


def test_recipe_ids_are_unique():
    ids = [r['id'] for _, r in RECIPES]
    assert len(ids) == len(set(ids)), sorted({i for i in ids if ids.count(i) > 1})


@pytest.mark.parametrize('src,r', RECIPES, ids=[r['id'] for _, r in RECIPES])
def test_each_recipe_is_complete_and_draws_on_the_closed_lists(src, r):
    assert KEYS <= set(r), KEYS - set(r)
    assert r['problem_class'] in TAX['problem_classes']
    assert set(r.get('also') or []) <= set(TAX['problem_classes'])
    assert set(r['modality']) <= set(TAX['modalities'])
    assert set(r['outputs']) <= set(TAX['outputs'])
    assert set(r['hooks']) <= set(TAX['hooks'])
    assert r['language'] in TAX['languages']
    assert r['verified'] in TAX['verified']
    for k in ('assumptions', 'failure_modes'):
        assert isinstance(r[k], list) and all(isinstance(x, str) for x in r[k]), (k, 'a line read as a mapping: quote it')
    assert isinstance(r['borrow'], str)
    assert str(r['source']).startswith('http')
    assert r['license']
    assert len(r['steps']) >= 2
    for s in r['steps']:
        assert s['op'] in OP_IDS, s['op']
        for k in ('as_written', 'note'):
            for line in str(s.get(k) or '').splitlines():
                assert not CODE.search(line), ('third-party code', s['op'], line)


def test_every_op_links_a_trick_or_says_its_python():
    tricks = {e['id'] for e in POOL}
    ids = [o['id'] for o in OPS]
    assert len(ids) == len(set(ids)), sorted({i for i in ids if ids.count(i) > 1})
    assert len(ids) >= len(tricks)
    for o in OPS:
        if 'trick' in o:
            assert o['trick'] in tricks, o['id']
        else:
            assert o['id'] not in tricks, f"{o['id']} shadows a trick without linking it"
            assert {'kind', 'does', 'python'} <= set(o), o['id']
            assert o['kind'] in TAX['op_kinds'], o['id']


def test_every_dictionary_entry_names_an_op_and_its_java_when_verified():
    seen = set()
    for d in DICT:
        assert {'ij_command', 'kind', 'op', 'python', 'verified'} <= set(d), d.get('ij_command')
        assert d['op'] in OP_IDS, (d['ij_command'], d['op'])
        key = (d['ij_command'], d.get('syntax'))
        assert key not in seen, key
        seen.add(key)
        assert d['verified'] in ('source', 'unverified'), (d['ij_command'], 'read the Java before adding a row')
        if d['verified'] == 'source':
            assert d.get('java_ref') and d.get('ij_version'), d['ij_command']


def test_only_a_trained_model_s_command_is_left_unverified():
    trained = {'learned-model', 'ilastik-headless'}
    assert [d['ij_command'] for d in DICT if d['verified'] == 'unverified' and d['op'] not in trained] == []


def test_every_recipe_file_is_a_pinned_licensed_source():
    rows = {s['id']: s for s in SOURCES}
    assert len(FILES) >= 40
    for f in FILES:
        sid = os.path.basename(f)[:-5]
        assert sid in rows, f'{sid} has no sources.yaml row'
        assert rows[sid].get('license') and str(rows[sid].get('url', '')).startswith('http'), sid
        assert rows[sid].get('commit'), sid


def test_a_recipe_ranks_at_the_top_against_its_own_steps():
    book = M.Book(HERE)
    sample = RECIPES[::max(1, len(RECIPES) // 25)]
    assert len(sample) >= 10
    for _, r in sample:
        ranked = book.rank([s['op'] for s in r['steps']], r['problem_class'])
        top = ranked[0][0]
        assert next(score for score, x in ranked if x['id'] == r['id']) == top, r['id']


def test_a_borrow_is_an_op_the_neighbour_has_and_ours_lacks():
    book = M.Book(HERE)
    _, r = next((s, r) for s, r in RECIPES
                 if len({x['op'] for x in r['steps']}) >= 3 and r['steps'][0]['op'] != r['steps'][1]['op']
                 and book.borrowable_op(r['steps'][1]['op']) and book.borrowable_op(r['steps'][2]['op'])
                 and r['steps'][1]['op'] not in [x['op'] for x in r['steps'][2:]])
    ops = [s['op'] for s in r['steps']]
    dropped = ops[1]
    mine = [o for o in ops if o != dropped]
    borrows = book.borrowable(mine, r)
    assert [b['ops'] for b in borrows] == [[dropped]]
    assert borrows[0]['after'] == ops[0]


def test_the_class_listing_names_only_its_class():
    out = M.Book(HERE).by_class('vessel-network')
    assert out
    assert all(r['problem_class'] == 'vessel-network' or 'vessel-network' in (r.get('also') or []) for r in out)


def test_the_cli_answers_a_class_and_a_pseudocode_file(tmp_path):
    p = tmp_path / 'pseudocode.yaml'
    p.write_text(yaml.safe_dump({'problem_class': 'vessel-network',
                                 'steps': [{'op': 'frangi-vesselness'}, {'op': 'hysteresis-threshold'}]}))
    run = lambda *a: subprocess.run([sys.executable, os.path.join(HERE, 'match.py'), *a],
                                    capture_output=True, text=True, check=True).stdout
    assert 'vessel-network' in run('--class', 'vessel-network', '--top', '3')
    assert 'borrow' in run('--pseudocode', str(p), '--top', '3').lower()


def fake_book(recipes):
    book = M.Book(HERE)
    book.recipes = recipes
    return book


def recipe(rid, ops, cls='vessel-network'):
    return {'id': rid, 'name': rid, 'problem_class': cls, 'verified': 'code', 'steps': [{'op': o} for o in ops]}


def test_a_shared_rare_op_outranks_shared_common_ops():
    common = ['gaussian-denoise', 'threshold-otsu', 'skeletonize']
    rs = [recipe(f'filler-{i}', common) for i in range(20)]
    rs += [recipe('shares-common', common + ['analyze-particles']), recipe('shares-rare', ['tensor-voting', 'h-maxima'])]
    ranked = fake_book(rs).rank(common + ['tensor-voting'], 'vessel-network')
    order = [r['id'] for _, r in ranked]
    assert order.index('shares-rare') < order.index('shares-common')


def test_consecutive_missing_ops_come_as_one_sub_chain_borrow():
    book = fake_book([])
    r = recipe('acme', ['gaussian-denoise', 'rolling-ball', 'clahe', 'threshold-otsu', 'skeletonize'])
    borrows = book.borrowable(['gaussian-denoise', 'threshold-otsu', 'skeletonize'], r)
    assert [b['ops'] for b in borrows] == [['rolling-ball', 'clahe']]
    assert (borrows[0]['after'], borrows[0]['before']) == ('gaussian-denoise', 'threshold-otsu')


def test_measurement_and_bookkeeping_ops_are_never_borrows():
    book = fake_book([])
    r = recipe('acme', ['gaussian-denoise', 'duplicate', 'threshold-otsu', 'measure-regions'])
    assert book.borrowable(['gaussian-denoise', 'threshold-otsu'], r) == []
    book.recipes = [r]
    assert book.tally(['gaussian-denoise'], 'vessel-network') == [('threshold-otsu', 1)]
