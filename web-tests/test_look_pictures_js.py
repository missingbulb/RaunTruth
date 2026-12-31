"""A study's pictures of its looks (web/sandbox/look_pictures.js; req/setup/settings/looks, req/shell/study/sandbox/drawings):
each study's own come through as they are written, and one holding what a picture may not is refused, run under Node
(test_look_pictures.mjs)."""
import os

from drivers import run_driver

HERE = os.path.dirname(os.path.abspath(__file__))


def test_every_studys_pictures_are_read_and_no_other_thing():
    r = run_driver(os.path.join(HERE, 'test_look_pictures.mjs'), check=False)
    assert r.returncode == 0, r.stdout + r.stderr
