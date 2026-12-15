"""req/shell/data/tags, req/shell/data/hidden, req/shell/load/study-images, req/shell/data/hidden-tags, req/setup/tags-panel: the
study's tag rules (web/formats/tags.js), under Node by tags_driver.mjs: what a tag may be (a plain string, a colon an ordinary
character), a folder's tags joining an image's, hiding by one exact tag, Open Image's flat order and chips, hidden tags kept from
the study page, and a tag renamed, taken off and counted study-wide, whichever kind holds it."""
import json
import os

import pytest

pytestmark = pytest.mark.full

HERE = os.path.dirname(os.path.abspath(__file__))
from drivers import run_driver


@pytest.fixture(scope='module')
def out():
    r = run_driver(os.path.join(HERE, 'tags_driver.mjs'), timeout=60, check=False)
    assert r.returncode == 0, r.stderr
    return json.loads(r.stdout)


def test_a_tag_is_lower_case_words_joined_by_hyphens_or_colons_and_folder_is_an_ordinary_tag(out):
    tags = [p.get('tag') for p in out['parsed']]
    assert tags == ['damaged-slide', 'group:wild-type', 'group:sick', 'cohort:a:sick', 'folder', 'folder:here',
                    None, None, None, None, None, None, None]
    assert all(p.get('error') for p in out['parsed'][6:])


def test_adding_a_tag_never_replaces_another_and_a_tag_is_held_once(out):
    assert out['added'] == [['dim', 'group:sick', 'group:wild-type'], ['dim'], ['bright']]


def test_an_images_tags_are_its_own_and_every_folders_above_it_joined(out):
    assert out['effective'] == ['far', 'group:old', 'group:sick', 'group:wild-type', 'mine', 'near']
    assert out['inheritedOnly'] == ['group:old', 'group:wild-type']


def test_a_hide_rule_hides_only_the_one_tag_it_names(out):
    assert out['hidden'] == [False, False, True, False, False, True]


def test_open_image_lists_flat_by_name_and_no_grouping_is_left(out):
    assert out['listed'] == ['4', '2', '3', '1'] and out['listedKept'] == ['1', '2', '3', '4']
    assert out['gone'] == []


def test_a_chip_for_each_tag_and_chips_on_let_through_only_an_image_carrying_each(out):
    assert out['chips'] == ['folder:Data', 'group:sick', 'group:wild-type', 'z']
    assert out['passes'] == {'none': ['1', '2', '3', '4'], 'word': ['4'], 'two': [], 'both': ['4'], 'absent': [], 'colon': ['1']}


def test_hidden_tags_are_dropped_from_every_record_and_empty_records_go(out):
    """req/shell/data/hidden-tags"""
    assert out['withoutHidden'] == {'stripped': {'images': {'a': {'tags': ['x']}}, 'folders': {}}, 'kept': True, 'kind': 'hidden_tags'}


def test_a_rule_naming_only_hidden_tags_is_dropped_for_the_study_page(out):
    """req/shell/data/hidden-tags: a hide rule names tags only; one naming a tag the images carry too stays."""
    assert out['rulesWithoutHidden'] == [{'hide': ['cohort', 'dim', 'both']}, {'hide': ['litter']}]


def test_a_tag_is_renamed_and_taken_off_as_a_string_in_every_record_of_either_kind(out):
    """req/setup/tags-panel, req/shell/data/hidden-tags"""
    r = out['renamed']
    # faint is a hidden tag of the study (d's), so dim renamed to it becomes hidden wherever it was held
    assert r['word']['images'] == {'a': {'tags': ['group:sick'], 'hidden_tags': ['cohort:b', 'faint'], 'description': 'A'},
                                   'b': {'tags': ['faint', 'group:wild-type']}, 'c': {'description': 'C'},
                                   'd': {'hidden_tags': ['faint']}}
    assert r['word']['folders'] == {'f': {'tags': ['group:sick'], 'hidden_tags': ['cohort:a']}, 'g': {'hidden_tags': ['cohort:b', 'faint']}}
    assert r['colon']['images']['a']['tags'] == ['dim', 'group:ill'] and r['colon']['images']['b']['tags'] == ['faint', 'group:wild-type']
    assert r['colon']['folders']['f']['tags'] == ['group:ill']
    # a part of a string before its colon is no tag of its own: nothing holds "group", so nothing is renamed
    assert r['name']['images']['a']['tags'] == ['dim', 'group:sick'] and r['name']['folders']['f']['tags'] == ['group:sick']
    assert r['hidden']['images']['a'] == {'tags': ['dim', 'group:sick'], 'hidden_tags': ['litter'], 'description': 'A'}
    assert r['hidden']['folders']['g'] == {'hidden_tags': ['dim', 'litter']}
    assert r['untouched']
    m = out['removed']
    assert m['word']['images'] == {'a': {'tags': ['group:sick'], 'hidden_tags': ['cohort:b'], 'description': 'A'},
                                   'b': {'tags': ['faint', 'group:wild-type']}, 'c': {'description': 'C'}, 'd': {'hidden_tags': ['faint']}}
    assert m['word']['folders'] == {'f': {'tags': ['group:sick'], 'hidden_tags': ['cohort:a']}, 'g': {'hidden_tags': ['cohort:b']}}
    assert m['name']['images']['a']['tags'] == ['dim', 'group:sick']
    assert m['hidden']['images']['a'] == {'tags': ['dim', 'group:sick'], 'description': 'A'}
    assert m['hidden']['folders'] == {'f': {'tags': ['group:sick'], 'hidden_tags': ['cohort:a']}, 'g': {'hidden_tags': ['dim']}}
    assert out['studyKept']


def test_renaming_onto_a_tag_already_held_merges_the_two_in_the_kind_it_was_held_as(out):
    """req/setup/tags-panel, req/shell/data/hidden-tags: b held faint and gets dim's rename once; d held faint hidden and keeps
    it there, never holding one string as both kinds"""
    assert out['renamed']['word']['images']['b']['tags'] == ['faint', 'group:wild-type']
    assert out['renamed']['word']['images']['d'] == {'hidden_tags': ['faint']}


def test_a_tag_renamed_onto_one_the_study_holds_takes_the_kind_the_study_holds_it_as(out):
    """req/shell/data/hidden-tags: a tag's kind is the study's, every record and folder alike"""
    assert out['renamedKind'] == {'images': {'a': {'tags': ['x'], 'hidden_tags': ['faint']}, 'b': {'hidden_tags': ['faint']}},
                                  'folders': {'f': {'hidden_tags': ['faint']}}}
    assert out['studyKind'] == ['hidden_tags', 'tags', 'hidden_tags', None]


def test_a_rename_renames_the_one_hide_rule_naming_that_tag(out):
    """req/setup/tags-panel"""
    assert out['rules'] == [{'hide': ['group:sick', 'dim', 'cohort']}, {'hide': ['faint']}, {'hide': ['group:ill']}]


def test_the_kind_a_record_holds_a_string_as_is_known_to_refuse_the_other(out):
    """req/shell/data/hidden-tags"""
    assert out['heldAs'] == ['hidden_tags', 'tags', None, None]


def test_a_tag_is_counted_once_per_image_carrying_it_every_tag_alike(out):
    """req/setup/tags-panel"""
    assert out['counts'] == [['dim', 1], ['folder:Data', 2], ['group:sick', 2]]
