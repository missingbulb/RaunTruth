"""req/shell/support-requests: one click asking for what the page lacks (web/shell/support_request.js) in its own
JavaScript, run under Node (test_support_request.mjs)."""
import os

from drivers import run_driver

HERE = os.path.dirname(os.path.abspath(__file__))


def test_support_request():
    r = run_driver(os.path.join(HERE, 'test_support_request.mjs'), check=False)
    assert r.returncode == 0, r.stdout + r.stderr
