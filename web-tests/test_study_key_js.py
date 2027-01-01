"""req/shell/study/key-and-address: a study's key and its addresses (web/shell/study_key.js) in its own JavaScript, run
under Node (test_study_key.mjs)."""
import os

from drivers import run_driver

HERE = os.path.dirname(os.path.abspath(__file__))


def test_study_key():
    r = run_driver(os.path.join(HERE, 'test_study_key.mjs'), check=False)
    assert r.returncode == 0, r.stdout + r.stderr
