"""req/checks/render-cost: what render_cost.judged fails a study's counts on against its baseline, and what it passes.

How it works: render_cost.judged runs on drawn counts and baselines in process; one case lists the studies' folders
to read every study's baseline.
"""
import copy
import json
import os

from render_cost import REPO, baseline, baseline_of, flat, judged, kind, merged

COUNTS = {'draws': {}, 'items': {}, 'mutations': {'layer': 2, 'tasks': 5}, 'canvas2d': {'calls': 40, 'frames': 1},
          'webgl': {'draws': 0, 'uploads': 0, 'frames': 0}, 'layouts': 3, 'recalcs': 6, 'nodes': 0, 'listeners': 0}
QUIET = {'draws': {}, 'items': {}, 'mutations': {'layer': 0, 'tasks': 0}, 'canvas2d': {'calls': 0, 'frames': 0},
         'webgl': {'draws': 0, 'uploads': 0, 'frames': 0}, 'layouts': 0, 'recalcs': 0, 'nodes': 0, 'listeners': 0}


def base(**scales):
    ten = copy.deepcopy(COUNTS)
    ten['mutations']['tasks'] = 50
    return {'scenarios': {'verdict': {'scales': scales.get('verdict', False), '1x': copy.deepcopy(COUNTS), '10x': ten},
                          'idle': {'scales': False, '1x': copy.deepcopy(QUIET), '10x': copy.deepcopy(QUIET)},
                          'leak': {'scales': False, '1x': copy.deepcopy(QUIET)}}}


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


def test_a_kind_found_unsteady_is_compared_between_sizes_no_more_than_with_the_record():
    def wobbled(s):
        s['verdict']['10x']['mutations']['tasks'] = 5
        s['verdict']['10x']['recalcs'] = 5
    steady = base(verdict=True)
    assert judged(now(wobbled), steady)[0] == ['verdict recalcs: 6 at 1x but 5 at 10x, in a scenario recorded as scaling']
    assert judged(now(wobbled), {**steady, 'unsteady': ['recalcs']})[0] == []


def test_the_summarys_mutations_may_differ_between_sizes_held_to_each_sizes_own_record():
    """the Summary's shares round to other digits on a model ten times larger, so its text changes are held per size"""
    def summary(s):
        s['verdict']['10x']['mutations']['tasks'] = 5
        s['verdict']['1x']['mutations']['summary'] = 45
        s['verdict']['10x']['mutations']['summary'] = 38
    b = base(verdict=True)
    b['scenarios']['verdict']['10x']['mutations']['tasks'] = 5
    b['scenarios']['verdict']['1x']['mutations']['summary'] = 45
    b['scenarios']['verdict']['10x']['mutations']['summary'] = 38
    assert judged(now(summary), b)[0] == []
    def grown(s):
        summary(s)
        s['verdict']['10x']['mutations']['summary'] = 39
    assert judged(now(grown), b)[0] == ['verdict 10x mutations.summary: 39, above the 38 recorded']


def test_standing_idle_and_an_undone_edit_leaving_nodes_fail_unless_the_baseline_says_why():
    def busy(s):
        s['idle']['1x']['recalcs'] = 1
        s['leak']['1x']['listeners'] = 2
    b = base()
    b['scenarios']['idle']['1x'] = {**QUIET, 'recalcs': 1}
    b['scenarios']['leak']['1x'] = {**QUIET, 'listeners': 2}
    fails, _ = judged(now(busy), b)
    assert fails == ["idle 1x: standing idle counted {'recalcs': 1}", "leak 1x: edits undone left {'listeners': 2}"]
    for name in ('idle', 'leak'):
        b['scenarios'][name]['why'] = 'a test'
    assert judged(now(busy), b)[0] == []


def test_a_scenario_or_count_the_baseline_does_not_hold_fails():
    def more(s):
        s['zoom'] = copy.deepcopy(s['idle'])
        s['verdict']['1x']['mutations']['menu'] = 0
    fails, _ = judged(now(more), base())
    assert fails == ['verdict 1x mutations.menu: 0, a count the baseline does not hold', 'zoom: a scenario the baseline does not hold']


def test_counts_that_differ_between_plays_are_recorded_at_their_highest_their_kind_unsteady():
    plays = []
    for recalcs in (6, 8, 7):
        n = now()['scenarios']
        n['verdict']['1x']['recalcs'] = recalcs
        plays.append(n)
    got, unsteady = merged(plays)
    assert got['verdict']['1x']['recalcs'] == 8 and unsteady == {'recalcs'}
    assert got['idle']['1x'] == QUIET and merged(plays[:1])[1] == set()


def test_an_unsteady_kind_is_recorded_and_never_compared_and_stays_unsteady():
    b = base()
    b['unsteady'] = ['recalcs']

    def at(v):
        return lambda s: s['verdict']['1x'].update(recalcs=v, layouts=4)
    assert judged(now(at(60)), b)[0] == ['verdict 1x layouts: 4, above the 3 recorded']
    assert judged(now(at(1)), b)[1] == []
    again = baseline('acme', {'1x': 1, '10x': 10}, now()['scenarios'], {'layouts'}, b)
    assert again['unsteady'] == ['layouts', 'recalcs']


def test_a_scenario_played_at_one_size_is_held_at_that_size_and_one_at_a_size_it_left_fails():
    # the leak scenario is played on the usual size alone
    assert judged(now(), base())[0] == []
    scaling = base()
    scaling['scenarios']['leak']['scales'] = True
    assert judged(now(), scaling)[0] == []
    def ten(s):
        s['leak']['10x'] = copy.deepcopy(QUIET)
    fails = judged(now(ten), base())[0]
    assert len(fails) == len(flat(QUIET))
    assert all(f.startswith('leak 10x ') and f.endswith('a count the baseline does not hold') for f in fails)


def test_each_baseline_counts_nodes_and_listeners_in_its_leak_scenario_alone():
    studies = ['teststudy'] + sorted(d for d in os.listdir(os.path.join(REPO, 'studies')) if os.path.exists(baseline_of(d)))
    counted = {}
    for study in studies:
        with open(baseline_of(study), encoding='utf-8') as f:
            scenarios = json.load(f)['scenarios']
        counted[study] = sorted({name for name, s in scenarios.items() for size in ('1x', '10x')
                                 for p in flat(s.get(size, {})) if kind(p) in ('nodes', 'listeners')})
    assert counted == {study: ['leak'] for study in studies}
