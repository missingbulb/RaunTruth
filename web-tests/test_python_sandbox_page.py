"""req/shell/study/sandbox/algorithm: a study's Python, in its worker in the sandbox. Real Python, trying every way out it
has, reaches nothing and keeps nothing (hostile_python_driver.mjs); one that fails, loops, never answers or stops costs
the page nothing, and each study has a Python of its own (python_stopped_driver.mjs, its Python stood in)."""
import os

import pytest
from drivers import run_driver

pytestmark = pytest.mark.full

HERE = os.path.dirname(os.path.abspath(__file__))


def test_python_reaches_nothing():
    run_driver(os.path.join(HERE, 'hostile_python_driver.mjs'))


def test_a_python_that_does_not_answer_is_said_and_left():  # its several visits, each to a Python that fails its own way
    run_driver(os.path.join(HERE, 'python_stopped_driver.mjs'))
