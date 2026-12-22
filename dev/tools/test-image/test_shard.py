"""req/checks/ci-sets: the PR's Chromium run split across runners by what the tests cover, each runner a named group
(groups.json), every test run once, on one of them.

How it works: the groups are held to the real tree: it globs the test folders for every test file and every path
groups.json names; gh api, which shard.py runs, is replaced in its cases by a stand-in for subprocess.run.
"""
import fnmatch
import glob
import json
import os

import shard

GROUPS = [{'name': 'Pages', 'files': ['web-tests/test_*_page.py']},
          {'name': 'Studies', 'files': ['studies/*']},
          {'name': 'The rest', 'files': ['web-tests/*', 'dev/*']}]
IDS = ['web-tests/test_a_page.py::t', 'web-tests/test_units.py::t[1]', 'studies/acme/web-tests/test_b_page.py::t',
       'dev/tools/test-image/test_x.py::t', 'web-tests/explore/test_e.py::t']


def test_each_test_runs_in_the_first_group_naming_its_file_and_in_no_other():
    parts = {g['name']: shard.mine(IDS, g['name'], GROUPS) for g in GROUPS}
    assert parts == {'Pages': ['web-tests/test_a_page.py::t'], 'Studies': ['studies/acme/web-tests/test_b_page.py::t'],
                     'The rest': ['web-tests/test_units.py::t[1]', 'dev/tools/test-image/test_x.py::t', 'web-tests/explore/test_e.py::t']}


def test_a_test_no_group_names_is_said():
    assert shard.unplaced(IDS + ['lab/test_l.py::t'], GROUPS) == ['lab/test_l.py::t']


def test_every_test_file_of_the_set_is_in_one_of_the_repos_groups():
    root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..')
    files = [os.path.relpath(f, root) for d in shard.SET for f in glob.glob(os.path.join(root, d, '**', 'test_*.py'), recursive=True)]
    assert len(files) > 100
    assert shard.unplaced([f + '::t' for f in files], shard.groups()) == []


# what each test costs, in CPU seconds: Pages weighs as much as the two others together twice over
COSTS = {'web-tests/test_a_page.py::t': 40.0, 'web-tests/test_a_page.py::u': 20.0, 'web-tests/test_c_page.py::t': 30.0,
         'web-tests/test_d_page.py::t': 25.0, 'studies/acme/web-tests/test_b_page.py::t': 20.0,
         'dev/tools/test-image/test_x.py::t': 15.0}


def test_an_area_gets_runners_by_its_weight_and_one_of_several_is_named_by_its_part():
    # each area one; the fourth runner to Pages' 115 s, the fifth to Pages again (57.5 a runner over Studies' 20)
    assert shard.runners(COSTS, GROUPS, 4) == ['Pages 1/2', 'Pages 2/2', 'Studies', 'The rest']
    assert shard.runners(COSTS, GROUPS, 5) == ['Pages 1/3', 'Pages 2/3', 'Pages 3/3', 'Studies', 'The rest']
    # fewer runners than areas still gives each area its own; with nothing weighed no area is split
    assert shard.runners(COSTS, GROUPS, 1) == ['Pages', 'Studies', 'The rest']
    assert shard.runners({}, GROUPS, 7) == ['Pages', 'Studies', 'The rest']


def test_an_areas_parts_share_its_files_the_costliest_first_to_the_least_loaded():
    ids = list(COSTS) + ['web-tests/test_new_page.py::t']
    one = shard.mine(ids, 'Pages 1/2', GROUPS, COSTS)
    two = shard.mine(ids, 'Pages 2/2', GROUPS, COSTS)
    # a: 60, c: 30, d: 25: a to the first, c then d to the second; a file no record weighs to the lighter part
    assert one == ['web-tests/test_a_page.py::t', 'web-tests/test_a_page.py::u']
    assert two == ['web-tests/test_c_page.py::t', 'web-tests/test_d_page.py::t', 'web-tests/test_new_page.py::t']
    # every test once, in one part, as the area whole would run it
    assert sorted(one + two) == sorted(shard.mine(ids, 'Pages', GROUPS))


def test_a_runner_naming_no_area_or_part_is_refused():
    for name in ('Nobody', 'Nobody 1/2', 'Pages 3/2', 'Pages 0/2', 'Pages 1/0'):
        try:
            shard.mine(list(COSTS), name, GROUPS, COSTS)
        except SystemExit as e:
            assert name in str(e)
        else:
            raise AssertionError(name)


def test_each_runners_cost_is_what_its_tests_cost():
    assert shard.totals(COSTS, GROUPS, 4) == {'Pages 1/2': 60.0, 'Pages 2/2': 55.0, 'Studies': 20.0, 'The rest': 15.0}


def test_the_workflow_reads_the_runners_from_the_groups_and_the_costs():
    assert json.loads(shard.names()) == shard.runners(shard.costs(), shard.groups(), shard.RUNNERS)


def test_a_tests_cpu_seconds_are_folded_from_a_run_and_kept_until_they_move_by_half():
    import cpu_costs
    lines = ['{"id": "t::a", "cpu": 10.04, "wall": 30}', '{"id": "t::b", "cpu": 0.1, "wall": 1}',
             '{"id": "t::c", "cpu": 3.0, "wall": 3}', '{"id": "t::d", "cpu": 7.9, "wall": 9}']
    run = cpu_costs.measured(lines)
    assert run == {'t::a': 10.0, 't::b': 0.1, 't::c': 3.0, 't::d': 7.9}
    # kept within half again either way; on the bound is moved; a test under a quarter second weighs none; gone is dropped
    assert cpu_costs.settled({'t::a': 8.0, 't::c': 2.0, 't::d': 4.0, 't::gone': 5.0}, run) == {'t::a': 8.0, 't::c': 3.0, 't::d': 7.9}


def test_what_each_test_took_is_read_from_a_run_that_said_every_duration():
    import durations
    said = ['============ slowest durations ============',
            '12.31s call     web-tests/test_a.py::test_x[1]',
            '0.40s setup    web-tests/test_a.py::test_x[1]',
            '3.00s call     lab/test_b.py::test_y',
            '(296 durations < 0.005s hidden.  Use -vv to show these durations.)']
    assert durations.took(said) == {'lab/test_b.py::test_y': 3.0, 'web-tests/test_a.py::test_x[1]': 12.7}


def test_a_time_is_rewritten_only_once_it_moves_twice_or_more_from_the_one_kept():
    import durations
    before = {'t::within': 4.0, 't::half': 4.0, 't::double': 4.0, 't::past': 4.0, 't::faster': 0.3}
    now = {'t::within': 7.9, 't::half': 2.0, 't::double': 8.0, 't::past': 1.9, 't::faster': 0.2}
    assert durations.settled(before, now) == {
        't::within': 4.0, 't::half': 2.0, 't::double': 8.0, 't::past': 1.9,
        # under the quarter second a new test would need, still within twice the time kept
        't::faster': 0.3}


def test_a_new_test_is_kept_past_a_quarter_second_and_one_no_run_names_is_dropped():
    import durations
    before = {'t::gone': 3.0}
    now = {'t::new': 1.2, 't::new_and_quick': 0.2}
    assert durations.settled(before, now) == {'t::new': 1.2}


def test_only_the_tests_taking_over_a_quarter_of_a_second_are_kept():
    import durations
    said = ['0.20s call     web-tests/test_a.py::test_fast',
            '0.25s call     web-tests/test_a.py::test_on_the_bound',
            '0.17s call     web-tests/test_a.py::test_two_parts',
            '0.14s setup    web-tests/test_a.py::test_two_parts',
            '2.00s call     web-tests/test_a.py::test_slow']
    assert durations.took(said) == {'web-tests/test_a.py::test_two_parts': 0.3, 'web-tests/test_a.py::test_slow': 2.0}


def test_a_github_call_that_fails_says_what_github_answered(monkeypatch):
    import subprocess
    monkeypatch.setattr(subprocess, 'run', lambda *a, **k: subprocess.CompletedProcess(a[0], 1, '', 'gh: Resource not accessible by integration (HTTP 403)'))
    try:
        shard.gh('repos/o/r/actions/jobs/1/logs')
    except SystemExit as e:
        assert 'jobs/1/logs' in str(e) and 'HTTP 403' in str(e)
    else:
        raise AssertionError('no failure')


def test_a_log_with_colour_codes_is_read_where_gh_would_refuse_it(monkeypatch):
    import subprocess
    calls = []

    def run(args, **k):
        calls.append(args)
        out = '--allow-escape-sequences   Allow terminal escape sequences' if args[-1] == '--help' else 'log'
        return subprocess.CompletedProcess(args, 0, out, '')
    monkeypatch.setattr(subprocess, 'run', run)
    assert shard.gh('repos/o/r/actions/jobs/1/logs') == 'log'
    assert '--allow-escape-sequences' in calls[-1]


def test_the_longest_tests_start_first_and_the_rest_keep_their_order():
    took = {'web-tests/test_a_page.py::t': 30.0, 'studies/acme/web-tests/test_b_page.py::t': 90.0}
    assert shard.longest_first(IDS, took) == ['studies/acme/web-tests/test_b_page.py::t', 'web-tests/test_a_page.py::t',
                                              'web-tests/test_units.py::t[1]', 'dev/tools/test-image/test_x.py::t',
                                              'web-tests/explore/test_e.py::t']


def test_a_run_starts_two_workers_a_core_since_the_browser_tests_mostly_wait(monkeypatch):
    monkeypatch.setattr(os, 'cpu_count', lambda: 4)
    assert shard.workers() == 8


def test_every_path_a_group_names_is_a_file_of_the_tree_and_every_pattern_matches_one():
    root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..')
    files = [os.path.relpath(f, root) for d in shard.SET for f in glob.glob(os.path.join(root, d, '**', '*'), recursive=True)]
    named = [p for g in shard.groups() for key in ('first', 'files') for p in g.get(key, [])]
    assert len(named) > 40
    literal = [p for p in named if not glob.has_magic(p)]
    assert len(literal) > 30
    assert [p for p in literal if not os.path.isfile(os.path.join(root, p))] == []
    assert [p for p in named if glob.has_magic(p) and not fnmatch.filter(files, p)] == []
