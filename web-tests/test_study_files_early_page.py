"""req/shell/study/files-early: opening a study, its own files are asked for while its Drive storage is still being read
(study_files_early_driver.mjs, in headless Chromium with every answer of the Drive fake held)."""
import os

import pytest
from drivers import run_driver

pytestmark = pytest.mark.full

HERE = os.path.dirname(os.path.abspath(__file__))


def test_a_studys_own_files_are_asked_for_beside_its_drive_reads():
    run_driver(os.path.join(HERE, 'study_files_early_driver.mjs'), timeout=180)
