"""req/bbb/truth/actions, req/bbb/truth/walk-pure: the study's GT actions (web/model/gt_actions.js) on a small hand-built
run, replayed by the shell's action log, and where the walk stands next from the model and the view state alone, both
under Node (test_gt_actions.mjs, test_walk.mjs)."""
import os

from drivers import run_driver

HERE = os.path.dirname(os.path.abspath(__file__))


def test_gt_actions():
    run_driver(os.path.join(HERE, 'test_gt_actions.mjs'), timeout=60)


def test_walk():
    run_driver(os.path.join(HERE, 'test_walk.mjs'))


def test_maps():
    """req/bbb/truth/marks: the run's maps read out of its bytes and painted, each layer in its colour (test_maps.mjs)."""
    run_driver(os.path.join(HERE, 'test_maps.mjs'))
