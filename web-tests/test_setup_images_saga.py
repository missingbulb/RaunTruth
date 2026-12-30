"""req/setup/images-models, req/setup/batch, req/setup/tags-panel, req/setup/aspects, req/setup/image, req/setup/loading, req/shell/data/hidden,
req/shell/data/hidden-tags, req/shell/data/hidden-files, req/shell/study/one-file: the saga of a study's images, in headless Chromium
against a stand-in Google (setup_images_saga_driver.mjs). The study's owner reads what each card says, selects and filters the images, asks
for models of some and hides others, tags them, looks at the study as its members do and on a phone, and comes back after files changed in Drive."""
import pytest

from test_study_runs import answers, png, run  # noqa: F401  (fixtures)

pytestmark = pytest.mark.full


# long: every way of working on a study's images, each left as the next one needs it, is the case itself
def test_an_owner_goes_over_the_studys_images(answers, tmp_path):
    root = tmp_path / 'drive'
    root.mkdir()
    run('setup_images_saga_driver.mjs', answers[0], answers[1], str(root))
