"""req/checks/quick-loop, req/checks/quick-loop/reads, req/checks/quick-loop/guards: which tests the quick loop runs
for a change, from the tests' times and a map of what each read; here on maps and changes made up for each case."""
import datetime
import json
import types

import quick

# seven long tests and what each read: two pages' own files, a module all share, a folder one lists and another reads a file of
MAP = {'recorded': {'commit': 'c0', 'at': '2026-12-01', 'run': None},
       'all': ['tools/hooks.py'],
       'sets': [['app/a.js'], ['app/b.js'], ['app/shared.js'], ['parts/'], ['parts/one.js'], ['**'], ['t/units.py']],
       'tests': {'t/test_a.py::test_a1': [0, 2], 't/test_a.py::test_a2': [0, 2], 't/test_b.py::test_b': [1, 2, 4],
                 't/test_c.py::test_c': [2, 3], 't/test_d.py::test_d': [2], 't/test_e.py::test_e': [2], 't/test_f.py::test_f': [2],
                 't/test_scan.py::test_every_file': [5], 't/test_units.py::test_on_the_bound': [6], 't/test_units.py::test_just_over': [6]}}
TOOK = {'t/test_a.py::test_a1': 10.0, 't/test_a.py::test_a2': 35.0, 't/test_b.py::test_b': 20.0, 't/test_c.py::test_c': 5.0,
        't/test_d.py::test_d': 5.0, 't/test_e.py::test_e': 5.0, 't/test_f.py::test_f': 5.0, 't/test_scan.py::test_every_file': 0.5,
        't/test_units.py::test_on_the_bound': 3.0, 't/test_units.py::test_just_over': 3.1}
HELD = {'app/a.js', 'app/b.js', 'app/shared.js', 'parts/one.js', 'docs/notes.md', 'tools/hooks.py', 'README.md', 'setup.cfg',
        't/test_a.py', 'docs/guide/one.md'}
SCAN = 't/test_scan.py::test_every_file'


def reach(*changed, edges=None, held=frozenset()):
    return quick.reach(MAP, changed, HELD | held, edges or {})


def reached(*changed, **more):
    return sorted(set(reach(*changed, **more)['tests']) - {SCAN})


def test_a_test_is_long_only_past_three_seconds_and_one_the_times_do_not_name_is_short():
    assert sorted(quick.long_tests({'on': 3.0, 'over': 3.1, 'under': 0.4})) == ['over']
    kept = _collected(['t/test_units.py::test_on_the_bound', 't/test_units.py::test_just_over', 't/test_new.py::test_untimed'], run={})
    assert kept == ['t/test_units.py::test_on_the_bound', 't/test_new.py::test_untimed']


def test_a_changed_file_reaches_the_tests_that_read_it():
    assert reached('app/a.js') == ['t/test_a.py::test_a1', 't/test_a.py::test_a2']
    assert reach('app/a.js')['tests']['t/test_a.py::test_a1'] == ['app/a.js']
    assert reach('app/a.js')['all'] is None


def test_a_file_no_test_read_reaches_none_and_is_said_so():
    out = reach('docs/notes.md')
    assert reached('docs/notes.md') == [] and out['all'] is None and list(out['files']) == ['docs/notes.md']


def test_a_test_that_lists_the_repo_through_git_is_reached_by_any_change():
    assert SCAN in reach('docs/notes.md')['tests']
    assert SCAN in reach('parts/two.js')['tests']


def test_a_change_under_every_test_reaches_them_all():
    # read by the run itself, the workflows and the tests' own tools, a file at the top that is not a document
    for path in ('tools/hooks.py', '.github/workflows/tests.yml', 'dev/tools/build/drivers.py', 'dev/tools/test-image/shard.py', 'setup.cfg'):
        assert reach(path)['all'], path
    assert reach('README.md')['all'] is None
    assert reach('app/a.js')['all'] is None


def test_a_test_file_among_the_tests_tools_reaches_its_own_tests_alone():
    out = reach('dev/tools/test-image/test_new.py')
    assert out['all'] is None and out['test_files'] == {'dev/tools/test-image/test_new.py'}


def test_a_changed_test_file_reaches_its_tests_the_ones_the_map_has_not_met_too():
    out = reach('t/test_a.py')
    assert sorted(set(out['tests']) - {SCAN}) == ['t/test_a.py::test_a1', 't/test_a.py::test_a2']
    run, _ = quick.pick({**TOOK, 't/test_a.py::test_a3': 4.0}, MAP, out)
    assert 't/test_a.py::test_a3' in run


def test_a_file_imported_now_by_a_file_a_test_read_reaches_that_test():
    # helper.js is no test's read: a.js began importing it after the map was recorded
    edges = {'app/a.js': {'app/helper.js'}, 'app/helper.js': {'app/deep.js'}}
    assert reached('app/deep.js', edges=edges, held={'app/deep.js'}) == ['t/test_a.py::test_a1', 't/test_a.py::test_a2']
    assert reached('app/deep.js', held={'app/deep.js'}) == []


def test_a_new_file_reaches_the_tests_that_listed_its_folder():
    # test_c listed parts/, and finds it; test_b read one file there by name, and does not
    assert reached('parts/two.js') == ['t/test_c.py::test_c']


def test_a_new_file_no_listing_finds_reaches_the_readers_of_its_nearest_neighbours():
    # nothing lists app/: its neighbours' readers; app/deep/new.js has no neighbour until app/
    readers = sorted(t for t, sets in MAP['tests'].items() if 2 in sets)
    assert len(readers) == 7
    assert reached('app/new.js') == readers
    assert reached('app/deep/new.js') == readers
    # a file the commit held is not new, whoever its neighbours are
    assert reached('docs/notes.md') == []


def test_a_new_test_file_reaches_no_reader_of_its_neighbours():
    assert reached('t/test_new.py') == [] and reached('t/new_helper.py') == ['t/test_units.py::test_just_over', 't/test_units.py::test_on_the_bound']


def test_a_new_file_where_no_test_reads_anything_reaches_none():
    assert reached('docs/new.md') == []
    assert reach('docs/new.md')['all'] is None


def test_the_quick_loop_adds_the_long_tests_of_a_file_few_of_them_read_cheapest_first_within_its_budget():
    # a.js reaches two long tests, 10 s and 35 s: the first fits the 40 s, the second would pass it
    run, left = quick.pick(TOOK, MAP, reach('app/a.js'))
    assert run == {'t/test_a.py::test_a1': 'app/a.js'}
    assert left == {'t/test_a.py::test_a2': 'app/a.js'}


def test_long_tests_summing_to_the_budget_exactly_all_run():
    took = {**TOOK, 't/test_a.py::test_a2': 30.0}
    run, left = quick.pick(took, MAP, reach('app/a.js'))
    assert sorted(run) == ['t/test_a.py::test_a1', 't/test_a.py::test_a2'] and left == {}
    run, left = quick.pick({**took, 't/test_a.py::test_a2': 30.1}, MAP, reach('app/a.js'))
    assert sorted(run) == ['t/test_a.py::test_a1']


def test_a_file_many_long_tests_read_adds_none_to_the_quick_loop_and_all_to_affected():
    # shared.js is read by seven long tests, past the five that make a change theirs
    run, left = quick.pick(TOOK, MAP, reach('app/shared.js'))
    assert run == {} and len(left) == 7
    run, left = quick.pick(TOOK, MAP, reach('app/shared.js'), every=True)
    assert len(run) == 7 and left == {}


def test_a_file_read_by_exactly_five_long_tests_is_still_theirs():
    found = {**MAP, 'tests': {t: s for t, s in MAP['tests'].items() if t not in ('t/test_a.py::test_a2', 't/test_b.py::test_b')}}
    run, _ = quick.pick(TOOK, found, quick.reach(found, ['app/shared.js'], HELD, {}))
    assert len(run) == 5


def test_a_named_long_test_runs_whatever_it_takes_and_whatever_changed():
    run, left = quick.pick(TOOK, MAP, reach('docs/notes.md'), named=['test_a2', 'test_b.py'])
    assert run == {'t/test_a.py::test_a2': 'named', 't/test_b.py::test_b': 'named'} and left == {}
    # a named test takes none of the seconds the loop adds by itself: the 35 s test still fits beside the named 10 s one
    run, left = quick.pick(TOOK, MAP, reach('app/a.js'), named=['test_a1'])
    assert run == {'t/test_a.py::test_a1': 'named', 't/test_a.py::test_a2': 'app/a.js'} and left == {}


def test_a_long_test_the_map_does_not_name_is_reached_by_every_change():
    took = {**TOOK, 't/test_new.py::test_long': 8.0}
    run, left = quick.pick(took, MAP, reach('docs/notes.md'))
    assert run == {} and list(left) == ['t/test_new.py::test_long']
    run, _ = quick.pick(took, MAP, reach('docs/notes.md'), every=True)
    assert list(run) == ['t/test_new.py::test_long']


def test_a_change_under_every_test_leaves_the_quick_loop_short_and_says_what_it_left():
    out = reach('tools/hooks.py')
    run, left = quick.pick(TOOK, MAP, out)
    assert run == {} and len(left) == 8
    assert 'whole set' in quick.said(TOOK, run, left)
    # a test file changed beside it still brings its own long tests
    run, _ = quick.pick(TOOK, MAP, reach('tools/hooks.py', 't/test_c.py'))
    assert list(run) == ['t/test_c.py::test_c']
    run, left = quick.pick(TOOK, MAP, reach('app/a.js'))
    assert 'quick.py affected' in quick.said(TOOK, run, left) and '1 long tests the change reaches did not' in quick.said(TOOK, run, left)
    assert 'did not' not in quick.said(TOOK, run, {})


def test_a_failed_long_test_the_change_does_not_reach_is_a_miss_and_no_other_is():
    failed = ['t/test_a.py::test_a1', 't/test_b.py::test_b', 't/test_scan.py::test_every_file', 't/test_units.py::test_just_over']
    # the change reaches test_a1, and a short test always runs: the other two are long and unreached
    assert quick.missed(failed, TOOK, MAP, reach('app/a.js')) == ['t/test_b.py::test_b', 't/test_units.py::test_just_over']
    # a long test the map does not name is always reached
    assert quick.missed(['t/test_new.py::test_long'], {**TOOK, 't/test_new.py::test_long': 9.0}, MAP, reach('app/a.js')) == []
    assert quick.missed(failed, TOOK, MAP, reach('tools/hooks.py')) == []


def test_the_maps_age_is_counted_from_the_day_its_commit_was_made():
    assert quick.age(MAP, today=datetime.date(2026, 12, 15)) == 14


def test_the_short_tests_time_is_what_the_times_file_gives_those_of_at_most_three_seconds():
    assert quick.short_seconds({'a': 3.0, 'b': 0.5, 'c': 3.1}) == 3.5


def test_a_green_quick_loop_over_its_minute_says_it_should_be_optimized_and_no_other_run_does():
    over = quick.LIMIT + 0.1
    assert 'optimiz' in quick.slow_note(0, over, plain=True)
    assert str(round(over)) in quick.slow_note(0, over, plain=True)
    # exactly on the minute is within it
    assert quick.slow_note(0, quick.LIMIT, plain=True) is None
    # a red run, and a run made longer on purpose (affected, --with), say nothing of the time
    assert quick.slow_note(1, over, plain=True) is None
    assert quick.slow_note(0, over, plain=False) is None


def _collected(ids, run, every_loop=()):
    """The ids the plugin keeps of those collected, in the order it leaves them, for a plan to run the long tests in run;
    every_loop, the ids marked to run in every quick loop."""
    import os
    import tempfile
    gone = []
    config = types.SimpleNamespace(hook=types.SimpleNamespace(pytest_deselected=lambda items: gone.extend(items)))
    items = [types.SimpleNamespace(nodeid=i, get_closest_marker=lambda name, i=i: name == 'every_loop' and i in every_loop or None)
             for i in ids]
    real, quick.took_here = quick.took_here, lambda: TOOK
    with tempfile.NamedTemporaryFile('w', suffix='.json', delete=False) as f:
        json.dump({'run': run, 'left': {}}, f)
    os.environ['QUICK_PLAN'] = f.name
    try:
        quick.pytest_collection_modifyitems(config, items)
    finally:
        quick.took_here = real
        del os.environ['QUICK_PLAN']
        os.unlink(f.name)
    assert sorted(i.nodeid for i in gone) == sorted(set(ids) - {i.nodeid for i in items})
    return [i.nodeid for i in items]


def test_a_run_keeps_the_short_tests_and_the_long_ones_of_its_plan_the_longest_first():
    ids = ['t/test_scan.py::test_every_file', 't/test_a.py::test_a1', 't/test_a.py::test_a2', 't/test_b.py::test_b']
    assert _collected(ids, run={'t/test_a.py::test_a1': 'named', 't/test_b.py::test_b': 'named'}) == [
        't/test_b.py::test_b', 't/test_a.py::test_a1', 't/test_scan.py::test_every_file']


def test_a_case_of_a_test_the_times_name_whole_is_as_long_as_the_whole():
    # test_b was one test of 20 s when the times were taken, and is three cases now
    ids = ['t/test_b.py::test_b[one]', 't/test_b.py::test_b[two]', 't/test_units.py::test_on_the_bound[1]']
    assert _collected(ids, run={}) == ['t/test_units.py::test_on_the_bound[1]']
    assert sorted(_collected(ids, run={'t/test_b.py::test_b': 'named'})) == ids


def test_a_long_test_marked_to_run_in_every_loop_runs_whatever_the_change_and_its_unmarked_neighbour_does_not():
    ids = ['t/test_a.py::test_a1', 't/test_a.py::test_a2']
    assert _collected(ids, run={}, every_loop={'t/test_a.py::test_a2'}) == ['t/test_a.py::test_a2']


def test_a_run_with_no_plan_keeps_every_test():
    items = [types.SimpleNamespace(nodeid='t/test_a.py::test_a2')]
    quick.pytest_collection_modifyitems(None, items)
    assert len(items) == 1


def test_failed_reruns_the_tests_that_failed_last_alone_and_with_none_the_quick_loop(tmp_path, monkeypatch):
    cache = tmp_path / 'lastfailed'
    cache.write_text(json.dumps({'t/test_b.py::test_b': True, 't/test_scan.py::test_every_file': True}))
    ran, loops = [], []
    monkeypatch.setattr(quick.subprocess, 'run', lambda cmd, **kw: ran.append(cmd) or types.SimpleNamespace(returncode=1))
    monkeypatch.setattr(quick, 'run_tests', lambda named, every, more: loops.append(more) or 0)
    assert quick.run_failed(['-x'], str(cache)) == 1
    assert loops == [] and ran[0][ran[0].index('--lf'):] == ['--lf', '--lfnf', 'none', '-x']
    # a run that failed nothing leaves the file empty, and one never made leaves none: the quick loop runs
    cache.write_text('{}')
    assert quick.run_failed(['-x'], str(cache)) == 0
    assert quick.run_failed([], str(tmp_path / 'none')) == 0
    assert loops == [['-x'], []] and len(ran) == 1
