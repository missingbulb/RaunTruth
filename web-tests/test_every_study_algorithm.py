"""req/checks/every-study: what must hold of any study's algorithm, asked of every study by its id alone, on the
sample image its states.json names (every_study.py). A case only one study needs stays in that study's own tests."""
import ast
import copy
import glob
import importlib.metadata
import os
import re

import jsonschema
import numpy as np
import pytest

from every_study import NOTHING, SHELL_KEYS, STUDIES, VERSIONS, answered, left_half_noise, remade, study, unsaid

import fetch  # the lab's, on the path once every_study is imported
import hints

EVERYWHERE = [[-1, -1], [10000, -1], [10000, 10000], [-1, 10000]]
each_study = pytest.mark.parametrize('i', STUDIES)
# scope: a version's cases run one after another, so that one worker runs it on the sample once for them all
each_version = pytest.mark.parametrize('i, version', VERSIONS, ids=[f'{i}-{v}' for i, v in VERSIONS], scope='module')
LEAVING_OUT = [(i, v) for i, v in VERSIONS if not any(k.startswith('excluded') for k in study(i).schema['properties'])]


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
    assert len(STUDIES) >= 4 and len(VERSIONS) >= 16, (STUDIES, len(VERSIONS))


@each_study
def test_the_page_lists_exactly_the_versions_python_runs(i):
    s = study(i)
    assert [a['key'] for a in s.listed] == list(s.module.VERSIONS)
    assert sum(bool(a.get('default')) for a in s.listed) == 1
    for a in s.listed:
        # its steps an outline, which a paragraph may close
        steps = '\n'.join([a['about']] if isinstance(a['about'], str) else a['about']).split('\n\n')[0].splitlines()
        assert a['title'] and a['icon'] and steps and all(line.lstrip().startswith('- ') for line in steps), a['key']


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
    s, found = study(i), {}
    for what, make in NOTHING.items():
        try:
            found[what] = len(s.ids(s.output(s.run(version, remade(s.image, make)))['model']))
        except ValueError as e:
            # a version may refuse an image with no signal, in words the page shows
            assert 'signal' in str(e), (what, e)
            found[what] = 0
    assert found == dict.fromkeys(NOTHING, 0)


@each_version
def test_a_version_leaves_the_damaged_areas_out(i, version):
    """Nothing found in an image damaged all over, and less in one with either half damaged; or, where the study keeps the
    areas in its model, the area is there."""
    s = study(i)
    assert s.takes_damaged(version), 'the version never hears of the damaged areas'
    whole, keeps = answered(i, version)['model'], [k for k in s.schema['properties'] if k.startswith('excluded')]
    left_out = 0
    for area in [*s.halves, [EVERYWHERE]]:
        model = s.output(s.run(version, copy.deepcopy(s.image), damaged=area))['model']
        if keeps:
            assert any(len(model.get(k) or ()) > len(whole.get(k) or ()) for k in keeps), 'the area is not in the model'
            continue
        if area == [EVERYWHERE]:
            assert not s.ids(model), 'found in an image damaged all over'
        left_out += len(s.ids(model)) < len(s.ids(whole))
    assert keeps or left_out >= 2, 'the sample held nothing in the areas to leave out'


# a study that finds the whole image and keeps its areas in its model is not asked
@pytest.mark.parametrize('i, version', LEAVING_OUT, ids=[f'{i}-{v}' for i, v in LEAVING_OUT], scope='module')
def test_what_a_damaged_area_holds_changes_no_answer_outside_it(i, version):
    s = study(i)
    left, other = s.halves[0], remade(copy.deepcopy(s.image), left_half_noise)
    assert not same(other, s.image)
    told, again = (s.output(s.run(version, image, damaged=left)) for image in (copy.deepcopy(s.image), other))
    assert same(told, again)


@each_version
def test_a_model_names_each_element_once_and_holds_nothing_its_schema_does_not_say(i, version):
    s = study(i)
    m = answered(i, version)['model']
    names = s.ids(m)
    assert len(set(names)) == len(names) and all(isinstance(n, str) for n in names)
    assert sorted(unsaid({k: v for k, v in m.items() if k not in SHELL_KEYS}, s.schema)) == []


@each_study
def test_a_study_s_python_imports_only_what_the_page_installs(i):
    """Every import, at a module's top or inside a function: the run in Pyodide (test_study_imports.py) is of one
    version, and would not meet one inside another's."""
    s = study(i)
    py = s.manifest['python']
    norm = lambda n: re.sub(r'[-_.]+', '-', n).lower()
    named = {norm(p) for p in py['packages']} | {norm(re.split('==|-', w)[0]) for w in py.get('wheels', [])}
    owners, own, imported = importlib.metadata.packages_distributions(), set(), {}
    for folder in py['paths']:
        for f in glob.glob(os.path.join(s.dir, folder, '*.py')):
            own.add(os.path.basename(f)[:-3])
            with open(f, encoding='utf-8') as src:
                for n in ast.walk(ast.parse(src.read())):
                    if isinstance(n, ast.Import):
                        imported.update({a.name.split('.')[0]: f for a in n.names})
                    elif isinstance(n, ast.ImportFrom) and not n.level:
                        imported[n.module.split('.')[0]] = f
    assert {m: f for m, f in imported.items()
            if m not in own and m in owners and not {norm(d) for d in owners[m]} & named} == {}


@each_study
def test_the_numbers_the_page_shows_are_the_lab_s_of_these_versions_and_this_scorer(i):
    """The study's metrics file as `python3 lab/run.py <study> --write` writes it, nothing scored again here."""
    s = study(i)
    m, again = s.own(s.manifest['algorithms']['metrics']), f'python3 lab/run.py {i} --write'
    assert m['format'] == 'rauntruth-metrics/1'
    assert '\n'.join(m['scoring'] or ()) == s.scorer.SCORING, f'scored otherwise than the scorer says now: {again}'
    assert list(m['versions']) == list(s.module.VERSIONS), f'other versions than the page offers: {again}'
    assert all(len(im[k]) == 64 for im in m['images'] for k in ('image_sha256', 'truth_sha256'))
    settings, truths = getattr(s.module, 'SETTINGS', {}), {im['truth_sha256'] for im in m['images']}
    for v, r in m['versions'].items():
        assert sorted(r.get('settings', {})) == sorted(settings.get(v, {})), (v, again)
        assert r.get('note') == getattr(s.module, 'NOTES', {}).get(v), (v, again)
        assert set(r['truths']) == truths, (v, again)
        for c in [r, *r.get('settings', {}).values()]:
            # nothing measured is unknown, never a zero
            assert (c['precision'] is None) == (c['recall'] is None) == (not truths), v
            if truths:
                tp, fp, fn = c['tp'], c['fp'], c['fn']
                assert (c['precision'], c['recall']) == pytest.approx((tp / (tp + fp), tp / (tp + fn)), abs=1e-3), v


# a study with elements a person is to give a verdict names them; one whose file is whole without has nothing to ask here
@pytest.mark.parametrize('i', [i for i in STUDIES if hasattr(study(i).module, 'awaits')])
def test_a_file_is_ground_truth_once_every_element_has_its_verdict_and_the_whole_image_is_checked(i):
    """The model the default version answers, in a file whose history says what a person did, as the lab reads it."""
    s = study(i)
    m = answered(i, s.default)['model']
    names = s.module.awaits(m)
    assert len(names) >= 2 and {str(n) for n in names} <= set(s.ids(m))

    def undone(*did, size=(200, 100)):
        lines = [['2026-12-08T09:00:00Z', 'a@x'], *([1, *d] for d in did)]
        return fetch.undone(s.module, dict(format='rauntruth-model/2', image=dict(zip(('width', 'height'), size)), model=m, history=lines))
    yes, left, right = ['approve', list(names)], ['checked', 'missed', 0, 0, 120, 100], ['checked', 'missed', 100, 0, 200, 100]
    assert undone(yes, left, right) is None
    assert undone(*(['approve', n] for n in names), ['checked', 'missed', -5, -5, 205, 105]) is None
    for what, did in {
        'nothing was done': [],
        'the verdicts are missing': [left, right],
        'one verdict is missing': [['approve', names[1:]], left, right],
        'a verdict was taken back': [yes, ['unapprove', names[-1]], left, right],
        'half was not checked': [yes, left],
        'the check of a corner was taken back': [yes, left, right, ['unchecked', 'missed', 190, 90, 200, 100]],
        'it was checked for something else': [yes, ['checked', 'other', 0, 0, 200, 100]],
    }.items():
        assert undone(*did), what
    assert undone(yes, left, right, size=()), 'an image of no known size cannot be said to be checked'
