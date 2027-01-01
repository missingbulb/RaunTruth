"""What each study's page costs a person: opening it, drawing a model once the algorithm has answered, showing an edit,
and moving the picture with the model on it (perf_driver.mjs), each printed as a line of the run's log and held to its
before-number (guard.py, before.json)."""
import sys

import pytest

import guard
import study_cost

# Chromium alone says what its processes have run
pytestmark = [pytest.mark.full, pytest.mark.chromium_only]


# over 3 s: nine samples of each act, which a steady number takes, and a study opened afresh for nine of them
@pytest.mark.parametrize('study', guard.STUDIES)
def test_a_study_costs_no_more_than_before(study, tmp_path, capfd):
    runs, fails = guard.held(study, lambda: study_cost.measure(study, tmp_path), guard.before())
    assert {'open', 'draw', 'edit', 'zoom', 'pan', 'zoom-rate', 'pan-rate'} <= set(runs[0])
    # to the run's own output, past pytest's capture, a worker's too: the before-numbers are read off it
    with capfd.disabled():
        print('', *guard.lines(study, runs), sep='\n', file=sys.stderr, flush=True)
    assert not fails, '\n'.join(fails)
