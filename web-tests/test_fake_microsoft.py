"""The Microsoft fake's own behaviour (fake_microsoft_driver.mjs, under Node with no browser): who reaches an item and by which way,
writes made from a file's tag, batches, links made and taken off, refusals, and the window's code traded for a token and that renewed.
A page test leans on each as it leans on Microsoft."""
import os

import pytest
from drivers import run_driver

pytestmark = pytest.mark.full

HERE = os.path.dirname(os.path.abspath(__file__))


def test_the_fake_microsoft_answers_as_its_documents_say():
    run_driver(os.path.join(HERE, 'fake_microsoft_driver.mjs'))
