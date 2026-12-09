"""req/shell/extractions/file, req/shell/extractions/save, req/shell/extractions/list, req/shell/extractions/outsiders, req/shell/data/folder (Needs GT),
req/shell/extractions/model, req/shell/extractions/layout, req/shell/extractions/save-safe, req/shell/batch (its model):
the study's extractions folder (web/shared/truth_folders.js, under Node by truth_folders_driver.mjs against an in-memory Drive). The
in-memory Drive stands in for Google's, so these cases cannot catch Drive refusing a write the page sends; the page tests against
the stand-in Drive do."""
import json
import os

import pytest

pytestmark = pytest.mark.full
HERE = os.path.dirname(os.path.abspath(__file__))
from drivers import run_driver


@pytest.fixture(scope='module')
def out():
    r = run_driver(os.path.join(HERE, 'truth_folders_driver.mjs'), timeout=60, check=False)
    assert r.returncode == 0, r.stderr
    return json.loads(r.stdout)


def test_an_image_has_a_subfolder_and_a_person_a_file(out):
    # the image's stem with its SHA's first 8 hex; the first 16 hex of the SHA-256 of the person's lower-cased email, so a
    # listing of the link-shared folder names no one
    assert out['names'] == {'sub': 'slide3_s2__a1b2c3d4', 'model': 'slide3_s2_model.json', 'file': 'x_f0ef16d2c36001ad.json'}


def test_a_study_names_one_extractions_folder_never_a_guess(out):
    assert out['folder'] == {'named': 'EXTRACTIONS01', 'none': None, 'unset': None}


def test_a_listing_passes_over_what_is_no_extraction_and_reads_a_runs_name(out):
    listing = out['listing']
    assert listing['names'] == ['x_8ec849bf2a1b1af2.json', 'run_find_nodes__0.11121.154+ab12.json']
    assert listing['run'] == {'algorithm': 'find_nodes', 'version': '0.11121.154+ab12'} and listing['by'] == '8ec849bf2a1b1af2'
    assert listing['other'] == []


def test_a_file_of_the_older_name_is_that_persons_until_they_have_an_x_file(out):
    # req/shell/extractions/list: gt_<email>.json, saved before x_ names, is read as the person whose email it holds
    o = out['older']
    assert o['alone'] == [['gt_Old@X.org.json', o['key']]]
    x = 'x_' + o['key'] + '.json'
    assert o['both'] == [x] and o['inSub'] == [x]


def test_the_list_is_mine_then_the_locked_one_then_others_and_names_no_one(out):
    # who made another's shows once it is opened, from the file itself; the list has only its name's hash
    assert out['list']['member'] == [['Yours', 'mine', False], ['by hand', 'marked', True], ['count 1.2', 'other', False],
                                     ['by hand', 'other', False], ['count 1.3', 'other', False]]
    assert '@' not in out['list']['memberNames']
    assert out['list']['mineMarked'] == [['Yours', 'mine', True]]


def test_someone_who_is_not_a_member_is_listed_only_the_locked_one_with_no_persons_name(out):
    marked = [['by hand', 'marked', True]]
    assert out['list']['outsider'] == marked
    # someone signed in who is not a member is listed their own file too, and nobody else's unlocked one
    assert out['list']['signedInNonMember'] == [['Yours', 'mine', False]] + marked
    assert '@' not in out['list']['outsiderNames'] and 'lab.org' not in out['list']['outsiderNames']
    # a mark that names no file the image holds lists nothing
    assert out['list']['staleMark'] == []
    # req/shell/extractions/lock: a GT or official mark of before locks nothing, so an outsider is listed nothing for it
    assert out['list']['oldMarks'] == []
    assert out['list']['marksOf'] == [{'locked': {'file': 'B'}}, {}, {}]


def test_needing_ground_truth_is_a_marker_in_the_extractions_folder_named_as_the_images_subfolder(out):
    n = out['needed']
    assert n['name'] == 'a__11111111.needs_gt'
    assert n['writes'] == [['create', 'a__11111111.needs_gt'], ['create', 'b__22222222.needs_gt'], ['create', 'dup__33333333.needs_gt']]
    # nothing written anywhere but the extractions folder, read from the one listing of it
    assert n['parents'] == ['EXT']
    assert n['listed'] == ['EXT']
    assert n['a'] == {'needed': n['aId']} and n['aId']
    # its subfolder is there: still held, the marker still named
    assert n['b'] == {'held': True, 'needed': n['bId']}
    # two images of one name: only the one marked
    assert n['d1'] == {'needed': n['d1Id']} and n['d2'] is None


def test_an_image_has_one_model_beside_it_that_every_save_adds_to(out):
    # req/shell/extractions/model: one file, the same for everyone, created once, then replaced keeping Drive's old revision
    # req/shell/extractions/layout: the file is <stem>_model.json in the image's own folder, no subfolder made
    m, M = out['model'], 'slide3_s2_model.json'
    assert m['name'] == M and m['parent'] == 'D'
    assert m['firstWrites'] == [['create', M]]
    assert m['secondWrite'] == ['replace', M, True] and m['written'] == [True, True]
    # another person who loaded it adds a session of their own: their history holds the file's, so it is written
    assert m['bob'] == {'wrote': [['replace', M, True]], 'id': True}


def test_a_save_asks_about_the_images_own_folder_alone_never_the_analysis_folder_of_before(out):
    # req/shell/extractions/layout: a root that also holds Analysis, Runs and Earlier has none of them asked about or listed
    assert out['model']['touched'] == {'asked': ['D'], 'listed': []}
    assert set(out['model']['writes']) == {'create', 'replace'}


def test_a_save_that_finds_drive_moved_ahead_writes_nothing_and_hands_back_the_newer_model(out):
    # req/shell/extractions/save-safe
    m = out['model']
    assert m['moved'] == {'wrote': [], 'by': 'bob@lab.org', 'id': True, 'modified': True}
    # a model written between the first read and the write is seen by the second read: nothing is written over it
    assert m['race']['moved'] and m['race']['writes'] == [['create', 'slide3_s2_model.json']]


def test_a_batch_run_writes_the_model_only_where_there_is_none_unless_told_to_override(out):
    # req/shell/batch
    b = out['model']['batch']
    assert [b['made'], b['kept'], b['over']] == [False, True, False] and b['body'] == 3
    assert b['writes'] == [['create', 'slide3_s2_model.json'], ['replace', 'slide3_s2_model.json', True]]


def test_an_image_whose_name_repeats_in_its_folder_gets_no_model_until_the_names_differ(out):
    # req/shell/extractions/unique-names: a save and a run each write nothing and say why; with the names made unique the save goes through
    r = out['model']['repeated']
    assert r['refused'] == [{'refused': 'repeated'}, {'refused': 'repeated'}]
    assert r['writes'] == [] and r['asked'] == []
    assert r['renamed'] == {'written': True, 'writes': [['create', 'slide3_s2_model.json']]}


def test_one_request_finds_the_images_model_in_its_own_folder_and_nothing_else(out):
    # req/shell/extractions/model, req/shell/extractions/list: the image's model asked for by name, nothing listed
    L = out['layout']
    assert L['none'] is None and L['noneCalls'] == {'asked': ['D'], 'listed': []}
    assert L['found'] == L['flat'] and L['calls'] == {'asked': ['D'], 'listed': []}
    # the same image looked up in another folder finds nothing there: the model is found by its name in the image's folder alone
    assert L['otherFolder'] is None
