"""req/shell/study/layout: the page's reading of a study's layout and the build's and the lab's fill in the same
places for every study."""
import json
import os
import sys

import pytest

from drivers import run_driver

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'dev', 'tools', 'build'))
import build  # noqa: E402  (the site build, which reads each study's layout as the lab does)

pytestmark = pytest.mark.full


def test_the_page_and_the_lab_complete_a_study_alike():
    dirs = list(build.study_dirs())
    page = json.loads(run_driver(os.path.join(HERE, 'study_layout_driver.mjs'), *dirs).stdout)
    assert page == [build.study_layout.read(d) for d in dirs]
