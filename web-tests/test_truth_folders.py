"""req/shell/extractions/file, req/shell/extractions/save, req/shell/extractions/list, req/shell/extractions/outsiders, req/shell/data/folder (Needs GT),
req/shell/extractions/model, req/shell/extractions/layout, req/shell/extractions/save-safe, req/setup/batch (its model):
the study's extractions folder (web/truth_folders.js, under Node by truth_folders_driver.mjs against an in-memory Drive). The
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


def test_an_image_has_a_subfolder_and_a_person_or_a_run_a_file(out):
    # the image's stem with its SHA's first 8 hex; the first 16 hex of the SHA-256 of the person's lower-cased email, so a
    # listing of the link-shared folder names no one; a run's algorithm and version
    assert out['names'] == {'sub': 'slide3_s2__a1b2c3d4', 'model': 'slide3_s2__a1b2c3d4.json', 'file': 'x_f0ef16d2c36001ad.json',
                            'run': 'slide3_s2__a1b2c3d4.count__1.2.3.json'}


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
    assert o['alone'] == [['gt_Old@X.org.json', o['key']]] and o['own'] == 'gt_Old@X.org.json'
    x = 'x_' + o['key'] + '.json'
    assert o['both'] == [x] and o['ownBoth'] == x and o['inSub'] == [x]


def test_a_persons_own_extraction_is_found_from_one_request_and_one_listing_and_nothing_is_read(out):
    o = out['own']
    # another person's file is not theirs; an image with no subfolder has none
    assert o['nobody'] is None
    assert o['mine'] == {'name': 'x_f0ef16d2c36001ad.json', 'hasId': True, 'hasTime': True}
    # the extractions folder asked for the image's names, then the image's subfolder of before listed
    assert o['asked'] == ['EXT'] and o['listed'] == [o['subId']]
    assert o['reads'] == []


def test_the_list_is_mine_then_marked_then_others_and_names_no_one(out):
    # who made another's shows once it is opened, from the file itself; the list has only its name's hash
    assert out['list']['member'] == [['Yours', 'mine', []], ['by hand · GT', 'marked', ['gt']], ['count 1.2 · official', 'marked', ['official']],
                                     ['by hand', 'other', []], ['count 1.3', 'other', []]]
    assert '@' not in out['list']['memberNames']
    assert out['list']['mineMarked'] == [['Yours · GT', 'mine', ['gt']]]


def test_someone_who_is_not_a_member_is_listed_only_the_marked_with_no_persons_name(out):
    marked = [['by hand · GT', 'marked', ['gt']], ['count 1.2 · official', 'marked', ['official']]]
    assert out['list']['outsider'] == marked
    # someone signed in who is not a member is listed their own file too, and nobody else's unmarked one
    assert out['list']['signedInNonMember'] == [['Yours', 'mine', []]] + marked
    assert '@' not in out['list']['outsiderNames'] and 'lab.org' not in out['list']['outsiderNames']
    # a mark that names no file the image holds lists nothing
    assert out['list']['staleMark'] == []
    assert out['list']['marksOf'] == [{'gt': {'file': 'B'}}, {}, {}]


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


def test_an_image_has_one_model_that_every_save_adds_to(out):
    # req/shell/extractions/model: one file, the same for everyone, created once, then replaced keeping Drive's old revision
    # req/shell/extractions/layout: the file is <stem>__<sha8>.json in the extractions folder itself, no subfolder made
    m, M = out['model'], 'slide3_s2__a1b2c3d4.json'
    assert m['name'] == M and m['parent'] == 'EXT'
    assert m['firstWrites'] == [['create', M]]
    assert m['secondWrite'] == ['replace', M, True] and m['written'] == [True, True]
    # another person who loaded it adds a session of their own: their history holds the file's, so it is written
    assert m['bob'] == {'wrote': [['replace', M, True]], 'id': True}


def test_a_save_that_finds_drive_moved_ahead_writes_nothing_and_hands_back_the_newer_model(out):
    # req/shell/extractions/save-safe
    m = out['model']
    assert m['moved'] == {'wrote': [], 'by': 'bob@lab.org', 'id': True, 'modified': True}
    # a model written between the first read and the write is seen by the second read: nothing is written over it
    assert m['race']['moved'] and m['race']['writes'] == [['create', 'slide3_s2__a1b2c3d4.json']]


def test_a_batch_run_writes_the_model_only_where_there_is_none_unless_told_to_override(out):
    # req/setup/batch
    b = out['model']['batch']
    assert [b['made'], b['kept'], b['over']] == [False, True, False] and b['body'] == 3
    assert b['writes'] == [['create', 'slide3_s2__a1b2c3d4.json'], ['replace', 'slide3_s2__a1b2c3d4.json', True]]
    # an image whose model is still its subfolder's model.json has one: left alone, and overriding it writes the model in the
    # extractions folder, which then wins, the old file untouched
    assert b['old'] == {'kept': [True, True], 'over': False, 'writes': [['create', 'slide3_s2__a1b2c3d4.json']], 'untouched': True, 'flat': 2}


def test_a_batch_runs_record_goes_to_the_runs_folder_made_the_first_time(out):
    # req/setup/batch, req/shell/extractions/layout: the same run again replaces its record, another version is a record of its own
    r = out['model']['run']
    assert r['writes'] == [['folder', 'Runs'], ['create', 'slide3_s2__a1b2c3d4.count__1.2.json'], ['replace', 'slide3_s2__a1b2c3d4.count__1.2.json', False],
                           ['create', 'slide3_s2__a1b2c3d4.count__1.3.json']]
    assert r['ids'] == [True, True] and r['parents'] == [r['runs']] and r['runsIn'] == 'EXT' and r['body'] == 2


def test_the_list_holds_the_model_first_then_the_older_files_as_earlier_ones(out):
    # req/shell/extractions/model: the older files stay readable, so nothing breaks before the owner migrates
    m = out['model']
    assert m['entry'] is True
    assert m['rows'] == [['Model', 'model', []], ['Yours · GT', 'earlier', ['gt']], ['count 1.2', 'earlier', []]]
    assert m['outsider'] == [['Model', 'model', []]]
    # the offer of the person's own file is the model, once the image has one
    assert m['own'] == 'slide3_s2__a1b2c3d4.json'


def test_one_request_finds_the_images_model_its_subfolder_of_before_and_the_runs_folder(out):
    # req/shell/extractions/layout: the three names asked for at once in the extractions folder, nothing listed
    L = out['layout']
    assert L['found'] == {'model': L['flat'], 'sub': L['sub'], 'runs': L['runs'], 'calls': {'asked': ['EXT'], 'listed': []}}
    # what it found spares its request: the subfolder and the Runs folder are listed, nothing else
    assert L['after']['calls'] == {'asked': ['EXT'], 'listed': [L['sub'], L['runs']]}


def test_a_model_in_the_extractions_folder_wins_over_the_subfolders_and_every_other_file_is_an_earlier_one(out):
    L = out['layout']
    assert L['after']['model'] == [L['flat']]
    # the subfolder's model.json, the person's file and both runs' records, the image's own alone, read-only as earlier files
    assert L['after']['rows'] == [['Model', 'model', []], ['Yours', 'earlier', []], ['by hand · GT', 'earlier', ['gt']],
                                  ['count 1.2', 'earlier', []], ['count 1.1', 'earlier', []]]


def test_until_the_image_is_migrated_its_subfolders_model_json_is_its_model(out):
    L = out['layout']
    assert L['before']['model'] == L['old'] and L['before']['run'] == {'algorithm': 'count', 'version': '1.2'}
    assert L['before']['rows'][0] == ['Model', 'model', []] and len(L['before']['rows']) == 4
    assert L['before']['calls'] == {'asked': ['EXT'], 'listed': [L['sub'], L['runs']]}


def test_the_persons_own_is_the_model_found_with_no_listing(out):
    L = out['layout']
    assert L['own'] == {'id': L['flat'], 'calls': {'asked': [], 'listed': []}}


def test_the_folders_one_listing_says_which_images_have_a_model_or_a_subfolder_never_the_runs_or_earlier_folder(out):
    L = out['layout']
    assert L['held'] == {'image': {'held': True}, 'other': {'needed': L['held']['other']['needed']}, 'runs': None, 'earlier': None}
    # an image migrated: its model alone, held, found with no listing at all
    assert L['lone'] == {'held': {'held': True}, 'files': [['slide3_s2__a1b2c3d4.json', True]], 'listed': []}
