"""req/setup/batch: the selection of a list (web/base/list_selection.js), under Node by list_selection_driver.mjs: a plain click
selects one, a toggle flips one and moves the anchor, a range selects from the anchor over the ids listed now, the
selection outlives a filter, and it says it changed once per change."""
import json
import os

import pytest

pytestmark = pytest.mark.full

HERE = os.path.dirname(os.path.abspath(__file__))
from drivers import run_driver


@pytest.fixture(scope='module')
def out():
    r = run_driver(os.path.join(HERE, 'list_selection_driver.mjs'), check=False)
    assert r.returncode == 0, r.stderr
    return json.loads(r.stdout)


def test_a_plain_click_selects_that_one_alone_and_sets_the_anchor(out):
    assert out['plain'] == {'ids': ['d'], 'anchor': 'd', 'current': 'd'}


def test_a_toggle_flips_one_keeping_the_others_and_moves_the_anchor(out):
    assert out['toggledOn'] == {'ids': ['b', 'd'], 'anchor': 'b'}
    assert out['toggledOff'] == {'ids': ['b'], 'anchor': 'd'}
    assert out['toggle'] == ['e']


def test_a_range_runs_from_the_anchor_either_way_and_replaces_the_range_before_it(out):
    assert out['rangeDown'] == ['b', 'c', 'd', 'e']
    assert out['rangeUp'] == ['b', 'c', 'd', 'e']
    assert out['rangeReplaced'] == {'ids': ['a', 'b'], 'anchor': 'b'}
    assert out['rangeKeepsToggled'] == ['a', 'c', 'd', 'e', 'f']


def test_a_range_with_no_anchor_selects_the_one_clicked(out):
    assert out['rangeNoAnchor'] == {'ids': ['c'], 'anchor': 'c'}


def test_a_range_with_no_anchor_adds_the_one_clicked_to_what_is_selected(out):
    assert out['rangeAfterAll'] == {'ids': ['b', 'e', 'f'], 'anchor': 'b'}
    assert out['rangeAnchorGone'] == {'ids': ['d', 'e', 'f'], 'anchor': 'd'}


def test_a_range_after_all_keeps_what_all_selected(out):
    assert out['rangeKeepsAll'] == ['a', 'b', 'c', 'e', 'f']


def test_a_range_covers_what_is_listed_and_a_filter_drops_nothing(out):
    assert out['filteredRange'] == ['b', 'c', 'e', 'f', 'a']


def test_all_adds_the_ids_none_empties_and_keep_drops_the_ids_gone(out):
    assert out['all'] == ['b', 'c']
    assert out['allAdds'] == ['b', 'c', 'e']
    assert out['none'] == {'ids': [], 'size': 0}
    assert out['kept'] == {'ids': ['a', 'e'], 'has': [True, False]}


def test_it_says_it_changed_once_per_change_and_never_for_nothing(out):
    assert out['said'] == [['a'], ['a', 'b', 'c'], []]


def test_the_arrows_move_from_the_current_one_and_extend_from_the_anchor(out):
    assert out['moveFirst'] == 'a'
    assert out['moved'] == ['d', ['d']]
    assert out['extended'] == ['e', ['d', 'e'], 'd']
    assert out['back'] == ['b', ['b', 'c', 'd']]
    assert out['atEnd'] == ['f', ['f']]
    assert out['empty'] is None


def test_the_ids_come_in_the_lists_order_then_those_not_listed(out):
    assert out['order'] == ['c', 'a', 'e']
