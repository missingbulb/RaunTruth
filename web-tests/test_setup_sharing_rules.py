"""setup/sharing-check, setup/permissions: the rules of Study Setup's sharing check (web/study-management/setup_sharing.js), under Node by
setup_sharing_rules_driver.mjs: what each of the five stages needs of the sharing, one case a rule, and who holds which level."""
import json
import os

import pytest

pytestmark = pytest.mark.full
HERE = os.path.dirname(os.path.abspath(__file__))
from drivers import run_driver


@pytest.fixture(scope='module')
def out():
    r = run_driver(os.path.join(HERE, 'setup_sharing_rules_driver.mjs'), check=False)
    assert r.returncode == 0, r.stderr
    return json.loads(r.stdout)


def test_before_review_the_root_is_for_named_people_and_from_review_on_it_is_by_link(out):
    assert list(out['stages']) == ['Setup', 'Develop', 'Analyze', 'Review', 'Public']
    for stage, c in out['stages'].items():
        early = stage in ('Setup', 'Develop', 'Analyze')
        assert c['rootByLink'] == ([['root', 'unshare']] if early else []), stage
        assert c['rootNamed'] == ([] if early else [['root', 'share']]), stage


def test_every_stage_wants_the_data_folders_the_settings_file_and_the_index_file_readable_by_link(out):
    assert out['itemsNotByLink'] == [['file', 'share'], ['index', 'share']]


def test_the_analysis_and_previews_folders_are_no_longer_items_checked(out):
    assert out['retiredKinds'] == []


def test_someone_but_the_link_may_write_each_data_folder_only_while_the_stage_lets_people_annotate(out):
    assert out['noWriter'] == {'Setup': [['data', 'ask']], 'Develop': [['data', 'ask']], 'Analyze': [['data', 'ask']],
                               'Review': [], 'Public': []}
    assert out['eachDataFolderNeedsWriter'] == [['data', 'ask']]
    assert out['ownerIsWriter'] == []


def test_an_anyone_with_the_link_edit_permission_is_wrong_sharing_to_correct_and_not_a_writer(out):
    assert out['linkEditIsWrong'] == [['data', 'unshare']]
    assert out['linkEditNamesItsPermission'] == 'anyoneWithLink'
    assert out['linkEditOnlyIsNoWriter'] == [['data', 'unshare'], ['data', 'ask']]
    assert out['linkEditElsewhere'] == [['root', 'unshare'], ['data', 'unshare']]


def test_a_sharing_the_account_cannot_read_is_a_correction_with_nothing_to_fix_and_an_absent_item_is_skipped(out):
    assert out['unreadable'] == [['index', 'ask']]
    assert out['missingItemsSkipped'] == 0


def test_a_link_to_remove_names_its_permission(out):
    assert out['permissionToRemove'] == 'anyoneWithLink'


def test_the_stage_is_the_study_files_when_it_is_one_of_the_five_and_else_setup(out):
    assert out['stageOf'] == {'fileFive': 'Analyze', 'todayGT': 'Setup', 'todayNull': 'Setup', 'todayOther': 'Setup'}


def test_people_hold_the_three_levels_by_what_drive_lists_and_a_part_of_the_data_folders_is_a_part_of_submits_models(out):
    held = {m['email']: (m['sees'], m['submits'], m['manages']) for m in out['holders']['members']}
    assert held == {'m@example.com': (True, None, True), 'v@example.com': (True, {'of': 2, 'holds': 2}, False),
                    'o@example.com': (False, {'of': 2, 'holds': 2}, False), 'b@example.com': (True, {'of': 2, 'holds': 1}, False)}
    assert out['holders']['link'] is True


def test_a_data_folder_whose_sharing_was_not_read_is_not_counted_as_held(out):
    assert out['holdersUnread'] == [{'of': 2, 'holds': 1}]


def test_each_correction_links_where_the_store_changes_its_items_sharing(out):
    assert out['links'] == ['root:r', 'file:f', 'file:i']


def test_where_items_open_by_the_roots_link_alone_only_the_roots_sharing_is_corrected(out):
    assert out['byRootAlone'] == []
