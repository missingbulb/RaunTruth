"""req/shell/drive/systems: a link, a study, an image and a kept entry each lead to their own storage system, two systems keep
nothing in common, and every system answers what is asked of each (storage_systems_driver.mjs)."""
import json
import os
import re

import pytest

from drivers import run_driver

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)

pytestmark = pytest.mark.full


@pytest.fixture(scope='module')
def told():
    out = run_driver(os.path.join(HERE, 'storage_systems_driver.mjs')).stdout
    return json.loads(re.search(r'storage-systems: (.*)', out).group(1))


def test_each_thing_leads_to_its_own_system(told):
    assert told['links'] == [['acme', 'a1'], ['birch', 'b1'], None, None, None]
    assert told['studies'] == ['birch', None, None]
    assert told['sources'] == ['acme', 'birch', None, None]


def test_what_was_kept_before_systems_were_named_is_of_the_first(told):
    assert told['kept'] == ['birch', 'acme', None]


def test_two_systems_share_no_answer_and_no_wait(told):
    assert told['names'] == ['same at acme', 'same at birch'] * 2
    assert told['asked'] == [['same'], ['same']] and told['sameLayer']
    assert told['waiting'] == [False, True]


def test_what_a_part_holds_from_the_page_s_start_asks_the_system_of_the_study_on_show(told):
    shown = told['shown']
    assert shown['labels'] == ['acme', 'birch', 'acme'] and shown['waits'] == [True, False]
    assert shown['asked'] == [['n', 'f'], ['n', 'f']] and shown['wrote'] == [['s'], ['s']]


def test_every_system_hears_of_the_page_and_names_itself(told):
    shown = told['shown']
    assert shown['signedAs'] == ['the sign-in'] * 2 and shown['heard'] == ['acme', 'birch'] and shown['received'] == 4


def test_one_page_load_serves_the_studies_of_one_system(told):
    """a study with no root is of the first system"""
    assert told['shown']['opens'] == {'onAcme': [True, False, True], 'onBirch': [False, True, False]}


def test_an_image_s_own_system_says_where_it_is(told):
    assert told['shown']['sources'] == {'owns': [True, True, False], 'cite': {'acme': 'i'}}


def test_a_function_taken_before_the_study_came_in_asks_its_store(told):
    assert told['taken'] == {'asked': [[], ['n']], 'wrote': [[], ['s']]}


def test_a_study_with_no_root_follows_the_link_pasted(told):
    assert told['shown']['pasted'] == [{'kind': 'folder', 'id': 'x1'}, 'birch', None, 'birch', 'acme']


def test_a_study_with_a_root_opens_from_its_own_system_and_one_without_from_the_one_chosen(told):
    assert told['ways'] == {'rootless': ['acme', 'birch'], 'first': 'acme', 'picked': 'birch', 'rooted': ['acme'], 'stays': 'acme'}


def test_who_may_open_each_listed_study_is_asked_of_its_own_system(told):
    assert told['list'] == {'members': ['one', 'two'], 'asked': [[['a1', 'closed3']], [['b1']]]}


def test_every_system_says_where_each_answer_about_it_comes_from(told):
    text = open(os.path.join(ROOT, 'dev', 'requirements', 'requirements.md'), encoding='utf-8').read()
    assert told['own']
    for system in told['own']:
        for question, fact in system['facts'].items():
            at = f'{system["kind"]}: {question}'
            if 'unknown' in fact:
                assert fact['unknown'] and 'assume' in fact, at
                print(f'not known of {at}: {fact["unknown"]}; the page assumes {fact["assume"]}')
                continue
            assert re.fullmatch(r'\d{4}-\d\d-\d\d', fact['on']), at
            assert fact['from'].startswith('https://') or f'`{fact["from"]}`' in text, at


def test_a_system_s_own_links_are_read_back_by_it_alone(told):
    for system in told['own']:
        assert [p and p['kind'] for p in system['parsed']] == ['file', 'folder'], system['kind']
        assert not any(system['others']), system['kind']


def test_drive_keeps_its_wait_where_it_always_did(told):
    """req/shell/storage/keys-keep-names"""
    assert [s['waitKey'] for s in told['own'] if s['kind'] == 'drive'] == ['rauntruth-drive-throttled-until']
