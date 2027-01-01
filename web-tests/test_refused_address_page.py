"""req/shell/study/key-and-address: a members-only address refused to someone signed out is kept for the tab and opened once they
sign in (refused_address_driver.mjs, in headless Chromium against the fakes of Google, Dropbox and Drive)."""
import pytest

from test_study_runs import answers, png, run  # noqa: F401  (fixtures)

pytestmark = pytest.mark.full


# long: each case starts from a refusal of its own, a page load each
def test_an_address_refused_signed_out_opens_on_signing_in(answers):
    run('refused_address_driver.mjs', answers[0], answers[1])
