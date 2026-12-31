"""req/shell/data/areas-file: an image's damaged areas and area of interest, kept in `<stem>_areas.json` beside it
(web/storage/image_areas.js, under Node by image_areas_driver.mjs against an in-memory Drive). The in-memory Drive stands in for
Google's, so these cases cannot catch Drive refusing a write the page sends; the page tests against the stand-in Drive do."""
import json
import os

import pytest

pytestmark = pytest.mark.full
HERE = os.path.dirname(os.path.abspath(__file__))
from drivers import run_driver

NAME = 'acme_areas.json'
SQ = [[4, 4], [20, 4], [20, 20], [4, 20]]
TRI = [[1, 1], [9, 1], [5, 8]]
BIG = [[2, 2], [60, 2], [60, 60], [2, 60]]


@pytest.fixture(scope='module')
def out():
    r = run_driver(os.path.join(HERE, 'image_areas_driver.mjs'), check=False)
    assert r.returncode == 0, r.stderr
    got = json.loads(r.stdout)
    assert not [k for k, v in got.items() if isinstance(v, dict) and 'threw' in v], got
    return got


def test_a_first_area_creates_the_file_beside_the_image_with_its_outline_who_marked_it_and_when(out):
    c = out['save']['created']
    assert c['writes'] == [['create', NAME]] and c['parent'] == 'D' and c['file']
    assert c['body']['format'] == 'rauntruth-areas/1' and c['body']['image'] == {'name': 'acme.png', 'sha256': 'ab' * 32}
    assert c['body']['damaged'] == [{'outline': SQ, 'by': 'ada@acme.example', 'at': '2026-12-17T10:00:00.000Z'}]
    assert c['body']['interest'] == []


def test_a_second_area_is_added_to_what_the_file_holds_read_afresh(out):
    a = out['save']['added']
    assert (a['asked'], a['calls']) == (['named', 'text'], 2) and a['writes'] == [['replace', NAME]]
    assert [x['outline'] for x in a['body']['damaged']] == [SQ] and a['body']['interest'] == [{'outline': BIG, 'by': 'bob@acme.example', 'at': '2026-12-17T10:01:00.000Z'}]
    assert a['outlines'] == {'damaged': [SQ], 'interest': [BIG]}


def test_an_area_another_page_added_after_this_one_read_is_kept(out):
    assert out['save']['raced'] == {'damaged': [SQ, TRI, BIG], 'interest': [BIG]}


def test_emptying_a_kind_writes_it_empty_keeps_the_other_and_never_trashes_the_file(out):
    e = out['empty']
    assert e['writes'] == [['replace', NAME]] and e['files'] == 1
    assert e['body']['damaged'] == [] and [x['outline'] for x in e['body']['interest']] == [BIG]
    assert e['outlines'] == {'damaged': [], 'interest': [BIG]}


def test_emptying_where_there_is_no_file_writes_nothing(out):
    n = out['empty']['nothing']
    assert n['writes'] == [] and n['files'] == 0 and n['file'] is None and n['outlines'] == {'damaged': [], 'interest': []}


def test_a_file_that_is_not_json_is_no_areas(out):
    assert out['parse']['bad'] == {'damaged': [], 'interest': []}


def test_an_area_without_an_outline_of_three_points_is_dropped_and_an_unknown_key_kept_on_rewrite(out):
    p = out['parse']
    assert p['kept'] == {'damaged': [SQ], 'interest': []}
    assert p['rewritten']['later'] == {'kept': 1}
    assert [x['outline'] for x in p['rewritten']['damaged']] == [SQ] and [x['outline'] for x in p['rewritten']['interest']] == [BIG]


def test_an_image_whose_name_repeats_in_its_folder_has_no_areas_file_and_nothing_is_asked_or_written(out):
    """req/shell/extractions/unique-names"""
    r = out['repeated']
    assert r['saved'] == {'refused': 'repeated'}
    assert r['read'] == {'file': None, 'outlines': {'damaged': [], 'interest': []}}
    assert r['calls'] == [] and r['writes'] == []


def test_of_two_files_of_the_name_the_later_modified_one_is_read_and_written(out):
    t = out['twins']
    assert t['read'] and t['outlines'] == {'damaged': [TRI], 'interest': []}
    assert t['writes'] == [['replace', NAME]]
    assert t['newer'] == {'damaged': [TRI], 'interest': [BIG]} and t['older'] == {'damaged': [SQ], 'interest': []}


def test_opening_an_image_costs_one_look_up_and_a_download_only_where_it_has_a_file_not_again_while_unchanged(out):
    """req/shell/study/reads"""
    c = out['cost']
    assert c['none'] == {'file': None, 'calls': ['named']}
    assert c['one'] == {'calls': ['named', 'text'], 'outlines': {'damaged': [SQ], 'interest': []}}
    assert c['again'] == {'calls': ['named'], 'outlines': {'damaged': [SQ], 'interest': []}}
    assert c['changed'] == {'calls': ['named', 'text'], 'outlines': {'damaged': [SQ, TRI], 'interest': []}}


def test_areas_the_person_never_saw_are_not_taken_off_and_a_damaged_file_is_not_written_over(out):
    """req/shell/data/areas-file"""
    assert out['unseen'] == {'left': {'damaged': [TRI], 'interest': []}, 'refused': True, 'writes': [], 'untouched': True}
