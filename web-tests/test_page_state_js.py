"""req/shell/page-state: the shell's page state (web/study/page_state.js) in its own JavaScript, run under Node
(test_page_state.mjs)."""
import os

from drivers import run_driver

HERE = os.path.dirname(os.path.abspath(__file__))


def test_page_state():
    r = run_driver(os.path.join(HERE, 'test_page_state.mjs'), check=False)
    assert r.returncode == 0, r.stdout + r.stderr
