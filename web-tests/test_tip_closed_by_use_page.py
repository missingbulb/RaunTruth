"""An unsupported case (req/checks/unsupported, req/shell/image/tips): a tip closed by using what it teaches stays on
the device, and the user's other devices still show it (tip_closed_by_use_driver.mjs, in headless Chromium, against a
stand-in for Google)."""
from test_study_runs import answers, png, run  # noqa: F401  (fixtures)
import pytest

pytestmark = pytest.mark.full


@pytest.mark.unsupported(issue=1693, why='a tip closed by use saves no settings, so another device of the user still shows it')
def test_a_tip_closed_by_use_is_kept_on_the_device_alone(png, answers):
    run('tip_closed_by_use_driver.mjs', answers[0], png, answers[1])
