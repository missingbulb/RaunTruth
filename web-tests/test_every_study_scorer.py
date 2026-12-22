"""req/checks/every-study: what must hold of any study's scorer, asked of every study by its id alone: the laws below on the
default version's own answer to the study's sample (every_study.py), and the study's own cases of an answer, a truth
and the counts they come to, each kept as data in its algorithm-tests/scorer_cases.json."""
import copy
import json
import os
import random

import pytest

from every_study import SHELL_KEYS, STUDIES, answered, study

EVERYWHERE = [[-1, -1], [10000, -1], [10000, 10000], [-1, 10000]]
COUNTS = ('tp', 'fp', 'fn')
each_study = pytest.mark.parametrize('i', STUDIES)


def found(i):
    """The study, the model its default version answers on the sample, and score(answer, truth, damaged) as counts."""
    s = study(i)
    m = answered(i, s.default)['model']
    assert len(s.ids(m)) >= 3, 'the sample is to hold three elements at least, for the laws to have something to ask'
    return s, m, lambda *a, **kw: [s.scorer.score(*a, **kw)[k] for k in COUNTS]


def near(counts):
    return pytest.approx(counts, abs=1e-6)


def falls(values):
    return all(a > b + 1e-6 for a, b in zip(values, values[1:]))


@each_study
def test_a_model_is_perfect_against_itself_and_nothing_against_nothing(i):
    s, m, score = found(i)
    none = s.without(m, *s.ids(m))
    whole = score(m, m)[0]
    assert whole > 0 and score(m, m) == near([whole, 0, 0])
    assert score(none, m) == near([0, 0, whole]) and score(m, none) == near([0, whole, 0]) and score(none, none) == near([0, 0, 0])


@each_study
def test_each_element_missed_and_each_invented_costs_more(i):
    s, m, score = found(i)
    fewer = [s.without(m, *s.ids(m)[:n]) for n in range(len(s.ids(m)) + 1)]
    missed, invented = [score(f, m) for f in fewer], [score(m, f) for f in fewer]
    # what stays may turn a little where what is taken out joined it: vessels meeting at a junction, say
    whole = missed[0][0]
    turn = 0.05 * whole
    for got, wrong, other in ((missed, 2, 1), (invented, 1, 2)):
        assert falls([c[0] for c in got]), got
        assert got[1][wrong] > 0 and got[-1][wrong] == near(whole), got
        assert all(b[wrong] > a[wrong] - turn for a, b in zip(got, got[1:])) and all(0 <= c[other] <= turn for c in got), got


@each_study
def test_the_order_either_model_lists_its_elements_in_changes_no_score(i):
    s, m, score = found(i)
    # an answer missing one and a truth missing another, so that the pairing has something to choose
    first, *_, last = s.ids(m)
    answer, truth = s.without(m, first), s.without(m, last)
    base = score(answer, truth)
    assert base[1] > 0 and base[2] > 0
    for seed in range(5):
        a, t = copy.deepcopy(answer), copy.deepcopy(truth)
        for n, model in enumerate((a, t)):
            for v in model.values():
                if isinstance(v, list):
                    random.Random(2 * seed + n).shuffle(v)
        assert score(a, t) == near(base), seed


@each_study
def test_an_element_given_twice_earns_nothing_and_costs(i):
    s, m, score = found(i)
    key, k = s.place(m, s.ids(m)[0])
    twice = dict(m, **{key: m[key] + [copy.deepcopy(m[key][k])]})
    once, got = score(m, m), score(twice, m)
    assert got[0] == pytest.approx(once[0], rel=1e-3) and got[1] > 0 and got[2] == near(0), got


@each_study
def test_the_shell_s_fields_and_a_person_s_work_change_no_score_and_nothing_scored_is_changed(i):
    s, m, score = found(i)
    held = dict(m, **{k: {'approved': s.ids(m), 'lines': [], 'snapshots': {}} for k in SHELL_KEYS if k not in m})
    answer = s.without(m, s.ids(m)[0])
    before = json.dumps([answer, held], sort_keys=True)
    assert score(answer, held) == score(answer, m) and score(held, answer) == score(m, answer)
    assert json.dumps([answer, held], sort_keys=True) == before
    # as a file gives it
    assert score(json.loads(json.dumps(answer)), json.loads(json.dumps(m))) == near(score(answer, m))


@each_study
def test_what_lies_in_a_damaged_area_is_left_out_on_both_sides(i):
    s, m, score = found(i)
    assert score(m, m, damaged=[EVERYWHERE]) == near([0, 0, 0])
    # the two halves share out the whole, an element on the line between them aside
    kept = [score(m, m, damaged=h)[0] for h in s.halves]
    whole = score(m, m)[0]
    assert all(0 <= k <= whole for k in kept) and 0 < sum(kept) <= whole + 1e-6
    told = 0
    for e in s.ids(m):
        less = s.without(m, e)
        for wrong, a, t in ((2, less, m), (1, m, less)):
            by_half = [score(a, t, damaged=h)[wrong] for h in s.halves]
            told += min(by_half) == near(0) and max(by_half) == pytest.approx(score(a, t)[wrong], rel=1e-3)
    assert told >= 2, 'an error in one half is to count when the other is damaged, and not when its own is'


def cases(i):
    path = os.path.join(study(i).dir, 'algorithm-tests', 'scorer_cases.json')
    if not os.path.exists(path):
        return {'cases': []}
    with open(path, encoding='utf-8') as f:
        return json.load(f)


CASES = [(i, c['name']) for i in STUDIES for c in cases(i)['cases']]


@pytest.mark.parametrize('i, name', CASES, ids=[f'{i}: {n}' for i, n in CASES])
def test_the_study_s_own_cases_come_to_their_counts(i, name):
    """A case is a name, an answer, a truth, the damaged areas if any, and what is expected of the scorer's result: its
    counts [tp, fp, fn], the truth's element each of the answer's pairs with, and any of its other fields. The file's `model` holds what each model has unless it says."""
    doc = cases(i)
    c = next(c for c in doc['cases'] if c['name'] == name)
    answer, truth = (dict(doc.get('model', {}), **c[k]) for k in ('answer', 'truth'))
    drop = lambda m: {k: v for k, v in m.items() if v is not None}
    r = study(i).scorer.score(drop(answer), drop(truth), damaged=c.get('damaged', ()))
    assert [r[k] for k in COUNTS] == near(c['counts'])
    if 'pairs' in c:
        assert [a['pair'] for a in r['answers']] == c['pairs']
    for k, v in c.get('fields', {}).items():
        assert r[k] == (near(v) if isinstance(v, (int, float)) else v), k
