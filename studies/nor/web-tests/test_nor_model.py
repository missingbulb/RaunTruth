"""req/shell/study/model-schema: the file the NoR Finder page saves (gt_actions.js document) is a model of the study's
schema, model.schema.json: the NoRs there, each finder's finalist still standing and each added NoR, checked once a
person approved it; no candidate, no rejected one, no finder's doubt. It reads back to itself, it is what the scorer
reads the file the page saved of the same model before the schema as, and a run's is the finder's own model of it
(nor_finder.model). Under Node (nor_model_driver.mjs)."""
import importlib.util
import json
import os
import re
import sys

import jsonschema
import pytest

pytestmark = pytest.mark.full

HERE = os.path.dirname(os.path.abspath(__file__))
STUDY = os.path.join(HERE, '..')
sys.path.insert(0, os.path.join(STUDY, 'algorithm'))
import nor_finder  # noqa: E402  (found once its folder is on the path)
from drivers import run_driver  # noqa: E402  (found once its folder is on the path)

_spec = importlib.util.spec_from_file_location('nor_scorer', os.path.join(STUDY, 'scorer.py'))
scorer = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(scorer)

with open(os.path.join(STUDY, 'model.schema.json'), encoding='utf-8') as f:
    SCHEMA = json.load(f)
with open(os.path.join(STUDY, '..', '..', 'web', 'shared', 'truth_actions.js'), encoding='utf-8') as f:
    SHELL_KEYS = json.loads(re.search(r'export const SHELL_KEYS = (\[[^\]]*\])', f.read()).group(1))


@pytest.fixture(scope='module')
def cases():
    r = run_driver(os.path.join(HERE, 'nor_model_driver.mjs'), timeout=60)
    return {c['name']: c for c in json.loads(r.stdout)}


def study_fields(doc):
    return {k: v for k, v in doc.items() if k not in SHELL_KEYS}


def test_every_saved_file_is_a_model_of_the_schema_with_no_candidate(cases):
    for name, c in cases.items():
        doc = study_fields(c['doc'])
        assert set(doc) <= set(SCHEMA['properties']), f'{name}: fields outside the schema: {sorted(set(doc) - set(SCHEMA["properties"]))}'
        jsonschema.validate(doc, SCHEMA)
        assert 'candidate' not in json.dumps(c['doc']).lower(), name
        assert c['doc']['image']['name'] == 'slide.tif', 'the image block is kept'


def test_a_saved_file_reads_back_to_itself(cases):
    for name, c in cases.items():
        assert c['same'], f'{name}: {c["doc"]} read back is {c["again"]}'


def test_it_is_what_the_scorer_reads_the_file_before_the_schema_as(cases):
    for name, c in cases.items():
        assert study_fields(c['doc']) == scorer.read(c['before']), name


def test_a_runs_file_is_the_finders_model_of_its_answer(cases):
    c = cases['a run']
    answer = dict(cands=[dict(c, cx=c['x'], cy=c['y']) for c in c['output']['cands']])
    assert study_fields(c['doc']) == nor_finder.model(answer)


def test_what_a_person_did_is_in_the_file(cases):
    nors = {n['id']: n for n in cases['approved, rejected, added, edited and checked']['doc']['nors']}
    assert sorted(nors) == ['c1', 'c2', 'c4', 'u1', 'u2'], 'a rejected candidate and one failed by a filter are absent'
    assert [nors[k]['checked'] for k in ('c1', 'c2', 'c4', 'u1', 'u2')] == [True, True, False, False, True]
    assert nors['c4']['lines']['length'] == [[23, 70], [37, 70]], 'the lines the tagger moved stand over the finder\'s'
    assert nors['u1']['lines']['red'] == [[197, 100], [203, 100]]
    assert cases['approved, rejected, added, edited and checked']['doc']['checked_areas'] == [[0, 0, 200, 150]]
