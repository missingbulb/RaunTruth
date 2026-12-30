"""req/shell/annotate/choice, req/shell/annotate/clear, req/shell/annotate/no-save, req/shell/annotate/survives, req/shell/left-bar/shells,
req/shell/ground-truth/save-draft, req/shell/ground-truth/draft-offer, req/shell/ground-truth/history, req/shell/ground-truth/history-file,
req/shell/image/keys, req/shell/storage/manage: the saga of a tagger's days on TestStudy, in headless Chromium against a stand-in Google
(tagger_saga_driver.mjs). They open an image with a model, change it, start another from nothing, correct it, undo and redo, follow it in the
Edit History, hand it in, and find their work kept another day; then signed out, without the right to save, and with a store that fails."""
import numpy as np
import pytest
from PIL import Image

from test_study_runs import answers, png, run  # noqa: F401  (fixtures)

pytestmark = pytest.mark.full


@pytest.fixture(scope='module')
def others(tmp_path_factory):
    """Four more grey images, each with a square of its own, so that each has a SHA-256 of its own."""
    folder = tmp_path_factory.mktemp('others')
    paths = []
    for k, name in enumerate(('other', 'yesterday', 'long', 'old')):
        a = np.zeros((60, 80), np.uint8)
        a[5:15, 60 - 10 * k:75 - 10 * k] = 220
        paths.append(str(folder / f'{name}.png'))
        Image.fromarray(a).save(paths[-1])
    return paths


# long: a tagger's days on the page, each step standing on the ones before it
def test_a_taggers_days(answers, png, others, tmp_path):
    root = tmp_path / 'drive'
    root.mkdir()
    run('tagger_saga_driver.mjs', answers[0], answers[1], str(root), png, *others)
