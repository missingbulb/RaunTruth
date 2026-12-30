"""A study's code in the sandbox (web/sandbox/, req/shell/study/sandbox), in the browser. No way out that is known is one
(sandbox_escape_driver.mjs); a study comes in, is asked and leaves, and one that fails, floods, loops or never answers
is stopped alone and can be started again (sandbox_realm_driver.mjs); and the page says so (sandboxed_study_driver.mjs)."""
import os

import pytest
from drivers import run_driver

pytestmark = pytest.mark.full

HERE = os.path.dirname(os.path.abspath(__file__))


def test_no_way_out_of_the_sandbox():
    run_driver(os.path.join(HERE, 'sandbox_escape_driver.mjs'))


def test_a_study_in_the_sandbox_comes_in_answers_and_is_stopped_alone():
    run_driver(os.path.join(HERE, 'sandbox_realm_driver.mjs'))


def test_a_study_that_does_not_answer_is_said_and_restarted():
    run_driver(os.path.join(HERE, 'sandboxed_study_driver.mjs'))
