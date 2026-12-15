"""req/shell/study/model-schema: the file the NoR Finder page saves (gt_actions.js document) is a model of the study's
schema, model.schema.json: the nodes there, each finder's finalist still standing and each added NoR, as a number, its
length line and its red rectangle; no filtered-out spot, no rejected node, no finder's doubt, and nothing a person did. It reads
back to itself, its shapes are what the scorer reads the file the page saved of the same model before as, and a run's
is the finder's own model of it (nor_finder.model). Under Node (nor_model_driver.mjs)."""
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
with open(os.path.join(STUDY, '..', '..', 'web', 'models', 'truth_actions.js'), encoding='utf-8') as f:
    SHELL_KEYS = json.loads(re.search(r'export const SHELL_KEYS = (\[[^\]]*\])', f.read()).group(1))


@pytest.fixture(scope='module')
def cases():
    r = run_driver(os.path.join(HERE, 'nor_model_driver.mjs'), timeout=60)
    return {c['name']: c for c in json.loads(r.stdout)}


def study_fields(doc):
    return {k: v for k, v in doc.items() if k not in SHELL_KEYS}


def test_every_saved_file_is_a_model_of_the_schema_with_no_candidate(cases):  # word-ban waived: a guard that the word is gone
    for name, c in cases.items():
        doc = study_fields(c['doc'])
        assert set(doc) <= set(SCHEMA['properties']), f'{name}: fields outside the schema: {sorted(set(doc) - set(SCHEMA["properties"]))}'
        jsonschema.validate(doc, SCHEMA)
        assert 'candidate' not in json.dumps(c['doc']).lower(), name  # word-ban waived: a guard that the word is gone
        assert c['doc']['image']['name'] == 'slide.tif', 'the image block is kept'


def test_a_saved_file_reads_back_to_itself(cases):
    for name, c in cases.items():
        assert c['same'], f'{name}: {c["doc"]} read back is {c["again"]}'


def test_its_shapes_are_what_the_scorer_reads_the_file_before_as(cases):
    for name, c in cases.items():
        assert [n[1:] for n in c['doc']['nodes']] == [n[1:] for n in scorer.read(c['before'])['nodes']], name


def test_a_runs_file_is_the_finders_model_of_its_answer(cases):
    c = cases['a run']
    answer = dict(cands=[dict(c, cx=c['x'], cy=c['y']) for c in c['output']['cands']])
    assert study_fields(c['doc']) == nor_finder.model(answer)['model']


def test_the_nodes_a_person_left_are_in_the_file_and_what_they_did_is_not(cases):
    c = cases['approved, rejected, added, edited and checked']
    nodes = {n[0]: n[1:] for n in c['doc']['nodes']}
    assert sorted(nodes) == [1, 2, 4, 6, 7], 'a rejected node and a spot filtered out are absent; an added one counts on from the run\'s'
    assert nodes[4][:4] == [23, 70, 37, 70], 'the length line the tagger moved stands over the finder\'s'
    assert nodes[6][4:] == [197, 98, 203, 102], 'the red rectangle: 6 long on the line, 4 across'
    assert set(study_fields(c['doc'])) == {'nodes'}, 'no verdict and no checked area'
    assert c['work'] == dict(approved=[1, 2, 7], checked=[dict(kind='missed', box=[0, 0, 200, 150])])


def test_a_number_is_never_given_twice(cases):
    assert [n[0] for n in cases['an added NoR deleted after a later one was added']['doc']['nodes']] == [1, 3, 6]
