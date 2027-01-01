"""req/shell/ground-truth/old-stores: which of a study's old keys the shell deletes, under Node (test_old_keys.mjs)."""
import os

from drivers import run_driver

HERE = os.path.dirname(os.path.abspath(__file__))


def test_a_study_deletes_no_key_but_its_own():
    r = run_driver(os.path.join(HERE, 'test_old_keys.mjs'), check=False)
    assert r.returncode == 0, r.stdout + r.stderr
