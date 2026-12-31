"""What a study's SVG drawing may hold (web/sandbox/svg_allowed.js; req/shell/study/sandbox/drawings/svg), run under Node
(test_svg_allowed.mjs): all that is on the list comes through as it was sent, and anything else has the drawing refused."""
import os

from drivers import run_driver

HERE = os.path.dirname(os.path.abspath(__file__))


def test_only_what_is_on_the_list_is_drawn():
    r = run_driver(os.path.join(HERE, 'test_svg_allowed.mjs'), check=False)
    assert r.returncode == 0, r.stdout + r.stderr
