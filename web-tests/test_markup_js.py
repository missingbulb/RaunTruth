"""req/shell/rendering/outside-text: the page's markup helper (web/base/dom.js) in its own JavaScript, run under Node
(test_markup.mjs)."""
import os

from drivers import run_driver

HERE = os.path.dirname(os.path.abspath(__file__))


def test_markup_writes_each_value_for_its_place():
    r = run_driver(os.path.join(HERE, 'test_markup.mjs'), check=False)
    assert r.returncode == 0, r.stdout + r.stderr
