"""req/shell/load/from: a visitor not signed in opens a drawn sample of every format a study may accept (study_samples.py)
from the recently opened, in one page of TestStudy told to accept them all, in headless Chromium against a stand-in Google
(every_format_driver.mjs). It catches a format the page cannot open from Drive; not a real file unlike the drawn ones, nor
the other ways a visitor reaches an image, which the shell's own tests drive. A cellSens .vsi opens only beside its folder
of pixels, found through the study's index, so it is test_cellsens.py's, opened from the Open Image dialog."""
import json

import pytest

import study_samples
from test_study_runs import answers, png, run  # noqa: F401  (fixtures)

pytestmark = pytest.mark.full


def test_every_format_opens_whole(tmp_path, answers):  # noqa: F811  (pytest passes the imported fixture by its name)
    root = tmp_path / 'drive'
    root.mkdir()
    samples = {e: study_samples.draw(str(root), e) for e in study_samples.FORMATS if e != '.vsi'}
    (tmp_path / 'samples.json').write_text(json.dumps(samples), encoding='utf-8')
    run('every_format_driver.mjs', answers[0], answers[1], str(root), str(tmp_path / 'samples.json'))
