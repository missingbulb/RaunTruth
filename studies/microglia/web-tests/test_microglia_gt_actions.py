"""req/microglia/truth/actions: the study's GT actions (web/ground-truth-tasks/gt_actions.js) on a small hand-built run,
replayed by the shell's action log, run under Node (test_gt_actions.mjs)."""
import os

from drivers import run_driver

HERE = os.path.dirname(os.path.abspath(__file__))


def test_gt_actions():
    run_driver(os.path.join(HERE, 'test_gt_actions.mjs'), timeout=60)
