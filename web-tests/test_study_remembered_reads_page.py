"""req/shell/study/remembered-reads: a later visit reads the study's settings file, index file and the address's model by
the ids this device keeps for the account, beside the root's listing that validates them; a wrong id costs its read and is
never drawn, another account's ids are never used (study_remembered_reads_driver.mjs, in headless Chromium with every
answer of the Drive fake held and released by rounds)."""
import os

import pytest
from drivers import run_driver

pytestmark = pytest.mark.full

HERE = os.path.dirname(os.path.abspath(__file__))


# long: a first visit that keeps the ids and three later visits using them, each opening the image to its model, are the case itself
def test_a_later_visit_reads_the_files_it_remembers_at_once():
    run_driver(os.path.join(HERE, 'study_remembered_reads_driver.mjs'), timeout=180)
