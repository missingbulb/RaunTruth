"""req/checks/render-cost and req/shelves/truth/corner-preview (its drag scenario): the Bookshelf Reader's page held to the counts of what its actions redraw, at the usual size and ten
times it (render_cost.mjs, web-tests/render_cost.py), against render_counts.json."""
import os
import sys

import pytest

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..', 'web-tests'))
from render_cost import holds

pytestmark = [pytest.mark.full, pytest.mark.chromium_only]


def test_shelves_render_counts(tmp_path):
    holds('shelves', tmp_path)
