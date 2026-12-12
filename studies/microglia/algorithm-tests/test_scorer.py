"""req/microglia/algorithm/scored-by-place: a model's cells are paired one-to-one with the ground truth's by how near
their soma centres lie, within a soma radius; on hand-made models."""
import importlib.util
import os

import pytest

HERE = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location('scorer_microglia', os.path.join(HERE, '..', 'scorer.py'))
scorer = importlib.util.module_from_spec(spec)
spec.loader.exec_module(scorer)


def model(*cells, areas=None):
    out = dict(format='microglia-model/1', cells=[dict(dict(id=f'c{i}', x=x, y=y, checked=True), **kw) for i, (x, y, kw) in
                                                  enumerate((c if len(c) == 3 else (*c, {})) for c in cells)])
    if areas is not None:
        out['checked_areas'] = areas
    return out


def counts(answer, truth, **kw):
    r = scorer.score(answer, truth, **kw)
    return r['tp'], r['fp'], r['fn']


TRUTH = model((100, 100, {'r': 10}), (300, 100, {'r': 10}), (500, 500, {'r': 10}))


def test_a_cell_within_its_radius_is_found_and_one_just_past_it_is_not():
    assert counts(model((110, 100)), model((100, 100, {'r': 10}))) == (1, 0, 0)
    assert counts(model((110.5, 100)), model((100, 100, {'r': 10}))) == (0, 1, 1)


def test_a_truth_cell_with_no_radius_takes_the_median_measured():
    truth = model((100, 100), (300, 100, {'r': 6}), (500, 100, {'r': 8}))
    assert counts(model((107, 100), (300, 100), (500, 100)), truth) == (3, 0, 0)
    assert counts(model((107.5, 100), (300, 100), (500, 100)), truth) == (2, 1, 1)


def test_with_no_radius_anywhere_the_reach_is_a_soma_radius_at_the_studys_scale():
    assert scorer.score(model((100, 100)), model((100, 100)))['reach'] == scorer.FALLBACK_REACH


def test_two_answers_on_one_cell_pair_once_the_nearer_first():
    r = scorer.score(model((104, 100), (102, 100)), model((100, 100, {'r': 10})))
    assert (r['tp'], r['fp'], r['fn']) == (1, 1, 0)
    assert [a['pair'] for a in r['answers']] == [None, 'c0']


def test_the_order_of_either_list_changes_nothing():
    a = model((105, 100), (295, 104), (700, 700))
    b = dict(a, cells=a['cells'][::-1])
    t = dict(TRUTH, cells=TRUTH['cells'][::-1])
    assert counts(a, TRUTH) == counts(b, TRUTH) == counts(a, t) == (2, 1, 1)


def test_an_undecided_cell_counts_neither_way():
    truth = model((100, 100, {'r': 10, 'checked': False}), (300, 100, {'r': 10}))
    assert counts(model((100, 100), (300, 100)), truth) == (1, 0, 0)
    assert counts(model((300, 100)), truth) == (1, 0, 0)


def test_only_cells_inside_the_checked_areas_count():
    truth = dict(TRUTH, checked_areas=[[0, 0, 400, 200]])
    assert counts(model((100, 100), (900, 900)), truth) == (1, 0, 1)


def test_cells_in_a_damaged_area_are_left_out_on_both_sides():
    damaged = [[[250, 50], [350, 50], [350, 150], [250, 150]]]
    assert counts(model((100, 100), (300, 100), (500, 500)), TRUTH, damaged=damaged) == (2, 0, 0)
    assert counts(model((100, 100), (500, 500)), TRUTH, damaged=damaged) == (2, 0, 0)
    assert counts(model((100, 100), (310, 100)), TRUTH) == (2, 0, 1)


def test_an_empty_answer_misses_every_cell():
    assert counts(model(), TRUTH) == (0, 0, 3)
    assert counts(TRUTH, model()) == (0, 3, 0)


def box_mask(x0, y0, x1, y1):
    """An outline filling its whole box."""
    return dict(box=[x0, y0, x1, y1], runs=[0, (x1 - x0) * (y1 - y0)])


def test_paired_outlines_are_scored_by_their_overlap_and_not_in_the_counts():
    truth = model((100, 100, {'r': 10, 'mask': box_mask(90, 90, 110, 110)}))
    same = model((101, 100, {'mask': box_mask(90, 90, 110, 110)}))
    half = model((101, 100, {'mask': box_mask(90, 90, 100, 110)}))
    assert scorer.score(same, truth)['outline_iou'] == 1.0
    assert scorer.score(half, truth)['outline_iou'] == 0.5
    assert counts(half, truth) == counts(same, truth) == (1, 0, 0)


def test_cells_without_outlines_have_no_overlap():
    assert scorer.score(model((100, 100)), TRUTH)['outline_iou'] is None
