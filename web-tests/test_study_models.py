"""req/shell/study/model-schema and req/shell/study/scorer: every study that makes a model describes it in
model.schema.json and scores one model against another in scorer.py, both at the top of its folder. The schema's own
examples are models of it; each scores perfectly against itself, and the shell's fields change no score. A model holds
no state, no probability and no work, and a run's output is its model with hints naming its elements.

How it works: each study's schema, examples and scorer run in process; one case globs the study's ground-truth
files and reads each as a model of the schema.
"""
import copy
import glob
import importlib.util
import json
import os
import re
import sys

import jsonschema
import pytest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'dev', 'tools', 'build'))
import build  # noqa: E402  (the site build, which reads each study's layout)

with open(os.path.join(HERE, '..', 'web', 'models', 'truth_actions.js'), encoding='utf-8') as f:
    SHELL_KEYS = json.loads(re.search(r'export const SHELL_KEYS = (\[[^\]]*\])', f.read()).group(1))
MODELLED = [d for d in build.study_dirs() if build.study_layout.read(d).get('python')]
ids = [os.path.basename(d) for d in MODELLED]


def schema(d):
    with open(os.path.join(d, 'model.schema.json'), encoding='utf-8') as f:
        return json.load(f)


def scorer(d):
    spec = importlib.util.spec_from_file_location(f'scorer_{os.path.basename(d)}', os.path.join(d, 'scorer.py'))
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


def with_shell_fields(doc):
    out = copy.deepcopy(doc)
    out.update(history={'lines': [['2026-12-07T00:00:00Z', 'x@example.com'], [0, 'run', 'above', None, None, None]], 'snapshots': {}}, tagger='x@example.com',
               created='2026-12-07T00:00:00Z', accepted=True, base={'anything': 1})
    return out


@pytest.mark.parametrize('d', MODELLED, ids=ids)
def test_the_schema_is_one_and_its_examples_are_models_of_it(d):
    s = schema(d)
    jsonschema.Draft202012Validator.check_schema(s)
    assert s.get('examples'), 'the schema gives at least one example model'
    for e in s['examples']:
        jsonschema.validate(e, s)
    named = set(s.get('properties', {})) & set(SHELL_KEYS)
    assert not named, f'the shell defines these fields once, and no study repeats them: {sorted(named)}'


@pytest.mark.parametrize('d', MODELLED, ids=ids)
def test_a_model_holds_only_what_was_found(d):
    assert 'candidate' not in json.dumps(schema(d)).lower(), 'a model lists what it found, not what it rejected'  # word-ban waived: the word it bans


# what a model holds of the algorithm's doubt or a person's work, none of which is a model's (req/shell/study/model-schema)
NOT_A_MODELS = {'state', 'proposed', 'confidence', 'checked', 'checked_areas', 'uncertain', 'hints', 'work'}
# the studies still holding some of them, each until its own step of the model-hints change
# (the model-hints design, its section 8: https://github.com/missingbulb/RaunTruth/tree/7ee04c078097932eb1b322531ac97a73453022e1/docs/future-directions/model-hints)
# takes them out; the tests' own study marks its model finished by a `checked` of its own, a stand-in for the shell's
STILL_TO_MOVE = {'teststudy': {'checked'}}


def property_names(node):
    """Every property name a schema defines, at any depth."""
    if isinstance(node, dict):
        out = set(node.get('properties', {})) if isinstance(node.get('properties'), dict) else set()
        return out.union(*(property_names(v) for v in node.values()))
    if isinstance(node, list):
        return set().union(*(property_names(v) for v in node))
    return set()


@pytest.mark.parametrize('d', MODELLED, ids=ids)
def test_a_model_holds_no_state_no_probability_and_no_work(d):
    held = property_names(schema(d)) & NOT_A_MODELS
    assert held == STILL_TO_MOVE.get(os.path.basename(d), set()), sorted(held)


@pytest.mark.parametrize('d', MODELLED, ids=ids)
def test_a_run_output_is_its_model_with_hints_naming_its_elements(d):
    """A study that names its elements' ids (its algorithm's `ids`) takes {model, hints}: every example model with a
    hint on each of its elements is a sound run output, and one naming an element it does not hold is not."""
    mod = build.study_layout.read(d)
    sys.path.insert(0, os.path.join(HERE, '..', 'lab'))
    import hints
    # a study's ids may import its own modules when called, so its paths stay on until the examples are read
    sys.path[:0] = [os.path.normpath(os.path.join(d, p)) for p in mod['python']['paths']]
    try:
        algorithm = importlib.import_module(mod['python']['entry'])
        for e in schema(d)['examples']:
            element_ids = list(algorithm.ids(e))
            assert element_ids and all(isinstance(i, str) for i in element_ids)
            assert hints.problems({'model': e, 'hints': {i: {'probability': .5} for i in element_ids}}, element_ids) == []
            assert hints.problems({'model': e, 'hints': {'no such element': {}}}, element_ids) != []
    finally:
        del sys.path[:len(mod['python']['paths'])]


@pytest.mark.parametrize('d', MODELLED, ids=ids)
def test_the_scorer_says_how_it_scores_and_a_model_scores_perfectly_against_itself(d):
    sc = scorer(d)
    assert isinstance(sc.SCORING, str) and sc.SCORING.strip()
    for e in schema(d)['examples']:
        r = sc.score(e, e)
        assert r['fp'] == 0 and r['fn'] == 0 and r['tp'] > 0, r


@pytest.mark.parametrize('d', MODELLED, ids=ids)
def test_the_shells_fields_change_no_score(d):
    sc = scorer(d)
    for e in schema(d)['examples']:
        assert sc.score(with_shell_fields(e), e) == sc.score(e, e) == sc.score(e, with_shell_fields(e))


@pytest.mark.parametrize('d', MODELLED, ids=ids)
def test_every_ground_truth_file_the_study_keeps_reads_as_a_model(d):
    """A file saved in a format before the schema, read by the scorer, is a model of it; the lab's provisional labels,
    which a scorer may take as they are, hold none of the keys a model must and are left as they are."""
    s, sc = schema(d), scorer(d)
    for path in glob.glob(os.path.join(d, 'lab', 'truth', '*.json')) + glob.glob(os.path.join(d, 'gt', '**', '*.json'), recursive=True):
        with open(path, encoding='utf-8') as f:
            raw = json.load(f)
        m = sc.read(copy.deepcopy(raw))
        named = s['properties'].get('format', {}).get('const')
        labels = m == raw and not set(s.get('required', [])) & set(m)
        if not labels and (named is None or m.get('format') == named):
            jsonschema.validate(m, s)
