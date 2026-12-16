"""req/checks/ci-sets: the PR's Chromium run split across runners by what the tests cover, each runner a named group
(groups.json), every test run once, on one of them."""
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


def test_a_group_no_file_names_runs_nothing_and_a_test_no_group_names_is_said():
    assert shard.mine(IDS, 'Nobody', GROUPS) == []
    assert shard.unplaced(IDS + ['lab/test_l.py::t'], GROUPS) == ['lab/test_l.py::t']


def test_every_test_file_of_the_set_is_in_one_of_the_repos_groups():
    root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..')
    files = [os.path.relpath(f, root) for d in shard.SET for f in glob.glob(os.path.join(root, d, '**', 'test_*.py'), recursive=True)]
    assert len(files) > 100
    assert shard.unplaced([f + '::t' for f in files], shard.groups()) == []


def test_each_groups_time_is_what_its_tests_took():
    took = {'web-tests/test_a_page.py::t': 5.0, 'studies/acme/web-tests/test_b_page.py::t': 2.5, 'dev/tools/test-image/test_x.py::t': 1.0}
    assert shard.totals(took, GROUPS) == {'Pages': 5.0, 'Studies': 2.5, 'The rest': 1.0}


def test_the_workflow_reads_the_group_names_from_the_groups_file():
    assert json.loads(shard.names()) == [g['name'] for g in shard.groups()]


def test_what_each_test_took_is_read_from_a_run_that_said_every_duration():
    import durations
    said = ['============ slowest durations ============',
            '12.31s call     web-tests/test_a.py::test_x[1]',
            '0.40s setup    web-tests/test_a.py::test_x[1]',
            '3.00s call     lab/test_b.py::test_y',
            '(296 durations < 0.005s hidden.  Use -vv to show these durations.)']
    assert durations.took(said) == {'lab/test_b.py::test_y': 3.0, 'web-tests/test_a.py::test_x[1]': 12.7}


def test_groups_are_uneven_once_one_runs_more_than_a_fifth_over_the_average():
    assert shard.uneven({'a': 100, 'b': 100, 'c': 100}) == []
    # on the bound is still even: the average 100, 120 is 20% over it
    assert shard.uneven({'a': 120, 'b': 90, 'c': 90}) == []
    assert shard.uneven({'a': 125, 'b': 90, 'c': 85}) == ['a']


def test_the_full_runs_log_is_read_for_every_tests_time():
    said = ['2026-12-01T03:22:01.1234567Z ============ slowest durations ============',
            '2026-12-01T03:22:01.1234567Z 12.31s call     web-tests/test_a.py::test_x[1]',
            '2026-12-01T03:22:01.1234567Z 0.40s setup    web-tests/test_a.py::test_x[1]']
    assert shard.took_from_log('\n'.join(said)) == {'web-tests/test_a.py::test_x[1]': 12.7}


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


class Item:
    def __init__(self, nodeid, *marks):
        self.nodeid, self.marks = nodeid, marks

    def get_closest_marker(self, name):
        return name if name in self.marks else None


def test_a_test_timed_against_a_bound_runs_apart_from_the_parallel_run_and_only_there():
    items = [Item('a.py::t'), Item('b.py::fast', 'alone'), Item('c.py::t', 'full')]
    assert [i.nodeid for i in shard.apart(items, alone=False)] == ['a.py::t', 'c.py::t']
    assert [i.nodeid for i in shard.apart(items, alone=True)] == ['b.py::fast']


def test_a_run_is_the_parallel_set_then_the_tests_timed_alone_on_one_worker(monkeypatch):
    ran = []
    answers = iter([1, 0])
    monkeypatch.setattr(shard.subprocess, 'run', lambda args, env=None, **k: ran.append((args, env.get('ALONE'))) or shard.subprocess.CompletedProcess(args, next(answers)))
    assert shard.run(['pytest', 'tests', '-n', '8'], {'TIMED': '1'}) == 1
    assert ran == [(['pytest', 'tests', '-n', '8'], None), (['pytest', 'tests', '-n', '0'], '1')]


def test_the_tests_timed_against_a_bound_run_only_where_timed_is_set(monkeypatch):
    ran = []
    monkeypatch.setattr(shard.subprocess, 'run', lambda args, env=None, **k: ran.append(env.get('ALONE')) or shard.subprocess.CompletedProcess(args, 0))
    assert shard.run(['pytest', 'tests', '-n', '8'], {}) == 0
    assert ran == [None]


PLAN = {'all': None, 'tests': ['a.py::reached'], 'test_files': ['c.py'], 'mapped': ['a.py::reached', 'a.py::not_reached', 'c.py::t']}


def test_a_test_marked_reached_runs_only_where_the_change_reaches_it_or_the_map_cannot_say():
    items = [Item('a.py::reached', 'reached'), Item('a.py::not_reached', 'reached'), Item('b.py::plain'),
             Item('c.py::t', 'reached'), Item('d.py::new', 'reached')]
    # c.py's own file changed; d.py's test is one the map has not recorded
    assert [i.nodeid for i in shard.reaching(items, PLAN)] == ['a.py::reached', 'b.py::plain', 'c.py::t', 'd.py::new']
    assert len(shard.reaching(items, {**PLAN, 'all': 'web/x.js is under every test'})) == 5
    # a case of a test the map names without its parameter is reached as the test is
    assert shard.reaching([Item('a.py::not_reached[1]', 'reached')], PLAN) == []
    assert len(shard.reaching([Item('a.py::reached[1]', 'reached')], PLAN)) == 1


def test_a_run_asked_for_the_reached_tests_alone_hands_its_parts_what_the_change_reaches(monkeypatch, tmp_path):
    seen = []
    monkeypatch.setattr(shard, 'reach_plan', lambda: PLAN)
    monkeypatch.setattr(shard.subprocess, 'run', lambda args, env=None, **k: seen.append(env.get('REACHED_PLAN')) or shard.subprocess.CompletedProcess(args, 0))
    shard.run(['pytest'], {'REACHED': '1', 'TIMED': '1'}, cwd=str(tmp_path))
    assert len(seen) == 2 and seen[0] == seen[1] and json.load(open(seen[0])) == PLAN
    seen.clear()
    shard.run(['pytest'], {}, cwd=str(tmp_path))
    assert seen == [None]


def test_a_run_that_finds_no_test_in_one_part_is_judged_by_the_other():
    assert shard.verdict(5, 0) == 0 and shard.verdict(0, 5) == 0 and shard.verdict(5, 1) == 1 and shard.verdict(2, 5) == 2
    assert shard.verdict(5, 5) == 5 and shard.verdict(1, 0) == 1 and shard.verdict(0, 0) == 0


def test_every_groups_log_of_the_last_nightly_whose_groups_all_passed_is_read(monkeypatch):
    names = [g['name'] for g in shard.groups()]
    runs = {'workflow_runs': [{'id': 2, 'html_url': 'u2'}, {'id': 1, 'html_url': 'u1'}]}
    jobs = {2: [{'id': 20 + i, 'name': n, 'conclusion': 'failure' if i == 0 else 'success'} for i, n in enumerate(names)],
            1: [{'id': 10 + i, 'name': n, 'conclusion': 'success'} for i, n in enumerate(names)]
               + [{'id': 99, 'name': 'firefox - ' + names[0], 'conclusion': 'failure'}]}
    asked = []

    def gh(path):
        asked.append(path)
        if '/workflows/' in path:
            return json.dumps(runs)
        if path.endswith('/jobs?per_page=100'):
            return json.dumps({'jobs': jobs[int(path.split('/runs/')[1].split('/')[0])]})
        job = path.split('/jobs/')[1].split('/')[0]
        return f'2026-12-01T03:22:01.1234567Z ===== slowest durations =====\n2026-12-01T03:22:01.1234567Z 1.00s call  t_{job}.py::t'
    monkeypatch.setattr(shard, 'gh', gh)
    run, lines = shard.full_run_log('acme/repo')
    assert run['id'] == 1
    assert 'workflows/tests.yml/runs?branch=main&event=schedule' in asked[0]
    assert sorted(l.split()[-1] for l in lines if l.endswith('::t')) == sorted(f't_{10 + i}.py::t' for i in range(len(names)))
