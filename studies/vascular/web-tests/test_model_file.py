"""req/shell/study/model-schema: the file the Vascular page saves is a model of the study's schema, the one the Python side
makes of the same vessels (vessel_model.as_model, vascular.model), and with the work its history says was done on it, it
reads back to itself. model_file_driver.mjs makes the files under Node, of a run's model and of models after a person's actions."""
import copy
import json
import os
import re
import sys

import jsonschema
import pytest

from drivers import run_driver

pytestmark = pytest.mark.full

HERE = os.path.dirname(os.path.abspath(__file__))
STUDY = os.path.join(HERE, '..')
sys.path.insert(0, os.path.join(STUDY, 'algorithm'))
import vascular  # noqa: E402  (found once its folder is on the path)
import vessel_model  # noqa: E402  (found once its folder is on the path)

with open(os.path.join(STUDY, 'model.schema.json'), encoding='utf-8') as f:
    SCHEMA = json.load(f)
with open(os.path.join(STUDY, '..', '..', 'web', 'models', 'truth_actions.js'), encoding='utf-8') as f:
    SHELL_KEYS = json.loads(re.search(r'export const SHELL_KEYS = (\[[^\]]*\])', f.read()).group(1))


@pytest.fixture(scope='module')
def files():
    r = run_driver(os.path.join(HERE, 'model_file_driver.mjs'), timeout=120, check=False)
    assert r.returncode == 0, r.stdout + r.stderr
    return json.loads(r.stdout)


def study_part(doc):
    return {k: v for k, v in doc.items() if k not in SHELL_KEYS}


def strays(doc):
    """The keys of the model that the schema names no place for."""
    return [k for k in doc if k not in SCHEMA['properties']]


def thousandths(doc):
    return all(round(v * 1000) == pytest.approx(v * 1000, abs=1e-6) for n in doc['nodes'] for v in n[1:])


def test_every_file_is_a_model_of_the_schema_and_holds_nothing_else(files):
    for name, f in files.items():
        doc = study_part(f['file'])
        jsonschema.validate(doc, SCHEMA)
        assert strays(doc) == [], name
        assert thousandths(doc), name
        ids = [n[0] for n in doc['nodes']]
        assert len(set(ids)) == len(ids) and all(k in ids for l in doc['links'] for k in l[:2]), name


def test_a_file_reads_back_to_itself(files):
    for name, f in files.items():
        assert f['reloaded'] == f['file'], name
        assert f['reloadedWork'] == f['work'], name
        assert f['reloadedFinal'] == f['final'], name


def test_the_file_is_the_model_python_makes_of_the_same_vessels(files):
    def unordered(doc):
        return dict(doc, nodes=sorted(doc['nodes']), links=sorted(sorted(l[:2]) + l[2:] for l in doc['links']))
    for name, f in files.items():
        made = vessel_model.as_model(copy.deepcopy(f['raw']))['model']
        # a real run's model is the same list; where the page joins a run's edges into one (the small run's two meeting
        # at a point of nothing else) or after a person's edits, the page keeps each point where it was, and the model
        # written whole, which Python reads here, lists a vessel's ends before its curve
        assert (f['file'] == made) if name == 'a real run' else (unordered(f['file']) == unordered(made)), name


def test_a_run_saved_as_it_came_is_the_model_of_the_run():
    """The page's file of a run nobody touched is vascular.model of the run's output."""
    with open(os.path.join(HERE, 'fixtures', 'cd31_frontal_x20_r_1_slices1-12.vessels.json'), encoding='utf-8') as f:
        answer = json.load(f)
    r = run_driver(os.path.join(HERE, 'model_file_driver.mjs'), timeout=120, check=False)
    assert r.returncode == 0, r.stdout + r.stderr
    assert json.loads(r.stdout)['a real run']['file'] == vascular.model(answer)['model']


def test_what_a_person_decided_is_the_work_on_the_model_and_what_is_undecided_or_declined_is_not_in_the_file(files):
    def link(name, a, b):
        return [l for l in files[name]['file']['links'] if {l[0], l[1]} == {a, b}]

    def approved(name):
        return files[name]['work']['approved']
    run = files['run']
    assert len(run['file']['links']) == 5 and run['work'] == {'approved': [], 'checked': []}, 'a confident vessel nobody judged is there, nobody\'s'
    assert not link('run', 5, 10) and 5 not in [n[0] for n in run['file']['nodes']], 'a faint vessel nobody kept is a hint, not in the file'
    assert approved('accept') == [[1, 9], [9, 2]] and files['accept']['file'] == run['file'], 'a vessel accepted is the same model'
    assert not link('reject', 2, 3), 'a vessel declined is in the history alone'
    assert link('a faint vessel kept', 5, 10) == [[5, 10]] and [5, 10] in approved('a faint vessel kept')
    assert not link('a faint vessel declined', 5, 10)
    assert link('add', 4, 11) and approved('add') == [[4, 11]], 'a vessel a person drew is theirs'
    widths = {n[0]: n[4] for n in files['width change']['file']['nodes']}
    assert (widths[3], widths[8], widths[9]) == (3, 2.5, 4), 'a can\'t tell leaves the algorithm\'s width'
    assert files['width change']['work']['widths'] == [[3, 'nudge'], [8, 'measured'], [9, 'unclear']]
    assert files['area done']['work']['checked'] == [{'kind': 'missed', 'box': [0, 0, 0, 50, 50, 3], 'area': 0}, {'kind': 'area', 'box': [0, 0, 0, 50, 50, 3], 'area': 0},
                                                      {'kind': 'missed', 'box': [50, 50, 0, 100, 100, 3], 'area': 3}]
    assert approved('junctions') == [2] and 'unclear' not in files['junctions']['work']
    assert files['a junction told apart']['work'] == {'approved': [], 'checked': [], 'unclear': [2]}
    assert not files['an older three-step file']['final'], 'its last area was looked over for missed vessels alone'
    assert files['all done']['final'] and files['all done']['reloadedFinal']
