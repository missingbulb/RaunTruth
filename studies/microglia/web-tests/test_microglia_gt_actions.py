"""req/microglia/truth/actions: the study's GT actions (web/model/gt_actions.js) on a small hand-built run,
replayed by the shell's action log, run under Node (test_gt_actions.mjs)."""
import os

from drivers import run_driver

HERE = os.path.dirname(os.path.abspath(__file__))


def test_gt_actions():
    run_driver(os.path.join(HERE, 'test_gt_actions.mjs'), timeout=60)


def test_walk():
    """req/microglia/truth/walk-pure: where the walk stands next, from the model and the view state alone (test_walk.mjs)."""
    run_driver(os.path.join(HERE, 'test_walk.mjs'), timeout=60)
