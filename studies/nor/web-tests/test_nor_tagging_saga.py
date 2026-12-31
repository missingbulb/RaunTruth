"""req/shell/extractions/save, req/nor/downloads, req/nor/submit/progress, req/nor/summary/mask, req/nor/summary/density,
req/nor/nodes/numbering, req/nor/nodes/remembered, req/nor/truth/menu, req/nor/truth/tasks, req/nor/truth/order,
req/nor/truth/marks, req/nor/truth/keys, req/shell/ground-truth/old-stores, req/shell/views/second,
req/shell/image/proportions and R10: the saga of one slide's NoRs (nor_tagging_saga_driver.mjs, in headless Chromium
against a stand-in worker answering from real results). A tagger runs the finder, judges its nodes tile by tile, adds one
it missed, saves a file and finishes; another device takes the work up; a published study shows the slide's summary."""
from synthetic_nor import nor_image
from page_answers import SIDE, page_answers, run  # noqa: F401  (fixtures)
import pytest

pytestmark = pytest.mark.full


@pytest.fixture(scope='module')
def crop(tmp_path_factory):
    """A drawn NoR image with a node the finder finds in its first tile, so the walk opens on a node's card."""
    return nor_image(str(tmp_path_factory.mktemp('crop') / 'corner.tif'), side=SIDE, n=20, seed=21)


# long: three devices at one slide, the later ones taking up what the first left, are the case itself
def test_a_tagger_works_a_slide_tile_by_tile(crop, page_answers):
    run('nor_tagging_saga_driver.mjs', page_answers, crop)
