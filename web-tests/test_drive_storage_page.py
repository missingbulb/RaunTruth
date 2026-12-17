"""req/shell/drive/storage: one storage layer answers the page's reads of the study's files, asking Drive only what it has not
been told this visit, and Drive's logo turns only for a real request (drive_storage_driver.mjs)."""
from test_study_runs import answers, png, run  # noqa: F401  (fixtures)
import pytest

pytestmark = pytest.mark.full


def test_the_page_asks_drive_once_a_visit(png, answers):
    run('drive_storage_driver.mjs', answers[0], png, answers[1])
