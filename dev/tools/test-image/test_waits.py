"""waits.py: a page test waiting more than it may is named, and only then (req/checks/test-waits)."""
import json

import waits


def run(*tests):
    """a run's output: each (test, seconds, ledger ms) as pytest's durations line and the ledger's WAITS line"""
    lines = []
    for test, s, ms in tests:
        lines.append(f'{s:.2f}s call     {test}\n')
        if ms is not None:
            lines.append(f'WAITS {test} ' + json.dumps({'took': s, 'ms': ms, 'n': {}}) + '\n')
    return waits.parse(lines)


def named(*tests):
    return [t for t, *_ in waits.over(*run(*tests))]


def test_a_test_waiting_over_a_fifth_of_its_time_is_named():
    assert named(('t.py::slow', 10, {'debounce': 1500, 'sleep': 600, 'steps': 7900})) == ['t.py::slow']


def test_exactly_a_fifth_is_not():
    assert named(('t.py::fine', 10, {'debounce': 2000, 'steps': 8000})) == []


def test_a_short_test_is_named_from_the_floor_up():
    assert named(('t.py::short', 2, {'poll': 499, 'steps': 1501})) == []
    assert named(('t.py::short', 2, {'poll': 500, 'steps': 1500})) == ['t.py::short']


def test_work_and_unavoidable_sleeps_are_not_waiting():
    assert named(('t.py::busy', 10, {'work:drive.js': 5000, 'justified:user-activation': 5000})) == []


def test_the_table_tells_each_band_whole_with_python_for_the_rest():
    rows = dict(waits.by_band(*run(('t.py::page', 12, {'launch': 1000, 'debounce': 3000, 'steps': 6000}), ('t.py::plain', 0.5, None))))
    assert (rows['10-20 s']['debounce'], rows['10-20 s']['start'], rows['10-20 s']['python']) == (3, 1, 2)
    assert rows['0-1 s']['python'] == 0.5


def test_a_test_whose_id_holds_a_space_is_read_whole():
    seconds, ledger = run(('t.py::page[no hints]', 10, {'debounce': 3000, 'steps': 7000}))
    assert seconds == {'t.py::page[no hints]': 10.0}
    assert ledger['t.py::page[no hints]']['ms']['debounce'] == 3000


def ledgered(test, s, ms, where):
    return [f'{s:.2f}s call     {test}\n', f'WAITS {test} ' + json.dumps({'took': s, 'ms': ms, 'n': {}, 'where': where}) + '\n']


def test_each_test_falls_in_the_group_its_path_says():
    assert [waits.group_of(t) for t in (
        'web-tests/test_every_study_render_cost_page.py::t[acme]', 'studies/acme/web-tests/test_acme_page.py::t',
        'studies/acme/algorithm-tests/test_x.py::t', 'web-tests/test_shell_states_page.py::t[a]', 'web-tests/explore/test_explore.py::t',
        'web-tests/test_left_bar_page.py::t', 'web-tests/test_types.py::t', 'dev/tools/test-image/test_waits.py::t')] == [
        'render-cost', 'study page', 'study non-page', 'cross-study walks', 'explorer', 'shell page', 'web-tests non-page', 'tooling']


def test_a_group_counts_its_tests_too_quick_for_a_duration_as_under_the_floor():
    seconds, ledger = waits.parse(['3.00s call     web-tests/test_a_page.py::slow\n', '1.00s call     web-tests/test_a_page.py::mid\n'])
    g = waits.groups(seconds, ledger, ['web-tests/test_a_page.py::slow', 'web-tests/test_a_page.py::mid', 'web-tests/test_a_page.py::quick'])
    row = g['shell page']
    assert (row['tests'], row['quick'], row['seconds'], row['median']) == (3, 1, 4.0, 1.0)


def test_blocks_sum_each_call_site_over_the_tests_without_its_line():
    seconds, ledger = waits.parse(
        ledgered('t.py::a', 5, {'evaluate': 3000}, {'evaluate|evaluate|helper.mjs:10 read|a_driver.mjs': 2000, 'evaluate|evaluate|helper.mjs:12 read|a_driver.mjs': 1000})
        + ledgered('t.py::b', 5, {'evaluate': 500}, {'evaluate|evaluate|helper.mjs:40 read|b_driver.mjs': 500}))
    [(site, s, tests)] = waits.blocks(ledger)['page calls']
    assert (site, s, tests) == ('evaluate · helper.mjs read', 3.5, 2)


def test_the_pages_work_is_summed_by_its_name_across_the_waits_it_fell_in():
    seconds, ledger = waits.parse(ledgered('t.py::a', 5, {}, {
        'idle-other>work:shell.js#a study coming in|idle|page_until.mjs:29 idle|a_driver.mjs': 700,
        'page-wait>work:shell.js#a study coming in|until|world.mjs:71 ready|a_driver.mjs': 300,
        'page-wait>frames|until|world.mjs:71 ready|a_driver.mjs': 100}))
    assert waits.blocks(ledger)['page work by name'] == [('shell.js · a study coming in', 1.0, 1)]


def test_a_record_appends_a_row_and_keeps_the_rows_before_it(tmp_path):
    seconds, ledger = waits.parse(['3.00s call     web-tests/test_a_page.py::slow\n'])
    trend = tmp_path / 'test_timings.json'
    for wall in (100.0, 90.0):
        waits.record(trend, seconds, ledger, ['web-tests/test_a_page.py::slow'], wall=wall, what='a run', commit='abc')
    rows = json.loads(trend.read_text())['rows']
    assert [r['wall'] for r in rows] == [100.0, 90.0] and rows[1]['groups']['shell page']['seconds'] == 3.0
