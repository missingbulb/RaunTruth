"""req/shell/study/early-reads: opening a study, each read of its Drive storage goes out as soon as what it needs is known,
the same requests as before and nothing from the root drawn before the visitor may open the study
(study_reads_order_driver.mjs, in headless Chromium with every answer of the Drive fake held and released by rounds)."""
import os

import pytest
from drivers import run_driver

pytestmark = pytest.mark.full

HERE = os.path.dirname(os.path.abspath(__file__))


def test_a_study_reads_its_storage_as_soon_as_each_read_can_go():
    run_driver(os.path.join(HERE, 'study_reads_order_driver.mjs'), timeout=180)
