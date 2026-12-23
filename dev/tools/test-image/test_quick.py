"""req/checks/quick-loop, req/checks/quick-loop/reads: which tests the quick loop runs for a change, from the tests'
times, their categories and a map of what each read; here on maps and changes made up for each case."""
import datetime
import json
import types

import pytest

import quick

# ten tests and what each read: two pages' own files, a module all share, a folder one lists and another reads a file of
MAP = {'recorded': {'commit': 'c0', 'at': '2026-12-01'},
       'all': ['tools/hooks.py'],
       'sets': [['app/a.js'], ['app/b.js'], ['app/shared.js'], ['parts/'], ['parts/one.js'], ['**'], ['t/units.py']],
       'tests': {'t/test_a.py::test_a1': [0, 2], 't/test_a.py::test_a2': [0, 2], 't/test_b.py::test_b': [1, 2, 4],
                 't/test_c.py::test_c': [2, 3], 't/test_d.py::test_d': [2], 't/test_e.py::test_e': [2], 't/test_f.py::test_f': [2],
                 't/test_scan.py::test_every_file': [5], 't/test_units.py::test_on_the_bound': [6], 't/test_units.py::test_under': [6]}}
TOOK = {'t/test_units.py::test_on_the_bound': 3.0, 't/test_units.py::test_just_over': 3.1, 't/test_b.py::test_long': 20.0}
BROWSER = {'t/test_look_page.py'}
FILES = sorted({t.split('::')[0] for t in MAP['tests']} | BROWSER)
HELD = {'app/a.js', 'app/b.js', 'app/shared.js', 'parts/one.js', 'docs/notes.md', 'tools/hooks.py', 'README.md', 'setup.cfg',
        't/test_a.py', 'docs/guide/one.md', 'requirements.txt'}
SCAN = 't/test_scan.py::test_every_file'
NOTHING = {'all': None, 'tests': set(), 'test_files': set(), 'files': {}}


def reach(*changed, edges=None, held=frozenset()):
    return quick.reach(MAP, changed, HELD | held, edges or {})


def reached(*changed, **more):
    return sorted(reach(*changed, **more)['tests'] - {SCAN})


def test_a_changed_file_reaches_the_tests_that_read_it():
    assert reached('app/a.js') == ['t/test_a.py::test_a1', 't/test_a.py::test_a2']
    assert reach('app/a.js')['all'] is None


def test_a_file_no_test_read_reaches_none_and_is_said_so():
    out = reach('docs/notes.md')
    assert reached('docs/notes.md') == [] and out['all'] is None and list(out['files']) == ['docs/notes.md']


def test_a_test_that_lists_the_repo_through_git_is_reached_by_any_change_and_by_none_where_nothing_changed():
    assert reach()['tests'] == set()
    assert SCAN in reach('docs/notes.md')['tests']
    assert SCAN in reach('parts/two.js')['tests']


def test_a_change_under_every_test_reaches_them_all():
    # read by the run itself; what no test reads but every one runs on
    for path in ('tools/hooks.py', 'requirements.txt'):
        assert reach(path)['all'], path
        assert all(map(quick.picks(MAP, reach(path)), MAP['tests']))
    assert reach('README.md')['all'] is None


def test_a_changed_test_file_reaches_its_tests_the_ones_the_map_has_not_met_too():
    reaches = quick.picks(MAP, reach('t/test_a.py'))
    assert reaches('t/test_a.py::test_a1') and reaches('t/test_a.py::test_a3') and not reaches('t/test_b.py::test_b')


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
    assert reached('t/test_new.py') == [] and reached('t/new_helper.py') == ['t/test_units.py::test_on_the_bound', 't/test_units.py::test_under']


def test_a_new_file_where_no_test_reads_anything_reaches_none():
    assert reached('docs/new.md') == []
    assert reach('docs/new.md')['all'] is None


def test_with_no_map_every_test_is_reached_and_with_one_a_test_it_has_not_met():
    assert quick.picks(None, NOTHING)('t/test_a.py::test_a1')
    assert quick.picks(MAP, NOTHING)('t/test_a.py::test_new') and not quick.picks(MAP, NOTHING)('t/test_a.py::test_a1')


def test_the_files_run_hold_a_reached_test_or_one_the_map_has_not_met_and_never_a_browsers():
    run = lambda found, out, more=(): quick.files_of([*FILES, *more], found, out, BROWSER)
    assert run(MAP, reach('app/a.js')) == ['t/test_a.py', 't/test_scan.py']
    assert run(MAP, NOTHING, ['t/test_new.py']) == ['t/test_new.py']
    assert run(MAP, reach('t/test_look_page.py', 't/test_d.py')) == ['t/test_d.py', 't/test_scan.py']
    assert run(None, NOTHING) == [f for f in FILES if f not in BROWSER]


def test_a_name_finds_the_files_holding_a_test_so_named_a_browsers_too():
    text = {'t/test_look_page.py': 'def test_the_look():\n    pass\n', 't/test_b.py': '    def test_long(self):\n        look()\n'}
    named = lambda *patterns: quick.named_files(sorted(text), patterns, text.__getitem__)
    assert named('look') == ['t/test_look_page.py']
    assert named('test_b.py::test_long[a case]') == ['t/test_b.py']
    assert named('test_long', 'the_look') == sorted(text)
    assert named() == [] and named('nowhere') == []


def test_a_changed_test_file_says_what_of_it_runs_only_by_name():
    assert quick.left_out(reach('t/test_look_page.py', 't/test_b.py', 't/test_a.py'), BROWSER, TOOK) == ['t/test_b.py::test_long', 't/test_look_page.py']
    assert quick.left_out(reach('app/b.js'), BROWSER, TOOK) == []


def test_the_maps_age_is_counted_from_the_day_its_commit_was_made():
    assert quick.age(MAP, today=datetime.date(2026, 12, 15)) == 14


def test_a_green_quick_loop_over_its_minute_says_it_should_be_optimized_and_no_other_run_does():
    over = quick.LIMIT + 0.1
    assert 'optimiz' in quick.slow_note(0, over, plain=True)
    assert str(round(over)) in quick.slow_note(0, over, plain=True)
    # exactly on the minute is within it
    assert quick.slow_note(0, quick.LIMIT, plain=True) is None
    # a red run, and a run made longer on purpose (--with), say nothing of the time
    assert quick.slow_note(1, over, plain=True) is None
    assert quick.slow_note(0, over, plain=False) is None


@pytest.fixture
def collected(tmp_path, monkeypatch):
    """The ids the plugin keeps of those collected, under a plan; every_loop, the ids so marked."""
    monkeypatch.setattr(quick, 'browser_files', lambda: BROWSER)
    monkeypatch.setattr(quick.shard, 'took', lambda: TOOK)

    def run(ids, out=NOTHING, found=None, named=(), every_loop=()):
        plan = tmp_path / 'plan.json'
        plan.write_text(json.dumps({'found': found, 'named': list(named), 'reached': {k: sorted(v) if isinstance(v, set) else v for k, v in out.items()}}))
        monkeypatch.setenv('QUICK_PLAN', str(plan))
        gone = []
        config = types.SimpleNamespace(hook=types.SimpleNamespace(pytest_deselected=lambda items: gone.extend(items)))
        items = [types.SimpleNamespace(nodeid=i, get_closest_marker=lambda name, i=i: name == 'every_loop' and i in every_loop or None) for i in ids]
        quick.pytest_collection_modifyitems(config, items)
        assert sorted(i.nodeid for i in gone) == sorted(set(ids) - {i.nodeid for i in items})
        return [i.nodeid for i in items]
    return run


def test_a_test_past_three_seconds_or_a_browsers_is_not_the_loops_and_one_never_timed_is(collected):
    ids = ['t/test_units.py::test_on_the_bound', 't/test_units.py::test_just_over', 't/test_new.py::test_untimed', 't/test_look_page.py::test_the_look']
    assert collected(ids) == ['t/test_units.py::test_on_the_bound', 't/test_new.py::test_untimed']


def test_a_run_keeps_only_what_the_change_reaches(collected):
    assert collected(list(MAP['tests']), reach('app/a.js'), MAP) == ['t/test_a.py::test_a1', 't/test_a.py::test_a2', SCAN]


def test_a_named_test_runs_long_a_browsers_or_unreached_as_it_is(collected):
    ids = ['t/test_look_page.py::test_the_look', 't/test_b.py::test_long', 't/test_d.py::test_d', 't/test_e.py::test_e']
    assert collected(ids, NOTHING, MAP, named=['the_look', 'test_long', 'test_d.py']) == ids[:3]


def test_a_case_of_a_test_the_times_name_whole_is_as_long_as_the_whole(collected):
    # test_long was one test of 20 s when the times were taken, and is two cases now
    assert collected(['t/test_b.py::test_long[one]', 't/test_b.py::test_long[two]', 't/test_units.py::test_on_the_bound[1]']) == ['t/test_units.py::test_on_the_bound[1]']


def test_a_long_test_marked_for_the_loop_runs_where_the_change_reaches_it_and_its_unmarked_neighbour_does_not(collected):
    ids = ['t/test_b.py::test_long', 't/test_units.py::test_just_over']
    met = {**MAP, 'tests': {**MAP['tests'], ids[0]: [1]}}
    assert collected(ids, quick.reach(met, ['app/b.js'], HELD, {}), met, every_loop={ids[0]}) == ids[:1]
    assert collected(ids, quick.reach(met, ['app/a.js'], HELD, {}), met, every_loop={ids[0]}) == []


def test_a_run_with_no_plan_keeps_every_test(monkeypatch):
    monkeypatch.delenv('QUICK_PLAN', raising=False)
    items = [types.SimpleNamespace(nodeid='t/test_look_page.py::test_the_look')]
    quick.pytest_collection_modifyitems(None, items)
    assert len(items) == 1


def test_a_moved_file_is_changed_under_both_its_names_and_was_there_under_the_old(tmp_path):
    git = lambda *a: quick.reads.git('-c', 'user.name=t', '-c', 'user.email=t@example.com', *a, root=str(tmp_path))
    git('init', '-q')
    (tmp_path / 'old.js').write_text('one line to move\n' * 9)
    git('add', '.')
    git('commit', '-qm', 'one')
    git('mv', 'old.js', 'new.js')
    (tmp_path / 'more.js').write_text('')
    assert quick.change(str(tmp_path)) == (['more.js', 'new.js', 'old.js'], {'old.js'})


def test_a_change_no_test_of_the_loop_reads_ends_well_and_a_name_no_test_has_does_not(monkeypatch, capsys):
    monkeypatch.setattr(quick, 'planned', lambda named: (MAP, None, NOTHING, [], BROWSER))
    assert quick.run_tests((), []) == 0
    assert quick.run_tests(('nowhere',), []) != 0
    assert 'nowhere' in capsys.readouterr().out


def test_failed_reruns_the_tests_that_failed_last_alone_and_with_none_the_quick_loop(tmp_path, monkeypatch):
    cache = tmp_path / 'lastfailed'
    cache.write_text(json.dumps({'t/test_b.py::test_b': True, 't/test_scan.py::test_every_file': True}))
    ran, loops = [], []
    monkeypatch.setattr(quick.subprocess, 'run', lambda cmd, **kw: ran.append(cmd) or types.SimpleNamespace(returncode=1))
    monkeypatch.setattr(quick, 'run_tests', lambda named, more: loops.append(more) or 0)
    assert quick.run_failed(['-x'], str(cache)) == 1
    assert loops == [] and ran[0][ran[0].index('--lf'):] == ['--lf', '--lfnf', 'none', '-x']
    # a run that failed nothing leaves the file empty, and one never made leaves none: the quick loop runs
    cache.write_text('{}')
    assert quick.run_failed(['-x'], str(cache)) == 0
    assert quick.run_failed([], str(tmp_path / 'none')) == 0
    assert loops == [['-x'], []] and len(ran) == 1


@pytest.mark.parametrize('plugin', [quick, quick.reads], ids=['quick', 'reads'])
def test_pytest_takes_it_as_a_plugin(plugin):
    # pytest reads every pytest_* name of a plugin as a hook, and stops the run at one it does not know
    manager = pytest.PytestPluginManager()
    manager.register(plugin)
    manager.check_pending()
