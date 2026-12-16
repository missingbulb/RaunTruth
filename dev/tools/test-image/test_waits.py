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
