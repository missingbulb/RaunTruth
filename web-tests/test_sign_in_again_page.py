"""req/shell/account/sign-in-again: a Google sign-in that has run out asks for one click on a page-wide overlay, then the work
that waited for it carries on as planned, on the study's page and Study Setup, in headless Chromium against a stand-in Google
(sign_in_again_driver.mjs); and no flow asks on its own for another click to renew it (read as text).

How it works: besides the flows sign_in_again_driver.mjs plays in Chromium, one case walks the page's scripts to find
every flow that may ask for a sign-in.
"""
import os
import re

import numpy as np
import pytest
from PIL import Image

from test_study_runs import answers, png, run  # noqa: F401  (fixtures)

pytestmark = pytest.mark.full

HERE = os.path.dirname(os.path.abspath(__file__))
WEB = os.path.join(HERE, '..', 'web')


@pytest.fixture(scope='module')
def second(tmp_path_factory):
    """Another grey image, with other squares, so that it has a SHA-256 of its own."""
    a = np.zeros((60, 80), np.uint8)
    a[5:15, 60:75] = 220
    path = str(tmp_path_factory.mktemp('second') / 'other.png')
    Image.fromarray(a).save(path)
    return path


def test_a_run_out_sign_in_asks_once_then_goes_on(answers, png, second, tmp_path):
    root = tmp_path / 'drive'
    os.makedirs(root)
    run('sign_in_again_driver.mjs', answers[0], answers[1], str(root), png, second)


# what a flow said of its own while the sign-in waited to be renewed, before the one overlay asked for it
ASKED_APART = re.compile(r'click again to renew|Renew sign-in|waits for your sign-in|click Run again|Click Run to go on')


def test_no_flow_asks_apart_to_renew_the_sign_in():
    found = []
    for at, _, names in os.walk(WEB):
        for name in names:
            if name.endswith(('.js', '.html')):
                p = os.path.join(at, name)
                with open(p, encoding='utf-8') as f:
                    found += [f'{os.path.relpath(p, WEB)}:{k}' for k, line in enumerate(f, 1) if ASKED_APART.search(line)]
    assert not found, found
