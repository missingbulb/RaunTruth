"""req/setup/github-facts, req/shell/status-bar/calls: the study's model format and scorer read from the public repo, once per
study in a visit, shown as a call to GitHub in the status bar (github_facts_driver.mjs, in headless Chromium)."""
import os

import pytest
from drivers import run_driver

pytestmark = pytest.mark.full

HERE = os.path.dirname(os.path.abspath(__file__))


def test_github_facts():
    run_driver(os.path.join(HERE, 'github_facts_driver.mjs'), timeout=90)
