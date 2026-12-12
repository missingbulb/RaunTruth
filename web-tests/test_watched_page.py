"""req/shell/study/watched, req/shell/study/drag-preview: TestStudy's page drawn from the shell's watched state, in
headless Chromium (watched_page_driver.mjs): what each action draws, a drag shown as a preview, and a part's shell
narrowed."""
import pytest

from render_cost import studies_list
from test_study_runs import run

pytestmark = [pytest.mark.full, pytest.mark.chromium_only]


# over 3 s on CI's runner: the page opened once, as a person opens it, its image and model loaded, and every check made
# on that one page
def test_teststudy_is_drawn_from_the_watched_state(tmp_path):
    run('watched_page_driver.mjs', studies_list(tmp_path))
