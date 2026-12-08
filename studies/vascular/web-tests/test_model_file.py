"""req/shell/study/model-schema: the file the Vascular page saves is a model of the study's schema, the one the Python side
makes of the same vessels (vessel_model.as_model, vascular.model), and it reads back to itself. model_file_driver.mjs
makes the files under Node, of a run's model and of models after a person's actions."""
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
with open(os.path.join(STUDY, '..', '..', 'web', 'shared', 'truth_actions.js'), encoding='utf-8') as f:
    SHELL_KEYS = json.loads(re.search(r'export const SHELL_KEYS = (\[[^\]]*\])', f.read()).group(1))


@pytest.fixture(scope='module')
def files():
    r = run_driver(os.path.join(HERE, 'model_file_driver.mjs'), timeout=120, check=False)
    assert r.returncode == 0, r.stdout + r.stderr
    return json.loads(r.stdout)


def study_part(doc):
    return {k: v for k, v in doc.items() if k not in SHELL_KEYS}


def strays(doc, schema=SCHEMA, at='file'):
    """The keys of doc, at any depth, that the schema names no place for."""
    if '$ref' in schema:
        schema = SCHEMA['$defs'][schema['$ref'].split('/')[-1]]
    props = dict(schema.get('properties', {}))
    for part in schema.get('allOf', []):
        props.update(SCHEMA['$defs'][part['$ref'].split('/')[-1]].get('properties', {}))
    out = []
    if isinstance(doc, dict):
        for k, v in doc.items():
            if k not in props:
                out.append(f'{at}.{k}')
            else:
                out += strays(v, props[k], f'{at}.{k}')
    elif isinstance(doc, list) and 'items' in schema:
        for i, v in enumerate(doc):
            out += strays(v, schema['items'], f'{at}[{i}]')
    return out


def test_every_file_is_a_model_of_the_schema_and_holds_nothing_else(files):
    for name, f in files.items():
        doc = study_part(f['file'])
        jsonschema.validate(doc, SCHEMA)
        assert strays(doc) == [], name


def test_a_file_reads_back_to_itself(files):
    for name, f in files.items():
        assert f['reloaded'] == f['file'], name
        assert f['reloadedFinal'] == f['final'], name


def test_the_file_is_the_model_python_makes_of_the_same_vessels(files):
    for name, f in files.items():
        assert study_part(f['file']) == vessel_model.as_model(copy.deepcopy(f['raw'])), name


def test_a_run_saved_as_it_came_is_the_model_of_the_run():
    """The page's file of a run nobody touched is vascular.model of the run's output, the shell's image block apart."""
    with open(os.path.join(HERE, 'fixtures', 'cd31_frontal_x20_r_1_slices1-12.vessels.json'), encoding='utf-8') as f:
        answer = json.load(f)
    r = run_driver(os.path.join(HERE, 'model_file_driver.mjs'), timeout=120, check=False)
    assert r.returncode == 0, r.stdout + r.stderr
    assert study_part(json.loads(r.stdout)['a real run']['file']) == vascular.model(answer)


def test_what_a_person_decided_is_in_the_file_and_what_is_undecided_or_declined_is_not(files):
    def edge(doc, a, b):
        return [e for e in doc['edges'] if {e['a'], e['b']} == {a, b}]
    run = files['run']['file']
    assert [e['checked'] for e in run['edges']] == [False] * 4, 'a confident vessel nobody judged is there, unchecked'
    assert not edge(run, 5, 6) and 5 not in [n['id'] for n in run['nodes']], 'a faint vessel nobody kept is a hint, not in the file'
    assert all(e['checked'] for e in edge(files['accept']['file'], 1, 2))
    assert not edge(files['reject']['file'], 2, 3), 'a vessel declined is in the history alone'
    assert edge(files['a faint vessel kept']['file'], 5, 6)[0]['checked']
    assert not edge(files['a faint vessel declined']['file'], 5, 6)
    assert [e['checked'] for e in files['add']['file']['edges'] if e['a'] == 4 or e['b'] == 4] == [False, True], 'a vessel a person drew is theirs'
    widths = [p.get('width') for e in files['width change']['file']['edges'] for p in e['via']] + [n.get('width') for n in files['width change']['file']['nodes']]
    assert sorted((w['how'], w['um']) for w in widths if w) == [('measured', 2.5), ('nudge', 3)], 'a can\'t tell is no width'
    assert files['area done']['file']['reviewed_regions'] == [{'x': [0, 50], 'y': [0, 50], 'z': [0, 3], 'on': '2026-11-17'}], \
        'an area done is a box checked completely; a Missed step alone is not'
    assert all(e['checked'] for e in files['area done']['file']['edges'] if e['a'] in (1, 2) and e['b'] in (1, 2, 4))
    assert files['junctions']['file']['checked_junctions'] == [2] and files['a junction told apart']['file'].get('checked_junctions', []) == []
    assert [g['x'] for g in files['an older three-step file']['file']['reviewed_regions']] == [[0, 50]], \
        'an area its three earlier steps all cover is done; a Missed box alone is not'
    assert files['all done']['final'] and files['all done']['reloadedFinal']
