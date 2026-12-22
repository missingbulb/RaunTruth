"""req/checks/every-study: what must hold of any study's ground-truth actions (its web/model/gt_actions.js) under the shell's
action log, asked of every study by its id alone, under Node (every_study_actions_driver.mjs): by the shell's own actions on the model
its default version answers to its sample, and by the study's own, kept as data in its web-tests/actions.json (a run's
output and the actions done on it, one after another)."""
import functools
import json
import os
import tempfile

import jsonschema
import pytest

from drivers import run_driver
from every_study import SHELL_KEYS, STUDIES, answered, study, unsaid

HERE = os.path.dirname(os.path.abspath(__file__))
pytestmark = pytest.mark.full
each_study = pytest.mark.parametrize('i', STUDIES)


@functools.cache
def both(i):
    s = study(i)
    model = answered(i, s.default)['model']
    height, width = s.size
    asked = dict(model=model, ids=s.ids(model), image=dict(width=width, height=height, um_per_px=s.um))
    with tempfile.TemporaryDirectory() as tmp:
        path = os.path.join(tmp, 'asked.json')
        with open(path, 'w', encoding='utf-8') as f:
            json.dump(asked, f)
        r = run_driver(os.path.join(HERE, 'every_study_actions_driver.mjs'), os.path.join(s.dir, 'web', 'model', 'gt_actions.js'), path,
                       os.path.join(s.dir, 'web-tests', 'actions.json'))
    return json.loads(r.stdout)


def did(i):
    return both(i)['approved']


def walked(i):
    return both(i)['walked']


def in_words(said):
    return [t for t in said if not (isinstance(t, str) and t.strip()) or any(w in t for w in ('NaN', 'undefined', 'null', '[object'))] == []


@each_study
def test_the_file_the_page_saves_is_the_model_the_algorithm_made(i):
    s = study(i)
    model = answered(i, s.default)['model']
    assert did(i)['saved'] == {k: v for k, v in json.loads(json.dumps(model)).items() if k not in SHELL_KEYS}
    assert did(i)['ids'] == s.ids(model), 'the page and Python name the elements alike'


@each_study
def test_a_file_reads_back_with_the_work_done_on_it(i):
    assert did(i)['readsBack'] == [True, True, True]


@each_study
def test_a_verdict_is_the_history_s_and_never_the_file_s(i):
    d = did(i)
    assert d['started']['work'] == {'approved': [], 'checked': []}
    assert d['approve']['skipped'] is None and len(d['approve']['work']['approved']) == 1
    assert d['approve']['again'], 'a verdict given twice is no second action'
    assert d['unapprove'] == {'skipped': None, 'work': d['started']['work']}
    assert d['allApproved']['count'] == len(d['ids'])
    assert d['fileUnchanged'] and d['fileAlone'] == d['started']['work'], 'the file alone says nothing a person did'


@each_study
def test_an_action_on_an_element_that_is_not_there_or_of_no_known_kind_is_skipped_with_a_reason(i):
    assert all(isinstance(r, str) and r for r in did(i)['stray']), did(i)['stray']


@each_study
def test_a_model_is_final_once_all_of_it_has_its_verdict_and_the_image_was_looked_over(i):
    d = did(i)
    assert (d['started']['final'], d['started']['progress']) == (False, 0)
    assert not d['allApproved']['final'] and d['allApproved']['progress'] < 1, 'nobody looked for missed ones yet'
    assert d['finished']['final'] and d['finished']['progress'] == 1 and d['finished']['checked']


@each_study
def test_undo_goes_back_to_the_start_and_redo_to_the_end(i):
    assert did(i)['undone'] and did(i)['redone']


@each_study
def test_the_history_in_the_file_replays_to_the_file(i):
    assert did(i)['history'] == 'verified' and did(i)['workFromHistory']


@each_study
def test_every_action_says_what_it_did_and_where(i):
    d = did(i)
    assert in_words(d['described']), d['described']
    height, width = study(i).size
    for x0, y0, x1, y1, *_ in d['where']:
        # an element at the edge may have a little room about it
        assert x0 < x1 and y0 < y1 and -20 <= x0 and -20 <= y0 and x1 <= width + 20 and y1 <= height + 20


@each_study
def test_every_action_of_the_study_is_taken_and_changes_the_file_or_the_work_done_on_it(i):
    d = walked(i)
    assert [(s['type'], s['skipped']) for s in d['steps'] if s['skipped'] or not s['changed']] == []
    assert [s['type'] for s in d['steps'] if not s['again']] == [], 'done again it is skipped where it changes nothing'
    assert set(d['columns']) <= {s['as'] for s in d['steps']}, 'a kind of action its history names is in none of its actions.json'


@each_study
def test_an_action_whose_element_is_gone_is_skipped_with_a_reason(i):
    said = walked(i)['onNothing']
    assert all(said) and sum(isinstance(r, str) for r in said) >= len(said) / 3, said


@each_study
def test_after_every_action_the_file_is_a_model_of_the_schema_and_reads_back(i):
    schema = study(i).schema
    for s in walked(i)['steps']:
        jsonschema.validate(s['doc'], schema)
        assert sorted(unsaid({k: v for k, v in s['doc'].items() if k not in SHELL_KEYS}, schema)) == [], s['type']
        assert s['readsBack'], s['type']


@each_study
def test_every_action_is_undone_and_redone_step_by_step(i):
    d = walked(i)
    assert len(d['back']) == len(d['steps']) and all(d['back']) and all(d['forth'])


@each_study
def test_the_history_of_every_action_reads_back_and_replays_to_the_file(i):
    d = walked(i)
    assert d['readAgain'] and all(s['saidOnce'] for s in d['steps']), 'an action recorded is itself'
    assert d['history'] == 'verified' and d['workFromHistory']


@each_study
def test_every_action_reads_in_words_and_says_where_it_was(i):
    d = walked(i)
    for s in d['steps']:
        assert in_words([s['says'], s['saysOfThree']]) and s['says'] != s['saysOfThree'] and s['says'] != s['type'], s
        if s['where']:
            x0, y0, x1, y1, *_ = s['where']
            assert x0 < x1 and y0 < y1 and x1 > 0 and y1 > 0 and x0 < d['size'][0] and y0 < d['size'][1], s
