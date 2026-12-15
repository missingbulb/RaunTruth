"""req/bbb/algorithm/scored-by-place: a model's vessels are paired one-to-one with the ground truth's by how near their
centres lie, within 2 µm across and 2 planes deep; on hand-made models."""
import importlib.util
import os

HERE = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location('scorer_bbb', os.path.join(HERE, '..', 'scorer.py'))
scorer = importlib.util.module_from_spec(spec)
spec.loader.exec_module(scorer)

UM = 0.2  # 2 µm is 10 pixels


def frag(i, x, y, z=5, vessel=True):
    return dict(id=f'f{i}', x=x, y=y, z=z, vessel=vessel)


def model(*fragments, added=()):
    return dict(format='bbb-model/2', um=UM, fragments=list(fragments), added=[dict(id=f'u{i + 1}', x=x, y=y) for i, (x, y) in enumerate(added)])


def counts(answer, truth, **kw):
    r = scorer.score(answer, truth, **kw)
    return r['tp'], r['fp'], r['fn']


def test_a_vessel_within_2_um_and_2_planes_is_found_and_one_past_either_is_not():
    truth = model(frag(1, 100, 100))
    assert counts(model(frag(1, 110, 100, z=7)), truth) == (1, 0, 0)
    assert counts(model(frag(1, 110.5, 100)), truth) == (0, 1, 1)
    assert counts(model(frag(1, 100, 100, z=7.5)), truth) == (0, 1, 1)


def test_a_fragment_the_truth_says_is_no_vessel_is_a_false_positive_and_none_said_is_no_miss():
    truth = model(frag(1, 100, 100, vessel=False), frag(2, 300, 300))
    assert counts(model(frag(1, 100, 100), frag(2, 300, 300)), truth) == (1, 1, 0)
    assert counts(model(frag(1, 100, 100, vessel=False), frag(2, 300, 300)), truth) == (1, 0, 0)


def test_every_truth_fragment_counts_by_its_vessel_and_no_history_is_read():
    truth = model(frag(1, 100, 100), frag(2, 300, 300, vessel=False))
    worked = dict(truth, work=dict(approved=[]), history=dict(lines=[], snapshots={}))
    assert counts(model(frag(1, 100, 100), frag(2, 300, 300)), truth) == counts(model(frag(1, 100, 100), frag(2, 300, 300)), worked) == (1, 1, 0)


def test_an_added_vessel_is_a_vessel_on_either_side_paired_across_whatever_its_plane():
    truth = model(added=[(200, 200)])
    assert counts(model(frag(1, 205, 200, z=20)), truth) == (1, 0, 0)
    assert counts(model(), truth) == (0, 0, 1)
    assert counts(model(added=[(200, 200)]), model(frag(1, 200, 200, z=3))) == (1, 0, 0)


def test_pairs_are_one_to_one_the_nearest_first():
    truth = model(frag(1, 100, 100), frag(2, 115, 100))
    assert counts(model(frag(1, 108, 100), frag(2, 116, 100)), truth) == (2, 0, 0)
    assert counts(model(frag(1, 108, 100)), truth) == (1, 0, 1)
    assert scorer.score(model(frag(1, 108, 100)), truth)['answers'][0]['pair'] == 'f2', 'the nearer of the two'


def test_the_whole_image_is_the_area_a_boxes_list_of_before_changes_nothing():
    truth = model(frag(1, 100, 100))
    assert counts(model(frag(1, 100, 100), frag(2, 400, 400)), truth) == (1, 1, 0)
    assert counts(model(frag(1, 100, 100), frag(2, 400, 400)), dict(truth, checked_areas=[[0, 0, 150, 150]])) == (1, 1, 0)


def test_the_damaged_areas_are_left_out_on_both_sides():
    truth = model(frag(1, 100, 100), frag(2, 300, 300))
    damaged = [[[250, 250], [350, 250], [350, 350], [250, 350]]]
    assert counts(model(frag(1, 100, 100)), truth, damaged=damaged) == (1, 0, 0)


def test_the_pixel_size_falls_back_to_the_studys_where_neither_model_gives_one():
    truth = {k: v for k, v in model(frag(1, 100, 100)).items() if k != 'um'}
    answer = {k: v for k, v in model(frag(1, 111, 100)).items() if k != 'um'}
    assert scorer.score(answer, truth)['um'] == scorer.FALLBACK_UM
    assert counts(answer, truth) == (1, 0, 0)
