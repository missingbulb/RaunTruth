"""req/shell/drive/save-check: what each kind of save asks of Google Drive, and what it does where someone else saved the file at the
same moment (saves_checked_driver.mjs, under Node on the Drive fake)."""
import json
import os

import pytest

from drivers import run_driver

pytestmark = pytest.mark.full

HERE = os.path.dirname(os.path.abspath(__file__))
# LIST: the look at a file's past versions, a question Drive carries in its batch request
WRITE, LIST, OLDER = 'write write', ('batch', 'read revisions'), 'read revision'


@pytest.fixture(scope='module')
def got():
    r = run_driver(os.path.join(HERE, 'saves_checked_driver.mjs'), check=False)
    assert r.returncode == 0, r.stderr
    return json.loads(r.stdout)


@pytest.mark.parametrize('save', ['tag', 'lock', 'area', 'titled'])
def test_a_save_no_one_else_met_is_its_write_alone(got, save):
    assert (got[save]['kind'], got[save]['calls']) == ('ok', [WRITE])


def test_a_version_moved_by_no_save_costs_one_look_at_drives_past_versions(got):
    assert got['falseAlarm'] == {'kind': 'ok', 'calls': [WRITE, *LIST]}


def test_a_tag_that_met_anothers_save_is_made_again_on_it(got):
    assert got['clash'] == {'kind': 'ok', 'calls': [WRITE, *LIST, OLDER, WRITE], 'image': ['four', 'one', 'three', 'two'], 'folder': ['theirs']}


@pytest.mark.parametrize('save,theirs', [('described', 'theirs'), ('staged', 'Analyze')])
def test_a_value_read_first_and_changed_by_another_as_the_save_went_out_is_theirs(got, save, theirs):
    assert (got[save]['kind'], got[save]['now']) == ('changed', theirs)
    assert WRITE not in got[save]['calls'][:3], 'the file is read before it is written'


def test_a_setting_that_met_anothers_change_of_another_one_is_made_again_beside_it(got):
    assert got['apart'] == {'kind': 'ok', 'calls': [WRITE, *LIST, OLDER, WRITE], 'now': ['mine', 'theirs']}


def test_a_setting_two_people_changed_at_once_stays_the_others_and_the_person_is_told(got):
    assert got['same'] == {'kind': 'changed', 'calls': [WRITE, *LIST, OLDER, WRITE], 'now': 'theirs'}


def test_a_list_two_people_changed_at_once_loses_neithers_change_unseen(got):
    assert (got['listed']['kind'], got['listed']['now']) == ('changed', ['#0000ff', '#ffffff'])


def test_a_setting_seen_newer_than_the_visits_copy_is_read_before_it_is_judged(got):
    assert (got['behind']['kind'], got['behind']['now']) == ('ok', 'mine')
    assert got['behind']['calls'][0] != WRITE and got['behind']['calls'].count(WRITE) == 1


def test_a_model_is_read_then_written_whole_and_the_last_one_saved_wins(got):
    alone, crossed = got['model']['alone'], got['model']['crossed']
    assert alone['calls'][-1] == WRITE and alone['calls'].count(WRITE) == 1 and len(alone['calls']) > 1, alone
    assert crossed == alone, 'one saved in the same second changes nothing the save asks or says'
    assert got['model']['file'] == got['model']['sent'], 'the file is the model sent, with nothing of the other'
    assert 'mine' in str(got['model']['file']['history']) and 'theirs' not in str(got['model']['file']), 'its edit history is its own alone'


def test_a_file_made_anew_says_whether_another_was_saved_between(got):
    assert got['rebuilt'] == [False, True]
