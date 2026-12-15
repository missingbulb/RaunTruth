"""req/shell/data/tags, req/shell/data/hidden, req/shell/load/study-images, req/shell/data/hidden-tags, req/setup/tags-panel: the
study's tag rules (web/formats/tags.js), under Node by tags_driver.mjs: what a tag may be, a multi-value tag's one value, a
folder's tags on its images, hiding, the groups Load study images draws, hidden tags kept from the study page, and a tag renamed,
taken off and counted study-wide."""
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


def test_a_tag_is_lower_case_hyphenated_words_and_folder_is_the_pages_own(out):
    tags = [p.get('tag') for p in out['parsed']]
    assert tags == ['damaged-slide', 'group:wild-type', 'group:sick', None, None, None, None, None, None, None]
    assert all(p.get('error') for p in out['parsed'][3:])


def test_a_multi_value_tag_holds_one_value_and_a_tag_is_held_once(out):
    assert out['added'] == [['dim', 'group:wild-type'], ['dim'], ['bright']]


def test_an_images_own_value_wins_over_its_folders_and_a_nearer_folders_over_a_farther(out):
    assert out['effective'] == ['far', 'group:sick', 'mine', 'near']
    assert out['inheritedOnly'] == ['group:wild-type']


def test_a_rule_naming_a_multi_value_tag_alone_hides_every_value_of_it(out):
    assert out['hidden'] == [True, False, True, False, False]


def test_with_no_grouping_tag_one_flat_list_by_name_else_a_group_per_value_the_untagged_last(out):
    assert out['flat'] == [['All images', ['4', '2', '3', '1']]]
    assert out['flatFolder'] == out['flat']
    assert out['none'] == []
    assert out['byTag'] == [['group: sick', ['2', '4']], ['group: wild-type', ['1']], ['No group', ['3']]]
    assert out['names'] == ['group']


def test_a_chip_for_each_tag_but_the_folders_and_values_of_one_tag_pass_either(out):
    assert out['chips'] == ['group:sick', 'group:wild-type', 'z']
    assert out['passes'] == {'none': ['1', '2', '3', '4'], 'word': ['4'], 'either': ['1', '2', '4'], 'both': ['4'], 'absent': []}


def test_hidden_tags_are_dropped_from_every_record_and_empty_records_go(out):
    """req/shell/data/hidden-tags"""
    assert out['withoutHidden'] == {'stripped': {'images': {'a': {'tags': ['x']}}, 'folders': {}}, 'kept': True, 'kind': 'hidden_tags'}


def test_a_rule_or_the_grouping_naming_only_hidden_tags_is_dropped_for_the_study_page(out):
    """req/shell/data/hidden-tags: a hide rule and the grouping name tags only; one naming a word the tags carry too stays."""
    assert out['rulesWithoutHidden'] == [{'group': None, 'hide': ['dim', 'both']}, {'group': 'group', 'hide': []}]


def test_a_tag_is_renamed_and_taken_off_in_every_record_of_its_kind(out):
    """req/setup/tags-panel"""
    r = out['renamed']
    assert r['word']['images'] == {'a': {'tags': ['faint', 'group:sick'], 'hidden_tags': ['dim', 'cohort:b'], 'description': 'A'},
                                   'b': {'tags': ['faint', 'group:wild-type']}, 'c': {'description': 'C'}}
    assert r['word']['folders'] == {'f': {'tags': ['group:sick'], 'hidden_tags': ['cohort:a']}, 'g': {'hidden_tags': ['cohort:b']}}
    assert r['name']['images']['a']['tags'] == ['cohort:sick', 'dim'] and r['name']['images']['b']['tags'] == ['cohort:wild-type', 'faint']
    assert r['name']['folders']['f']['tags'] == ['cohort:sick']
    assert r['value']['images']['a']['tags'] == ['dim', 'group:ill'] and r['value']['images']['b']['tags'] == ['faint', 'group:wild-type']
    assert r['value']['folders']['f']['tags'] == ['group:ill']
    assert r['hidden']['images']['a'] == {'tags': ['dim', 'group:sick'], 'hidden_tags': ['dim', 'litter:b'], 'description': 'A'}
    assert r['hidden']['folders'] == {'f': {'tags': ['group:sick'], 'hidden_tags': ['litter:a']}, 'g': {'hidden_tags': ['litter:b']}}
    assert r['untouched']
    m = out['removed']
    assert m['word']['images'] == {'a': {'tags': ['dim', 'group:sick'], 'hidden_tags': ['dim', 'cohort:b'], 'description': 'A'},
                                   'b': {'tags': ['group:wild-type']}, 'c': {'description': 'C'}}
    assert m['name']['images'] == {'a': {'tags': ['dim'], 'hidden_tags': ['dim', 'cohort:b'], 'description': 'A'},
                                   'b': {'tags': ['faint']}, 'c': {'description': 'C'}}
    assert m['name']['folders'] == {'f': {'hidden_tags': ['cohort:a']}, 'g': {'hidden_tags': ['cohort:b']}}
    assert m['value']['images']['a'] == {'tags': ['dim', 'group:sick'], 'hidden_tags': ['dim'], 'description': 'A'}
    assert m['value']['folders'] == {'f': {'tags': ['group:sick'], 'hidden_tags': ['cohort:a']}}
    assert out['studyKept']


def test_renaming_onto_a_tag_already_held_merges_the_two(out):
    """req/setup/tags-panel (tentative: a name already in use merges)"""
    assert out['renamed']['word']['images']['b']['tags'] == ['faint', 'group:wild-type']


def test_a_rename_renames_the_hide_rules_and_the_grouping_naming_it(out):
    """req/setup/tags-panel"""
    assert out['rules'] == [{'group': 'cohort', 'hide': ['cohort:sick', 'dim', 'cohort']}, {'group': 'group', 'hide': ['faint']},
                            {'group': None, 'hide': ['group:ill']}]


def test_a_tag_is_counted_once_per_image_carrying_it_the_folder_path_apart(out):
    """req/setup/tags-panel"""
    assert out['counts'] == [['dim', 1], ['group:sick', 2]]
