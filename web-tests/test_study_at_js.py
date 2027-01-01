"""req/shell/study/key-and-address, req/shell/study/code-entry: the study an address names (web/shell/study_at.js) in its
own JavaScript, run under Node on the Drive fake (test_study_at.mjs)."""
import os

from drivers import run_driver

HERE = os.path.dirname(os.path.abspath(__file__))


def test_study_at():
    r = run_driver(os.path.join(HERE, 'test_study_at.mjs'), check=False)
    assert r.returncode == 0, r.stdout + r.stderr
