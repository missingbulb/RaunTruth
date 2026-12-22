"""req/checks/every-study: what must hold of any study's algorithm and scorer, asked of every study by its id alone, on the
sample image its states.json names (every_study.py). A case only one study needs stays in that study's own tests."""
import copy

import jsonschema
import numpy as np
import pytest

from every_study import STUDIES, VERSIONS, answered, levelled, study

import hints  # the lab's, on the path once every_study is imported

EVERYWHERE = [[-1, -1], [10000, -1], [10000, 10000], [-1, 10000]]
each_study = pytest.mark.parametrize('i', STUDIES)
each_version = pytest.mark.parametrize('i, version', VERSIONS, ids=[f'{i}-{v}' for i, v in VERSIONS])


def same(a, b):
    """Whether two answers or images hold the same, arrays compared whole."""
    if isinstance(a, np.ndarray) or isinstance(b, np.ndarray):
        return np.array_equal(a, b, equal_nan=np.asarray(a).dtype.kind == 'f')
    if isinstance(a, dict):
        return a.keys() == b.keys() and all(same(a[k], b[k]) for k in a)
    if isinstance(a, (list, tuple)):
        return len(a) == len(b) and all(map(same, a, b))
    return a == b


def test_the_studies_are_the_ones_the_site_holds():
    # a study that drops out of the sweep would pass every case below unseen
    assert len(STUDIES) >= 5 and len(VERSIONS) >= 19, (STUDIES, len(VERSIONS))


@each_study
def test_the_page_lists_exactly_the_versions_python_runs(i):
    s = study(i)
    assert [a['key'] for a in s.listed] == list(s.module.VERSIONS)
    assert sum(bool(a.get('default')) for a in s.listed) == 1


@each_version
def test_a_version_finds_what_the_sample_holds_and_answers_a_model_of_the_schema(i, version):
    s, out = study(i), answered(i, version)
    assert s.ids(out['model']), 'the sample holds something to find, and the version found nothing in it'
    jsonschema.validate(out['model'], s.schema)
    assert hints.problems(out, s.ids(out['model'])) == []


@each_version
def test_a_version_leaves_the_image_as_it_was_and_answers_the_same_again(i, version):
    s = study(i)
    image = copy.deepcopy(s.image)
    again = s.output(s.run(version, image))
    assert same(image, s.image), 'the image is kept in Python for the next run, and this one changed it'
    assert s.ids(again['model']) == s.ids(answered(i, version)['model'])


@each_version
def test_a_version_finds_nothing_where_there_is_nothing(i, version):
    s = study(i)
    try:
        out = s.output(s.run(version, levelled(s.image)))
    except ValueError as e:
        # a version may refuse an image with no signal, in words the page shows
        assert 'signal' in str(e), e
        return
    assert s.ids(out['model']) == []


@each_version
def test_a_version_leaves_the_damaged_areas_out(i, version):
    """An image damaged all over: nothing found in it, or, where the study keeps the areas in its model, the area there."""
    s = study(i)
    assert s.takes_damaged(version), 'the version never hears of the damaged areas'
    model = s.output(s.run(version, copy.deepcopy(s.image), damaged=[EVERYWHERE]))['model']
    kept = model.get('excluded') if 'excluded' in s.schema['properties'] else None
    assert s.ids(model) == [] or kept, f'{len(s.ids(model))} found in an image damaged all over'


@each_study
def test_the_scorer_counts_nothing_in_an_image_damaged_all_over(i):
    s = study(i)
    m = answered(i, s.default)['model']
    whole = s.scorer.score(m, m)
    assert whole['tp'] > 0
    r = s.scorer.score(m, m, damaged=[EVERYWHERE])
    assert (r['tp'], r['fp'], r['fn']) == pytest.approx((0, 0, 0), abs=1e-6), r


@each_study
def test_the_scorer_takes_an_element_off_and_an_element_too_many_for_what_they_are(i):
    s = study(i)
    m = answered(i, s.default)['model']
    for element in s.ids(m)[:3]:
        less = s.without(m, element)
        missed, invented = s.scorer.score(less, m), s.scorer.score(m, less)
        assert missed['fn'] > 0 and missed['fp'] == pytest.approx(0, abs=1e-6), (element, missed)
        assert invented['fp'] > 0 and invented['fn'] == pytest.approx(0, abs=1e-6), (element, invented)


@each_study
def test_the_order_a_model_lists_its_elements_in_changes_no_score(i):
    s = study(i)
    m = answered(i, s.default)['model']
    turned = {k: v[::-1] if isinstance(v, list) else v for k, v in m.items()}
    a, b = s.scorer.score(m, m), s.scorer.score(turned, m)
    assert [b[k] for k in ('tp', 'fp', 'fn')] == pytest.approx([a[k] for k in ('tp', 'fp', 'fn')], abs=1e-6)


# a study may say of a file what is left to do in it; one that does not has nothing to ask here
@pytest.mark.parametrize('i', [i for i in STUDIES if hasattr(study(i).module, 'undone')])
def test_a_model_nobody_has_worked_on_is_not_finished_ground_truth(i):
    s = study(i)
    assert s.module.undone(answered(i, s.default)['model'])
