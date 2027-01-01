"""req/checks/render-cost: the frames the render counts are taken over are drawn only once the browser is at rest
(held_frames_driver.mjs)."""
import os

import pytest

from drivers import run_driver
from render_cost import HERE

pytestmark = [pytest.mark.full, pytest.mark.chromium_only]


def test_a_late_answer_is_laid_out_with_the_rest_and_added_work_is_still_counted():
    run_driver(os.path.join(HERE, 'held_frames_driver.mjs'))
