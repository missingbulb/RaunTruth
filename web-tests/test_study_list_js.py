"""req/shell/study/own-list: the record of a person's own list of studies and its merge (web/shell/study_list.js) in its own
JavaScript, run under Node (test_study_list.mjs)."""
import os

from drivers import run_driver

HERE = os.path.dirname(os.path.abspath(__file__))


def test_study_list():
    r = run_driver(os.path.join(HERE, 'test_study_list.mjs'), check=False)
    assert r.returncode == 0, r.stdout + r.stderr
