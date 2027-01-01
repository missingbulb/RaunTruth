"""shell/study/one-file, req/shell/data/roles, req/shell/data/folders, req/shell/data/index, req/shell/data/tags, req/shell/data/hidden, req/shell/ground-truth/folders, req/shell/ground-truth/setup, req/shell/data/hidden-tags, req/setup/tags-panel: a study's root and its settings
file (web/storage/study_root.js, under Node by study_root_driver.mjs against an in-memory store). The store stands in for
Google's, so these cases cannot catch Drive refusing a write; the page test against the stand-in Drive does."""
import json
import os

import pytest

pytestmark = pytest.mark.full
HERE = os.path.dirname(os.path.abspath(__file__))
from drivers import run_driver


@pytest.fixture(scope='module')
def out():
    r = run_driver(os.path.join(HERE, 'study_root_driver.mjs'), check=False)
    assert r.returncode == 0, r.stderr
    return json.loads(r.stdout)


def test_a_root_with_only_its_data_is_not_set_up_and_its_answer_has_no_extractions(out):
    # one listing of the root, and nothing downloaded
    assert out['bare'] == {'data': True, 'keys': [], 'calls': 1}


def test_a_folder_named_analysis_or_extractions_is_not_read(out):
    """req/setup/marks, req/shell/ground-truth/setup: nothing reads or writes an Analysis or Extractions folder."""
    assert out['byName'] == {'keys': [], 'folderKeys': ['data', 'folders'], 'touched': 0}


def test_a_second_read_within_the_minute_lists_nothing(out):
    assert out['cache'] == {'cached': 1, 'fresh': 1}


def test_the_listed_folders_default_to_the_data_folder_and_are_written_keeping_every_other_key(out):
    assert out['folders'] == {'implicit': True, 'rootOnly': True, 'writes': [['replace', 'rauntruth-study.json']], 'listed': True,
                              'keysKept': True, 'afterSetup': True, 'made': {'format': 'rauntruth-study/3', 'folders': 1},
                              'refused': True, 'handWrites': 0}


def test_the_index_is_written_into_the_study_file_only_when_it_differs_and_never_over_one_made_by_hand(out):
    assert out['index'] == {'first': 'written', 'same': 'same', 'changed': 'written', 'format': 'rauntruth-study/3',
                            'by': 'dm@acme.example', 'at': '2026-11-07T10:00:00.000Z', 'images': 2,
                            'files': ['RaunTruth-images.json', 'rauntruth-study.json'],
                            'writes': [['create', 'RaunTruth-images.json'], ['create', 'rauntruth-study.json'],
                                       ['replace', 'RaunTruth-images.json']],
                            'hand': 'not ours', 'handWrites': 0, 'none': None}


def test_the_tags_and_the_index_go_into_the_study_file_in_one_write_and_the_study_file_keeps_hiding_and_an_unread_group(out):
    """req/shell/data/hidden, req/shell/load/study-images: a group key stays in the file and is not read"""
    assert out['tags'] == {'none': {'images': 0, 'folders': 0}, 'both': 'written', 'oneWrite': [['replace', 'RaunTruth-images.json']],
                           'back': {'images': 0, 'folder': ['dim']}, 'indexImages': 1, 'files': ['RaunTruth-images.json', 'rauntruth-study.json'],
                           'refused': True, 'handWrites': 0,
                           'study': {'group': 'group', 'hide': ['damaged-slide'], 'folders': 1, 'readGroup': False, 'readHide': ['damaged-slide']}}


def test_a_root_holding_only_the_study_file_gives_its_folders_marks_and_stage_from_one_download_and_not_an_index_held_in_it(out):
    """req/shell/study/one-file"""
    assert out['oneFile'] == {'stage': 'Review', 'folders': 1, 'index': None, 'group': False, 'hide': ['x'], 'tags': [], 'marks': 'E1', 'calls': 1}


def test_the_index_and_tags_files_of_before_the_study_file_are_not_read_and_a_save_leaves_them_alone(out):
    """req/shell/study/one-file"""
    assert out['unread'] == {'read': {'index': None, 'tags': []}, 'touched': 0,
                             'files': ['Data', 'rauntruth-index.json', 'rauntruth-study.json', 'rauntruth-tags.json']}


def test_a_study_keeps_two_files_the_settings_with_no_index_or_tags_naming_the_index_file(out):
    """req/shell/study/one-file"""
    assert out['twoFiles'] == {'settings': {'format': 'rauntruth-study/3', 'named': True, 'inline': []},
                               'images': {'format': 'rauntruth-images/1', 'count': 1, 'tags': ['group:sick']}}


def test_read_gives_the_same_shapes_from_two_file_reads(out):
    """req/shell/study/one-file: the settings file and the index file, nothing else downloaded"""
    assert out['splitRead'] == {'index': 1, 'folders': 1, 'tags': ['group:sick'], 'marks': {}, 'group': False, 'hide': [], 'spacing': None, 'stage': None, 'texts': 2}


def test_a_lock_records_the_model_s_sha_and_every_save_keeps_it(out):
    """req/shell/extractions/lock"""
    s1 = {'locked': {'file': 'E1', 'by': 'owner@lab.example', 'sha256': 'H1'}}
    s0 = {'locked': {'file': 'E0', 'by': 'owner@lab.example'}}
    assert out['lockSha']['locked'] == {'S0': s0, 'S1': s1}
    both = {'S0': s0, 'S1': s1, 'S2': {'locked': {'file': 'E2', 'by': 'owner@lab.example'}}}
    assert out['lockSha']['kept'] == both and out['lockSha']['read'] == both


def test_the_marks_and_stage_now_are_one_download_of_the_settings_file_the_visit_read(out):
    """req/shell/extractions/lock"""
    now = out['marksNow']
    assert now['now'] == {'marks': {'S1': {'locked': {'file': 'E1', 'by': 'o@x', 'sha256': 'H1'}}}, 'stage': 'Review'}
    assert [k for k, _ in now['asked']] == ['text']
    assert now['unread'] == {'marks': {}, 'stage': 'Analyze', 'asked': ['all', 'text']}


def test_only_the_lock_is_read_of_an_image_s_marks_and_a_save_keeps_no_other(out):
    """req/shell/extractions/lock"""
    locked = {'S1': {'locked': {'file': 'E1', 'by': 'owner@lab.example'}}}
    assert out['oldMarks'] == {'read': locked, 'written': locked}


def test_a_save_drops_the_keys_no_page_reads_and_keeps_one_it_does_not_know(out):
    """req/shell/study/one-file"""
    assert out['deadKeys'] == ['set_by', 'later']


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
                         'truth': {'areas': 3, 'ring': None}, 'measures': {'count': 'Cells'}, 'areasBy': 'taggers'}
    assert k['absent'] == {'title': None, 'description': None, 'article': None, 'channels': None,
                           'truth': {'areas': None, 'ring': None}, 'measures': None, 'areasBy': None}
    # who marks the areas is one of the two values the file may hold, and none for any other
    assert k['areasBy'] == {'owner': 'owner', 'taggers': 'taggers', 'other': None}


def test_a_fallback_is_returned_causes_no_write_and_is_folded_into_the_next_ordinary_write_once(out):
    """req/shell/study/settings"""
    f = out['fallback']
    assert f['value'] == {'title': 'T', 'ring': '#0f0', 'areas': None, 'areasBy': 'owner'} and f['readWrites'] == 0
    assert f['doc'] == {'title': 'T', 'ring': '#0f0', 'group': 'g', 'stage': 'Develop', 'folders': 1, 'areasBy': 'owner'}
    assert f['again'] is True
    # a stage the file holds is its own, whatever the fallback says
    assert f['ownStage'] == 'Analyze'
    # and so is who marks the areas: a file saying taggers is never overwritten by the fallback's owner
    assert f['ownAreasBy'] == {'read': 'taggers', 'written': 'taggers'}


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


def test_areas_held_in_the_index_file_are_not_read_and_leave_with_the_next_ordinary_write(out):
    """req/shell/data/index, req/shell/data/areas-file: the areas an index file of before holds are no area of anyone's,
    cause no write of their own, and leave with the next ordinary write"""
    o = out['oldAreas']
    assert o['read'] == {'held': False, 'records': ['I1'], 'tags': {'I1': {'tags': ['x']}}}
    assert o['same'] == {'answer': 'same', 'writes': [], 'unchanged': True}
    assert o['after'] == {'held': False, 'tags': {'I1': {'tags': ['x', 'y']}}}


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


def test_an_index_file_deleted_behind_the_page_is_made_again_and_shared(out):
    """req/shell/data/index: the settings file naming an index file Drive answers 404 for, the page forgets that id, and
    the next ordinary write makes the index file anew and shares it; an index file Drive failed to give otherwise is kept."""
    r = out['indexGone']
    assert r['readIndexFile'] is None, r
    assert r['writes'] == [['create', 'RaunTruth-images.json'], ['share', 'RaunTruth-images.json'], ['replace', 'rauntruth-study.json']], r
    assert (r['names'], r['shared'], r['images']) == (True, True, 1), r
    assert (r['down'], r['downNamed']) == (1, 'id1'), r


def test_writes_asked_for_at_once_each_keep_what_the_others_wrote(out):
    """req/shell/study/one-file: one write of the study's files after another, whoever asks"""
    assert {k: v for k, v in out['together'].items() if k != 'writes'} == {'group': 'g', 'hide': ['x'], 'title': 'T', 'requested': [True, None], 'sizes': [2, 2]}


def test_a_save_reads_nothing_after_it_writes(out):
    """req/shell/drive/storage: the answer a save gives, and the read after it, come from what it wrote."""
    assert out['afterWrite'] == {'readsAfter': [], 'title': 'two', 'readAgain': 0, 'titleAgain': 'two'}


def test_saves_asked_together_go_out_as_one_more_write(out):
    """req/shell/drive/storage: saves asked for while one is under way go out together: five asked at once are one write, or two
    where the first began alone."""
    assert out['together']['writes'] in (1, 2)


def test_a_place_without_hidden_tags_never_answers_one_and_its_saves_keep_them(out):
    """req/shell/data/hidden-tags"""
    h = out['hiddenTags']
    p = h['page']
    assert {k: p[k] for k in ('settings', 'index', 'told', 'fresh', 'again')} == {'settings': [], 'index': [], 'told': [], 'fresh': [], 'again': []}
    assert p['tags']['images'] == {'I1': {'tags': ['group:sick'], 'description': 'First'}} and list(p['tags']['folders'].values()) == [{'tags': ['dim']}]
    # litter:3 is a hidden tag; litter, a string no image holds, is no hidden tag and stays a rule
    assert (p['group'], p['hide'], p['ixGroup'], p['ixHide']) == (False, ['dim', 'litter'], False, ['dim', 'litter'])
    assert p['entries'] == [['dim', 'group:sick'], ['dim']]
    s = h['setup']
    assert s['images']['I1']['hidden_tags'] == ['cohort:b', 'secret-word'] and s['images']['I2'] == {'hidden_tags': ['second-pass']}
    assert [f.get('hidden_tags') for f in s['folders'].values()] == [['litter:3']]
    assert (s['group'], s['read'], s['hide'], s['ixGroup']) == ('cohort', False, ['second-pass', 'dim', 'litter'], False)
    saved = h['saved']
    assert saved['images']['I1'] == {'tags': ['group:well'], 'hidden_tags': ['cohort:b', 'secret-word'], 'description': 'First'}
    assert saved['images']['I2'] == {'hidden_tags': ['second-pass']}
    assert [f.get('hidden_tags') for f in saved['folders'].values()] == [['litter:3']]


def test_a_rename_writes_tags_rules_and_index_in_one_save(out):
    """req/setup/tags-panel, req/shell/study/one-file"""
    assert out['renameSave'] == {'same': 'same', 'renamed': 'written',
                                 'writes': [['replace', 'RaunTruth-images.json'], ['replace', 'rauntruth-study.json']],
                                 'group': 'group', 'hide': ['faint', 'group:sick'], 'asBefore': True, 'hidden': False}


def test_a_settings_file_renamed_in_the_store_is_met_as_changed_and_never_written_again_beside_it(out):
    """req/shell/drive/outcomes (Q3): asked by its id, the save answers changed, and so does the save tried again; once
    the file is binned, one is made anew."""
    assert out['renamed'] == {'renamed': 'changed', 'again': 'changed', 'made': 1, 'asked': 3, 'gone': 'ok', 'madeAgain': 2}
    assert out['renamedKept'] == {'renamed': 'changed', 'gone': 'ok'}


def test_a_save_that_cannot_read_a_file_of_the_study_writes_nothing_over_it(out):
    """req/shell/study/one-file: neither a store that failed to give the file nor bytes that are not JSON are an empty study"""
    cases = out['unreadSave']
    assert len(cases) == 8, cases
    for name, r in cases.items():
        assert (r['failed'], r['writes'], r['untouched']) == ('refused', 0, True), (name, r)
        stage, tags = ('Develop', ['new']) if name.endswith('image') else ('Review', None)
        assert r['after'] == ['Kept', stage, ['S1'], 2, 'kept', tags], (name, r)


def test_marks_that_could_not_be_read_are_never_said_to_be_none(out):
    """req/shell/extractions/lock: a model whose lock is unknown is not taken for an unlocked one"""
    assert out['marksUnread'] == {'down': 'unread', 'downUnvisited': 'unread', 'damaged': 'unread', 'deleted': []}


def test_of_two_pages_saving_the_study_neither_loses_what_the_other_saved(out):
    """req/shell/study/one-file: a folder is added or taken out by itself; a setting changed since the page showed it refuses the
    whole save, unless the file holds what the save would write; one nobody else changed is saved"""
    r = out['twoPages']
    assert r['folders'] == ['B', 'C', 'D'], r
    assert (r['first'], r['second'], r['unwritten']) == ('ok', 'changed', True), r
    assert r['doc'] == {'looks': {'cell': {'width': 2}, 'nucleus': {'width': 3}}, 'title': 'Kept'}, r
    assert (r['agreed'], r['apart'], r['asTheFileHasIt'], r['none']) == ('ok', 'ok', 'ok', 'ok'), r
    assert r['unseen'] == {'shown': 'unknown', 'title': 'New'}, r
    assert (r['last']['title'], r['last']['description'], r['last']['spacing']['um']) == ('New', 'First', 1), r


def test_a_description_is_saved_only_over_the_one_it_was_written_over(out):
    """req/shell/study/one-file: one changed since is left, the save refused; the same save made over what the file holds goes in"""
    r = out['describedTwice']
    assert r['over'] == {'kind': 'changed', 'edited': True, 'held': {'description': 'theirs', 'tags': ['t']}}, r
    assert r['again'] == {'kind': 'ok', 'edited': False, 'held': {'description': 'mine', 'tags': ['t']}}, r
    assert r['agreed'] == {'kind': 'ok', 'edited': False, 'held': {'description': 'mine', 'tags': ['t']}}, r


def test_a_new_study_never_writes_over_a_study_file_made_meanwhile(out):
    """req/shell/study/request-form"""
    r = out['startedTwice']
    assert r == {'wrote': False, 'looks': 1, 'untouched': True, 'empty': True, 'emptyLooks': 1}, r


def test_a_new_study_file_says_its_code_and_name_where_they_are_given(out):
    """req/shell/study/code-entry: with neither given the file is as it is for a study the site has no code for yet"""
    r = out['code']
    started = {'format': 'rauntruth-study/3', 'data': 'D', 'stage': 'Setup', 'set_by': 'me@acme.example', 'set_at': '2026-11-07T10:00:00.000Z'}
    assert r['given'] == {'doc': {**started, 'code': {'builtin': 'acme'}, 'title': 'Our own'}, 'code': 'acme', 'title': 'Our own'}, r
    assert r['plain'] == {'body': json.dumps(started, indent=1), 'code': None}, r


def test_a_study_files_code_is_read_in_its_one_shape_and_kept_by_a_save_in_any(out):
    """req/shell/study/code-entry"""
    held = out['code']['held']
    assert {k: v['read'] for k, v in held.items()} == {'builtin': 'acme', 'blank': None, 'number': None, 'more': None, 'text': None,
                                                       'list': None, 'none': None, 'other': None}, held
    assert all(v['saved'] == 'Saved' and v['kept'] for v in held.values()), held


def test_a_save_asks_for_the_listing_and_both_files_at_once(out):
    r = out['readsAtOnce']
    assert r['same'] == {'asked': ['all', 'text', 'text'], 'reads': 3, 'tags': ['first', 'mine'], 'first': ['first', 'mine']}, r
    assert (r['moved']['tags'], r['moved']['first']) == (['second', 'mine'], ['first']), r
