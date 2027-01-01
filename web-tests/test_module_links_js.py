"""A sandboxed frame's modules linked from their texts (web/sandbox/inside/link.js), in their own JavaScript, run under
Node (test_module_links.mjs)."""
import os

from drivers import run_driver

HERE = os.path.dirname(os.path.abspath(__file__))


def test_modules_link_from_their_texts():
    r = run_driver(os.path.join(HERE, 'test_module_links.mjs'), check=False)
    assert r.returncode == 0, r.stdout + r.stderr
