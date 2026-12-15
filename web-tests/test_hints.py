"""req/shell/study/model-schema: a run's output is {model, hints}, its hints' keys ids of the model's elements, each
probability between 0 and 1 and each reason text. The page (web/models/hints.js, under Node by hints_driver.mjs) and
the lab (lab/hints.py) find the same things wrong on the same outputs; the page keeps a wrong output's model alone."""
import json
import os
import sys

import pytest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'lab'))
import hints  # noqa: E402  (found once the lab is on the path)
from drivers import run_driver

pytestmark = pytest.mark.full

MODEL = {'nodes': [[1, 0, 0, 0], [2, 1, 1, 0], [3, 2, 2, 0]], 'links': [[1, 2], [2, 3]]}
IDS = ['1-2', '2-3']
CASES = {
    'sound': {'model': MODEL, 'hints': {'1-2': {'probability': 0.35, 'reason': 'faint'}, '2-3': {'probability': 1}}},
    'no hints': {'model': MODEL, 'hints': {}},
    'hints left out': {'model': MODEL},
    'a hint of no element': {'model': MODEL, 'hints': {'1-3': {'probability': 0.5}}},
    'a probability past 1': {'model': MODEL, 'hints': {'1-2': {'probability': 1.2}}},
    'a probability under 0': {'model': MODEL, 'hints': {'1-2': {'probability': -0.1}}},
    'a probability that is no number': {'model': MODEL, 'hints': {'1-2': {'probability': '0.4'}}},
    'a reason that is no text': {'model': MODEL, 'hints': {'1-2': {'reason': 3}}},
    'a state among the hints': {'model': MODEL, 'hints': {'1-2': {'state': 'waiting'}}},
    'no model': {'hints': {}},
}
SOUND = {'sound', 'no hints', 'hints left out'}


@pytest.fixture(scope='module')
def page():
    names = list(CASES)
    r = run_driver(os.path.join(HERE, 'hints_driver.mjs'), json.dumps([{'output': CASES[n], 'ids': IDS} for n in names]), check=False)
    assert r.returncode == 0, r.stdout + r.stderr
    return dict(zip(names, json.loads(r.stdout)))


@pytest.mark.parametrize('name', list(CASES))
def test_the_page_and_the_lab_find_the_same_things_wrong(page, name):
    found = hints.problems(CASES[name], IDS)
    assert page[name]['problems'] == found
    assert (not found) == (name in SOUND), found


@pytest.mark.parametrize('name', [n for n in CASES if n not in SOUND and n != 'no model'])
def test_a_wrong_output_keeps_its_model_and_loses_its_hints(page, name):
    assert page[name]['kept'] == {'model': MODEL}
    with pytest.raises(ValueError):
        hints.split(CASES[name], lambda m: IDS)


def test_a_sound_output_is_kept_as_it_came_and_splits_into_its_model_and_hints(page):
    assert page['sound']['kept'] == CASES['sound']
    assert hints.split(CASES['sound'], lambda m: IDS) == (MODEL, CASES['sound']['hints'])


def test_a_studys_plain_model_of_before_has_no_hints():
    assert hints.split(MODEL) == (MODEL, {})
