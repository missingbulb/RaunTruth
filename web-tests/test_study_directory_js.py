"""req/shell/study/directory, req/shell/study/code-entry: what the study directory (web/shell/study_directory.js) takes of a
settings file, and when its copy no longer matches one, in its own JavaScript under Node (test_study_directory.mjs)."""
import os

from drivers import run_driver

HERE = os.path.dirname(os.path.abspath(__file__))


def test_study_directory():
    r = run_driver(os.path.join(HERE, 'test_study_directory.mjs'), check=False)
    assert r.returncode == 0, r.stdout + r.stderr
