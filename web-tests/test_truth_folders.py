"""req/shell/extractions/save, req/shell/extractions/list,
req/shell/extractions/model, req/shell/extractions/layout, req/shell/extractions/save-safe, req/shell/batch (its model):
the study's models (web/shared/truth_folders.js, under Node by truth_folders_driver.mjs against an in-memory Drive). The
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


def test_an_image_has_a_subfolder_name_and_a_model_name(out):
    # the image's stem with its SHA's first 8 hex; the model is <stem>_model.json
    assert out['names'] == {'sub': 'slide3_s2__a1b2c3d4', 'model': 'slide3_s2_model.json'}
    assert out['marksOf'] == [{'locked': {'file': 'B'}}, {}, {}]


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
