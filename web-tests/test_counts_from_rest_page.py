"""req/checks/render-cost: the counts start from a page at rest, whatever its own cadences are doing (counts_from_rest_driver.mjs)."""
import os

import pytest

from drivers import run_driver
from render_cost import HERE, studies_list

pytestmark = [pytest.mark.full, pytest.mark.chromium_only]


def test_a_tick_is_never_counted_against_an_action(tmp_path):
    run_driver(os.path.join(HERE, 'counts_from_rest_driver.mjs'), studies_list(tmp_path))
