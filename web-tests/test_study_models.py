"""req/shell/study/model-schema and req/shell/study/scorer: every study that makes a model describes it in
model.schema.json and scores one model against another in scorer.py, both at the top of its folder. The schema's own
examples are models of it; each scores perfectly against itself, and the shell's fields change no score."""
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
def test_a_model_holds_no_candidates(d):
    assert 'candidate' not in json.dumps(schema(d)).lower(), 'a model lists what it found, not what it rejected'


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
