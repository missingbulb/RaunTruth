"""req/vascular/model/run, req/vascular/model/view, req/vascular/model/correct, req/vascular/model/ground-truth,
req/vascular/truth/tasks, req/vascular/truth/order, req/vascular/truth/marks, req/vascular/truth/keys,
req/vascular/truth/menu, req/vascular/truth/widths and req/shell/ground-truth/old-stores: the saga of one stack's ground
truth (vessel_tagging_saga_driver.mjs, in headless Chromium against a stand-in worker). A tagger runs the algorithm, looks
at its model in every view, corrects it, and answers for it tile by tile: by the cards, by keys and clicks, by the menu."""
import json
import os
import sys

import pytest
from drivers import run_driver

pytestmark = pytest.mark.full

HERE = os.path.dirname(os.path.abspath(__file__))


# long: one tagger's whole way through a stack, each tile answered on the model the tile before left, is the case itself
def test_a_tagger_works_a_stack_tile_by_tile(tmp_path):
    # the build's list of studies, which the switcher reads: made here, not left by another test's build
    sys.path.insert(0, os.path.join(HERE, '..', '..', '..', 'dev', 'tools', 'build'))
    import build
    studies = tmp_path / 'studies.json'
    studies.write_text(json.dumps(build.studies(os.path.join(HERE, '..', '..', '..'))))
    run_driver(os.path.join(HERE, 'vessel_tagging_saga_driver.mjs'), str(studies))
