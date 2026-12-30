"""The guard on what a study's page costs (guard.py), on samples written here: what it passes, what it fails, what
it only reports, and the before-numbers made from a run's log."""
import json

import pytest

import guard


def sampled(ms, job=100, wait=50, n=9, steps=1):
    """n samples of an act costing ms a step beside a job costing job, each a few percent off, as a run's are."""
    off = [1, 1.02, 0.98, 1.04, 0.97, 1.01, 0.99, 1.05, 1]
    return [{'cost': {'renderer': ms * steps * off[k % 9] * 0.8, 'GPU': ms * steps * off[k % 9] * 0.2},
             'job': {'renderer': job * off[(k + 4) % 9]}, 'steps': steps, 'wait': wait} for k in range(n)]


def run(draw=200, edit=40, job=100):
    return guard.measures({'draw': sampled(draw, job), 'edit': sampled(edit, job)})


def before(*runs):
    return guard.recorded({'acme': list(runs or (run(), run()))}, 'a run')


def over(got, kept):
    return [name for name, _ in guard.over('acme', got, kept)]


def test_the_page_measured_again_unchanged_passes():
    assert over(run(), before()) == []


def test_a_page_30_percent_slower_fails():
    assert over(run(draw=260, edit=52), before()) == ['draw', 'edit']
    assert over(run(draw=260), before()) == ['draw']


def test_a_slower_machine_is_no_slower_page_and_a_faster_one_hides_none():
    assert over(run(draw=400, edit=80, job=200), before()) == []
    # in milliseconds this page is faster than before; beside the job it is 30% slower
    assert over(run(draw=130, edit=26, job=50), before()) == ['draw', 'edit']


def test_the_line_itself_passes_and_past_it_fails():
    kept = {'acme draw cost': 1.0, 'acme draw band': 5}
    got = {'draw': {'cost': 1.2}}
    assert guard.over('acme', got, kept) == []
    got['draw']['cost'] = 1.21
    assert over(got, kept) == ['draw']


def test_one_sample_far_off_changes_nothing():
    samples = sampled(200)
    samples[3]['cost'] = {'renderer': 2000}
    assert over(guard.measures({'draw': samples, 'edit': sampled(40)}), before()) == []


def test_a_measure_over_the_line_is_measured_again_and_its_lowest_counts():
    asked = []

    def again(*runs):
        left = list(runs)
        return lambda: asked.append(1) or left.pop(0)
    assert guard.held('acme', again(run(draw=260), run()), before())[1] == [] and len(asked) == 2
    asked.clear()
    # a real slowing is over each time, and no measure is taken a fourth time
    fails = guard.held('acme', again(run(draw=260), run(draw=262), run(draw=258)), before())[1]
    assert len(asked) == 3 and [f.split(':')[0] for f in fails] == ['acme draw']
    asked.clear()
    # each measure's own lowest: draw over in the first run alone, edit in the second alone
    assert guard.held('acme', again(run(draw=260), run(edit=52)), before())[1] == []


def test_a_measure_whose_runs_disagree_is_told_and_never_gated():
    kept = before(run(), run(draw=240))
    assert kept['acme draw band'] > guard.STEADY >= kept['acme edit band']
    assert over(run(draw=400, edit=52), kept) == ['edit']


def test_a_measure_that_is_only_told_is_never_gated_and_says_why():
    (name, why), *_ = guard.TOLD.items()

    def told(ms):
        return guard.measures({name: sampled(ms, steps=30), 'edit': sampled(40)})
    kept = before(told(10), told(10))
    assert over(told(20), kept) == []
    assert kept[f'acme {name} only told'] == why
    # one the runs disagree on says so too, and a gated one says nothing
    kept = before(run(), run(draw=240))
    assert 'acme draw only told' in kept and 'acme edit only told' not in kept


def test_with_no_before_numbers_nothing_is_gated():
    runs, fails = guard.held('acme', lambda: run(draw=900), None)
    # two runs, for the before-numbers to be made from
    assert fails == [] and len(runs) == 2


def test_a_measure_no_longer_taken_fails():
    got = {k: v for k, v in run().items() if k != 'edit'}
    with pytest.raises(KeyError, match='acme edit'):
        guard.over('acme', got, before())


def test_a_measure_the_before_numbers_do_not_hold_fails():
    kept = {k: v for k, v in before().items() if ' edit ' not in k}
    with pytest.raises(KeyError, match='acme edit'):
        guard.over('acme', run(), kept)


FIRST, *REST = guard.STUDIES


def logged(runs, studies=guard.STUDIES):
    """What CI's log carries of the page tests: each study's lines, a time before each, among pytest's own."""
    lines = [line for s in studies for line in guard.lines(s, runs)]
    return 'collected 5 items\n' + ''.join(f'2026-12-30T10:00:00.0000000Z {line}\n' for line in lines) + '5 passed\n'


@pytest.mark.parametrize('logs', [[[200, 206]], [[200, 204], [201, 206]]])
def test_the_before_numbers_are_made_from_the_logs(tmp_path, logs):
    names = [tmp_path / f'{k}.log' for k in range(len(logs))]
    for name, draws in zip(names, logs):
        name.write_text(logged([run(draw=d) for d in draws]))
    out = tmp_path / 'before.json'
    guard.record([str(n) for n in names], str(out))
    kept = json.loads(out.read_text())
    assert over(run(), {k.replace(FIRST, 'acme'): v for k, v in kept.items()}) == []
    assert [n for n, _ in guard.over(FIRST, run(draw=270), kept)] == ['draw']
    # one fact a line
    assert len(out.read_text().splitlines()) == len(kept) + 2


@pytest.mark.parametrize('runs, studies, says', [([run()], guard.STUDIES, f'1 runs of {FIRST}'),
                                                 ([run(), run()], REST, f'0 runs of {FIRST}')])
def test_a_log_short_of_a_run_or_a_study_records_nothing(tmp_path, runs, studies, says):
    log, out = tmp_path / 'a.log', tmp_path / 'before.json'
    log.write_text(logged(runs, studies))
    with pytest.raises(SystemExit, match=says):
        guard.record([str(log)], str(out))
    assert not out.exists()
