"""req/shelves/truth/task: the study's GT actions (web/ground-truth-tasks/gt_actions.js) on small hand-built books, and the colour of Edit History's ring against the photo's channels and what the page draws, run under Node.
req/shell/study/model-schema: the file the page writes is a model of model.schema.json, the same model the scorer reads and the algorithm's model() makes."""
import copy
import json
import os
import re
import sys

import jsonschema
import pytest

pytestmark = pytest.mark.full

HERE = os.path.dirname(os.path.abspath(__file__))
STUDY = os.path.dirname(HERE)
from drivers import run_driver

sys.path.insert(0, STUDY)
sys.path.insert(0, os.path.join(STUDY, 'algorithm'))
import scorer  # noqa: E402  (found once its folder is on the path)
import shelves  # noqa: E402  (found once its folder is on the path)

with open(os.path.join(STUDY, '..', '..', 'web', 'shared', 'truth_actions.js'), encoding='utf-8') as f:
    SHELL_KEYS = json.loads(re.search(r'export const SHELL_KEYS = (\[[^\]]*\])', f.read()).group(1))
with open(os.path.join(STUDY, 'model.schema.json'), encoding='utf-8') as f:
    SCHEMA = json.load(f)


def bare(doc):
    return {k: v for k, v in doc.items() if k not in SHELL_KEYS}


@pytest.fixture(scope='module')
def written():
    return json.loads(run_driver(os.path.join(HERE, 'gt_documents.mjs'), timeout=60).stdout)


@pytest.mark.parametrize('script', ['test_gt_actions.mjs', 'test_ring_colour.mjs'])
def test_gt_actions(script):
    r = run_driver(os.path.join(HERE, script), timeout=120, check=False)
    assert r.returncode == 0, r.stdout + r.stderr


def test_every_file_written_is_a_model_of_the_schema_and_nothing_else(written):
    docs = {**{k: r['doc'] for k, r in written['runs'].items()}, **{f'old {i}': o['doc'] for i, o in enumerate(written['old'])}}
    for name, doc in docs.items():
        jsonschema.validate(bare(doc), SCHEMA)
        assert set(bare(doc)) <= set(SCHEMA['properties']), name
        for b in doc['books']:
            assert set(b) <= set(SCHEMA['properties']['books']['items']['properties']), (name, b)


def test_a_file_read_back_writes_the_same_file(written):
    for name, r in written['runs'].items():
        assert r['again'] == r['doc'], name


def test_a_run_s_file_is_the_algorithm_s_model_of_its_answer(written):
    doc, model = bare(written['runs']['run']['doc']), shelves.model(copy.deepcopy(written['output']))
    def by_id(m):
        return dict(m, books=sorted(m['books'], key=lambda b: b['id']))
    assert by_id(doc) == by_id(model)


def test_a_file_of_before_the_schema_is_the_model_the_scorer_reads_it_as(written):
    for o in written['old']:
        if all('id' in b for b in o['file']['books']):
            assert bare(o['doc']) == scorer.read(bare(o['file']))
    right = [o['doc'] for o in written['old'] if any('id' not in b for b in o['file']['books'])]
    assert right and all(b['checked'] for d in right for b in d['books']), 'a file from before the ids lists the books marked right alone'
    assert all(d['none_missed'] for d in right), 'and was submitted only once none was missed'
