"""What a study's logic sends of what it draws, and a picture of pixels as the page takes it, run under Node
(test_study_drawings.mjs; req/shell/study/sandbox/drawings, req/shell/study/sandbox/drawings/mask, req/shell/study/sandbox/view-changes)."""
import os

from drivers import run_driver

HERE = os.path.dirname(os.path.abspath(__file__))


def test_a_layer_is_sent_as_what_changed_of_it():
    r = run_driver(os.path.join(HERE, 'test_study_drawings.mjs'), check=False)
    assert r.returncode == 0, r.stdout + r.stderr
