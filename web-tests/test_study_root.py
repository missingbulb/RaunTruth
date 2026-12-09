"""shell/study/one-file, req/shell/data/roles, req/shell/data/folders, req/shell/data/index, req/shell/data/tags, req/shell/data/hidden, req/shell/ground-truth/folders, req/shell/ground-truth/setup: a study's root and its settings
file (web/shared/study_root.js, under Node by study_root_driver.mjs against an in-memory store). The store stands in for
Google's, so these cases cannot catch Drive refusing a write; the page test against the stand-in Drive does."""
import json
import os

import pytest

pytestmark = pytest.mark.full
HERE = os.path.dirname(os.path.abspath(__file__))
from drivers import run_driver


@pytest.fixture(scope='module')
def out():
    r = run_driver(os.path.join(HERE, 'study_root_driver.mjs'), timeout=60, check=False)
    assert r.returncode == 0, r.stderr
    return json.loads(r.stdout)


def test_a_root_with_only_its_data_is_not_set_up(out):
    # one listing of the root, and nothing downloaded
    assert out['bare'] == {'data': True, 'extractions': None, 'set': False, 'calls': 1}


def test_set_up_makes_the_one_extractions_folder_shares_it_by_link_and_writes_the_file(out):
    r = out['setup']
    assert r['writes'] == [['folder', 'Analysis'], ['share', 'Analysis'], ['create', 'rauntruth-study.json']]
    assert r['doc'] == {'format': 'rauntruth-study/3', 'data': True, 'extractions': True,
                        'set_by': 'dm@acme.example', 'set_at': '2026-11-07T10:00:00.000Z'}
    assert r['readBack'] is True


def test_set_up_again_makes_nothing_twice(out):
    assert out['rerun'] == {'folders': 0, 'writes': [['share', 'Analysis'], ['replace', 'rauntruth-study.json']]}


def test_a_folder_made_by_hand_is_found_by_name_and_the_old_ground_truth_folders_are_not_read(out):
    # any case: the names a person would type
    assert out['byName'] == {'extractions': True, 'set': False, 'old': False, 'named': 'EXTRACTIONS'}


def test_the_folder_is_found_as_analysis_before_its_name_of_before(out):
    """req/shell/ground-truth/setup: a root holding both is read by today's name, and the name the store has is told."""
    assert out['byNewName'] == {'extractions': True, 'named': 'Analysis'}


def test_the_study_file_names_the_folder_by_id(out):
    assert out['byFile'] == {'extractions': True, 'set': True}


def test_a_second_read_within_the_minute_lists_nothing(out):
    assert out['cache'] == {'cached': 1, 'fresh': 1}


def test_the_previews_folder_is_found_by_name_and_made_once(out):
    p = out['previews']
    assert p['none'] is None and p['made'] and p['found']
    assert p['folders'] == [['folder', 'Previews']]
    assert p['name'] == '1AbCdataFolderId.tiff'


def test_the_listed_folders_default_to_the_data_folder_and_are_written_keeping_every_other_key(out):
    assert out['folders'] == {'implicit': True, 'rootOnly': True, 'writes': [['replace', 'rauntruth-study.json']], 'listed': True,
                              'keysKept': True, 'afterSetup': True, 'made': {'format': 'rauntruth-study/3', 'folders': 1},
                              'refused': True, 'handWrites': 0}


def test_the_index_is_written_into_the_study_file_only_when_it_differs_and_never_over_one_made_by_hand(out):
    assert out['index'] == {'first': 'written', 'same': 'same', 'changed': 'written', 'format': 'rauntruth-study/3',
                            'by': 'dm@acme.example', 'at': '2026-11-07T10:00:00.000Z', 'images': 2,
                            'files': ['RaunTruth-images.json', 'rauntruth-study.json'],
                            'writes': [['create', 'RaunTruth-images.json'], ['create', 'rauntruth-study.json'],
                                       ['replace', 'RaunTruth-images.json'], ['replace', 'rauntruth-study.json']],
                            'hand': 'not ours', 'handWrites': 0, 'none': None}


def test_the_tags_and_the_index_go_into_the_study_file_in_one_write_and_the_study_file_keeps_grouping_and_hiding(out):
    assert out['tags'] == {'none': {'images': 0, 'folders': 0}, 'both': 'written', 'oneWrite': [['replace', 'RaunTruth-images.json'], ['replace', 'rauntruth-study.json']],
                           'back': {'images': 0, 'folder': ['dim']}, 'indexImages': 1, 'files': ['RaunTruth-images.json', 'rauntruth-study.json'],
                           'refused': True, 'handWrites': 0,
                           'study': {'group': 'group', 'hide': ['damaged-slide'], 'folders': 1, 'readGroup': 'group', 'readHide': ['damaged-slide']}}


def test_a_root_holding_only_the_study_file_gives_its_folders_index_tags_marks_and_stage_from_one_download(out):
    assert out['oneFile'] == {'stage': 'Review', 'folders': 1, 'index': 1, 'group': 'group', 'hide': ['x'], 'tags': ['group:sick'], 'marks': 'E1', 'calls': 1}


def test_a_root_still_holding_the_three_files_of_before_is_read_and_written_back_as_one_file_trashing_the_old_two_only_where_the_page_made_them(out):
    m = out['migration']
    assert m['before'] == {'index': 1, 'tags': ['I1'], 'old': True}
    assert m['writes'] == [['create', 'RaunTruth-images.json'], ['replace', 'rauntruth-study.json'],
                           ['trash', 'rauntruth-index.json'], ['trash', 'rauntruth-tags.json']]
    assert m['one'] == {'format': 'rauntruth-study/3', 'inline': [], 'index': 1, 'tags': ['I1'], 'stage': 'Develop', 'group': 'group'}
    assert m['after'] == {'old': {'index': None, 'tags': None}, 'index': 1, 'tags': ['I1']}
    assert m['hand'] == {'trashes': 0, 'files': ['Data', 'RaunTruth-images.json', 'rauntruth-index.json', 'rauntruth-study.json', 'rauntruth-tags.json']}


def test_a_study_keeps_two_files_the_settings_with_no_index_or_tags_naming_the_index_file(out):
    """req/shell/study/one-file"""
    assert out['twoFiles'] == {'settings': {'format': 'rauntruth-study/3', 'named': True, 'inline': []},
                               'images': {'format': 'rauntruth-images/1', 'count': 1, 'tags': ['group:sick']}}


def test_read_gives_the_same_shapes_from_two_file_reads(out):
    """req/shell/study/one-file: the settings file and the index file, nothing else downloaded"""
    assert out['splitRead'] == {'index': 1, 'folders': 1, 'tags': ['group:sick'], 'marks': {}, 'group': None, 'hide': [], 'spacing': None, 'stage': None, 'texts': 2}


def test_a_settings_file_of_the_format_before_is_read_as_it_was_and_split_by_the_next_write(out):
    """req/shell/study/one-file"""
    assert out['formerFormat'] == {
        'before': {'index': 1, 'tags': ['I1'], 'stage': 'Review'},
        'writes': [['create', 'RaunTruth-images.json'], ['replace', 'rauntruth-study.json']],
        'settings': {'format': 'rauntruth-study/3', 'inline': [], 'stage': 'Review', 'group': 'g', 'named': True},
        'images': {'count': 1, 'tags': ['I1']}}


def test_images_are_numbered_once_by_their_id_and_a_number_is_never_reused(out):
    """req/shell/data/index"""
    n = out['numbers']
    assert n['first'] == {'I1': 1, 'I2': 2, 'I3': 3}
    assert n['added'] == {'I1': 1, 'I2': 2, 'I4': 4}
    assert n['moved'] == {'I1': 1, 'I2': 2, 'I4': 4}
    assert n['next'] == 5 and n['same'] == 'same'


def test_the_settings_keys_are_read_each_null_where_the_file_holds_none(out):
    """req/shell/study/settings"""
    k = out['keys']
    assert k['held'] == {'title': 'A study', 'description': None, 'article': 'https://example.org/a', 'channels': [{'name': 'DAPI'}],
                         'truth': {'areas': 3, 'ring': None}, 'measures': {'count': 'Cells'}}
    assert k['absent'] == {'title': None, 'description': None, 'article': None, 'channels': None,
                           'truth': {'areas': None, 'ring': None}, 'measures': None}


def test_a_fallback_is_returned_causes_no_write_and_is_folded_into_the_next_ordinary_write_once(out):
    """req/shell/study/settings"""
    f = out['fallback']
    assert f['value'] == {'title': 'T', 'ring': '#0f0', 'areas': None} and f['readWrites'] == 0
    assert f['doc'] == {'title': 'T', 'ring': '#0f0', 'group': 'g', 'stage': 'Develop', 'folders': 1}
    assert f['again'] is True


def test_every_read_after_the_settings_file_goes_out_at_once(out):
    """req/shell/study/reads: the settings file alone, then the index file, two previews files and two summaries in flight together"""
    assert out['reads'] == {'alone': 1, 'together': 5, 'inFlightTogether': True, 'index': 1, 'previews': 2, 'summaries': 2}


def test_a_tagger_is_who_may_write_every_listed_folder_with_no_analysis_folder_asked(out):
    """req/shell/data/roles"""
    assert out['roles'] == {'roles': [{'manager': False, 'tagger': True}, {'manager': True, 'tagger': False}, {'manager': False, 'tagger': False}],
                            'askedOnlyListed': True, 'signedOutAsked': 0}


def test_the_last_tag_taken_off_leaves_the_index_file_holding_none(out):
    """req/shell/data/tags"""
    assert out['tagsCleared'] == {'set': {'I1': {'tags': ['x']}}, 'cleared': {}}


def test_the_root_and_every_listed_folder_are_asked_of_drive_in_one_batched_request(out):
    """req/shell/data/roles"""
    assert out['rolesAsked'] == {
        'all': {'roles': {'manager': False, 'tagger': True}, 'requests': ['batch'], 'parts': 4},
        'some': {'roles': {'manager': False, 'tagger': False}, 'requests': ['batch'], 'parts': 4}}


def test_a_previews_file_is_the_one_the_settings_file_names_with_no_listing_and_a_listed_one_is_named_by_the_next_write(out):
    """req/shell/drive/previews"""
    assert out['previewsPlace'] == {'named': 'P1', 'none': None, 'quiet': True, 'before': None, 'listed': 'P2',
                                    'previewsFolderListed': False, 'written': {'previews': 'P1', 'summaries': 'S1', 'other': 'P2', 'group': 'g'},
                                    'shas': {'named': 'aa', 'written': {'P1': 'aa', 'P2': 'bb'}}}


def test_the_index_file_is_shared_by_link_as_it_is_made_and_one_found_unshared_is_shared_by_the_next_write(out):
    """req/shell/study/one-file"""
    r = out['indexShared']
    assert r['created'] == [['create', 'RaunTruth-images.json'], ['share', 'RaunTruth-images.json'], ['create', 'rauntruth-study.json']]
    assert r['again'] == [['replace', 'rauntruth-study.json']]
    assert r['mended'] == [['share', 'RaunTruth-images.json'], ['replace', 'rauntruth-study.json']]
    assert r['mendedOnce'] == [['replace', 'rauntruth-study.json']]
    # whether the file is shared is asked once a visit at most, and never of a file the page has just shared
    assert r['asked'] == [0, 1, 0]
