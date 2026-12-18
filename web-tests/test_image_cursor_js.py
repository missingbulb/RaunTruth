"""req/shell/image/cursor: the image's cursor a study declares (web/study/image/cursor.js) in its own JavaScript, run
under Node (test_image_cursor.mjs)."""
import os

from drivers import run_driver

HERE = os.path.dirname(os.path.abspath(__file__))


def test_image_cursor():
    r = run_driver(os.path.join(HERE, 'test_image_cursor.mjs'), check=False)
    assert r.returncode == 0, r.stdout + r.stderr
