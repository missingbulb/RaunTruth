"""req/checks/render-cost: what render_cost.judged fails a study's counts on against its baseline, and what it passes."""
import copy

from render_cost import judged, merged

COUNTS = {'draws': {}, 'items': {}, 'mutations': {'layer': 2, 'tasks': 5}, 'canvas2d': {'calls': 40, 'frames': 1},
          'webgl': {'draws': 0, 'uploads': 0, 'frames': 0}, 'layouts': 3, 'recalcs': 6, 'nodes': 0, 'listeners': 0}
QUIET = {'draws': {}, 'items': {}, 'mutations': {'layer': 0, 'tasks': 0}, 'canvas2d': {'calls': 0, 'frames': 0},
         'webgl': {'draws': 0, 'uploads': 0, 'frames': 0}, 'layouts': 0, 'recalcs': 0, 'nodes': 0, 'listeners': 0}


def base(**scales):
    ten = copy.deepcopy(COUNTS)
    ten['mutations']['tasks'] = 50
    return {'scenarios': {'verdict': {'scales': scales.get('verdict', False), '1x': copy.deepcopy(COUNTS), '10x': ten},
                          'idle': {'scales': False, '1x': copy.deepcopy(QUIET), '10x': copy.deepcopy(QUIET)},
                          'leak': {'scales': False, '1x': copy.deepcopy(QUIET), '10x': copy.deepcopy(QUIET)}}}


def now(edit=None):
    n = copy.deepcopy(base())
    for s in n['scenarios'].values():
        s.pop('scales')
    if edit:
        edit(n['scenarios'])
    return n


def test_the_baseline_itself_passes():
    assert judged(now(), base()) == ([], [])


def test_a_count_above_the_baseline_fails_and_one_below_passes_told():
    def raised(s):
        s['verdict']['10x']['mutations']['tasks'] = 51
        s['verdict']['1x']['recalcs'] = 5
    fails, lower = judged(now(raised), base())
    assert fails == ['verdict 10x mutations.tasks: 51, above the 50 recorded']
    assert lower == ['verdict 1x recalcs 6 -> 5']


def test_a_scenario_recorded_as_scaling_fails_on_counts_that_differ_between_sizes():
    fails, _ = judged(now(), base(verdict=True))
    assert fails == ['verdict mutations.tasks: 5 at 1x but 50 at 10x, in a scenario recorded as scaling']
    # the canvas's calls repaint the whole model, and are held per size alone
    def calls(s):
        s['verdict']['10x']['mutations']['tasks'] = 5
        s['verdict']['10x']['canvas2d']['calls'] = 30
    assert judged(now(calls), base(verdict=True))[0] == []


def test_standing_idle_and_an_undone_edit_leaving_nodes_fail_unless_the_baseline_says_why():
    def busy(s):
        s['idle']['1x']['recalcs'] = 1
        s['leak']['10x']['listeners'] = 2
    b = base()
    b['scenarios']['idle']['1x'] = {**QUIET, 'recalcs': 1}
    b['scenarios']['leak']['10x'] = {**QUIET, 'listeners': 2}
    fails, _ = judged(now(busy), b)
    assert fails == ["idle 1x: standing idle counted {'recalcs': 1}", "leak 10x: edits undone left {'listeners': 2}"]
    for name in ('idle', 'leak'):
        b['scenarios'][name]['why'] = 'a test'
    assert judged(now(busy), b)[0] == []


def test_a_scenario_or_count_the_baseline_does_not_hold_fails():
    def more(s):
        s['zoom'] = copy.deepcopy(s['idle'])
        s['verdict']['1x']['mutations']['menu'] = 0
    fails, _ = judged(now(more), base())
    assert fails == ['verdict 1x mutations.menu: 0, a count the baseline does not hold', 'zoom: a scenario the baseline does not hold']


def test_counts_that_differ_between_plays_are_recorded_at_their_highest_with_their_spread():
    plays = []
    for recalcs in (6, 8, 7):
        n = now()['scenarios']
        n['verdict']['1x']['recalcs'] = recalcs
        plays.append(n)
    got = merged(plays)
    assert got['verdict']['1x']['recalcs'] == 8 and got['verdict']['spread'] == {'1x.recalcs': 2}
    assert 'spread' not in got['idle'] and got['idle']['1x'] == QUIET


def test_a_count_recorded_with_a_spread_fails_only_past_it():
    b = base()
    b['scenarios']['verdict']['1x']['recalcs'] = 8
    b['scenarios']['verdict']['spread'] = {'1x.recalcs': 2}

    def at(v):
        return lambda s: s['verdict']['1x'].update(recalcs=v)
    assert judged(now(at(10)), b) == ([], [])
    assert judged(now(at(11)), b)[0] == ['verdict 1x recalcs: 11, above the 8 recorded and its spread of 2']
    assert judged(now(at(5)), b)[1] == ['verdict 1x recalcs 8 -> 5']
