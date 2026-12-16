"""A study's Python failing on an image reaches the page as an error message, as the real worker's does, never as an
uncaught error that leaves the run unsettled (stand_in_error_driver.mjs)."""
import json

import numpy as np
import pytest
from PIL import Image

from test_study_runs import answers, png, run  # noqa: F401  (fixtures)

pytestmark = pytest.mark.full


def test_a_study_failing_on_its_image_is_an_error_message_not_an_uncaught_one(answers, png, tmp_path):
    (tmp_path / 'drive').mkdir()
    colour = tmp_path / 'colour.png'
    Image.fromarray(np.zeros((60, 80, 3), np.uint8)).save(colour)
    live = tmp_path / 'answers.json'
    live.write_text(json.dumps({**json.load(open(answers[0], encoding='utf-8')), 'live': ['teststudy']}))
    run('stand_in_error_driver.mjs', str(live), answers[1], str(tmp_path / 'drive'), str(colour), png)
