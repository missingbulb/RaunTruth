"""A study's state with its code in the sandbox (req/shell/study/sandbox/state, req/shell/study/sandbox/ground-truth), both
ends under Node: a model crosses as what changed of it (test_model_change.mjs), a part is sent the keys it watches as
they change (test_snapshot_by_key.mjs) and writes those the table of writers gives it (test_view_state_writers.mjs), and
a history is replayed, undone and redone by one message each (test_asked_truth.mjs)."""
import os

import pytest

from drivers import run_driver

HERE = os.path.dirname(os.path.abspath(__file__))


@pytest.mark.parametrize('what', ['model_change', 'snapshot_by_key', 'view_state_writers', 'asked_truth'])
def test_the_state_of_a_study_in_the_sandbox(what):
    r = run_driver(os.path.join(HERE, f'test_{what}.mjs'), check=False)
    assert r.returncode == 0, r.stdout + r.stderr
