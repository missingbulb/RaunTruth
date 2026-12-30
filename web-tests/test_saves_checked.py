"""req/shell/drive/save-check: what each kind of save asks of Google Drive, and what it does where someone else saved the file at the
same moment (saves_checked_driver.mjs, under Node on the Drive fake)."""
import json
import os

import pytest

from drivers import run_driver

pytestmark = pytest.mark.full

HERE = os.path.dirname(os.path.abspath(__file__))
WRITE, LIST, OLDER = 'write write', 'read revisions', 'read revision'


@pytest.fixture(scope='module')
def got():
    r = run_driver(os.path.join(HERE, 'saves_checked_driver.mjs'), check=False)
    assert r.returncode == 0, r.stderr
    return json.loads(r.stdout)


@pytest.mark.parametrize('save', ['tag', 'lock', 'area'])
def test_a_save_no_one_else_met_is_its_write_alone(got, save):
    assert got[save] == {'kind': 'ok', 'calls': [WRITE]}


def test_a_version_moved_by_no_save_costs_one_look_at_drives_past_versions(got):
    assert got['falseAlarm'] == {'kind': 'ok', 'calls': [WRITE, LIST]}


def test_a_tag_that_met_anothers_save_is_made_again_on_it(got):
    assert got['clash'] == {'kind': 'ok', 'calls': [WRITE, LIST, OLDER, WRITE], 'image': ['four', 'one', 'three', 'two'], 'folder': ['theirs']}


@pytest.mark.parametrize('save', ['described', 'titled'])
def test_a_value_changed_by_another_as_the_save_went_out_is_theirs_and_the_person_told(got, save):
    assert (got[save]['kind'], got[save]['now']) == ('changed', 'theirs')
    assert WRITE not in got[save]['calls'][:3], 'the file is read before it is written'


def test_anothers_change_of_another_setting_stops_nothing(got):
    assert (got['apart']['kind'], got['apart']['now'], got['apart']['folders']) == ('ok', 'mine', True)


def test_a_model_is_read_then_written_whole_and_the_last_one_saved_wins(got):
    alone, crossed = got['model']['alone'], got['model']['crossed']
    assert alone['calls'][-1] == WRITE and alone['calls'].count(WRITE) == 1 and len(alone['calls']) > 1, alone
    assert crossed == alone, 'one saved in the same second changes nothing the save asks or says'
    assert got['model']['file'] == got['model']['sent'], 'the file is the model sent, with nothing of the other'
    assert 'mine' in str(got['model']['file']['history']) and 'theirs' not in str(got['model']['file']), 'its edit history is its own alone'


def test_a_file_made_anew_says_whether_another_was_saved_between(got):
    assert got['rebuilt'] == [False, True]
