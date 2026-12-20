"""An unsupported case (req/checks/unsupported, req/shell/image/tips): a tip closed by using what it teaches waits on
the device for the user's next save, and until then their other devices still show it (tip_closed_by_use_driver.mjs, in headless Chromium, against a
stand-in for Google)."""
from test_study_runs import answers, png, run  # noqa: F401  (fixtures)
import pytest

pytestmark = pytest.mark.full


@pytest.mark.unsupported(issue=1693, why='a tip closed by use waits for the next settings save, so until then another device of the user still shows it')
def test_a_tip_closed_by_use_is_kept_on_the_device_alone(png, answers):
    run('tip_closed_by_use_driver.mjs', answers[0], png, answers[1])
