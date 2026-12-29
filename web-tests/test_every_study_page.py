"""req/checks/every-study: what must hold of any study's page, asked of every study by its id alone, on its own sample image
and its own Python (every_study_page_driver.mjs). A case only one study needs stays in that study's own tests."""
import json
import os

import pytest

from drivers import run_driver
from every_study import HERE, STUDIES, study
from test_study_runs import answers, png  # noqa: F401  (fixtures)

pytestmark = pytest.mark.full
each_study = pytest.mark.parametrize('i', STUDIES)


@pytest.fixture(scope='session')
def kept(tmp_path_factory):
    """Where a study's answer to its sample is kept for the next case, by the workers of this run alone."""
    base = tmp_path_factory.getbasetemp()
    folder = (base.parent if os.environ.get('PYTEST_XDIST_WORKER') else base) / 'every-study-runs'
    folder.mkdir(exist_ok=True)
    return folder


def play(case, i, answers, kept, tmp_path):
    s = study(i)
    with open(answers[0], encoding='utf-8') as f:
        said = json.load(f)
    said['live'] = [i]
    said['kept'] = str(kept)
    said['ready'][i] = json.loads(s.module.ready()) if hasattr(s.module, 'ready') else {}
    out, root = tmp_path / 'answers.json', tmp_path / 'drive'
    out.write_text(json.dumps(said))
    root.mkdir()
    run_driver(os.path.join(HERE, 'every_study_page_driver.mjs'), case, i, out, answers[1], root, s.sample(tmp_path))


# over 3 s: every gesture the study offers is taken, twice, and taken back, and its walk answered to the end, on one page, so
# that the study is opened and run once
@each_study
def test_every_part_shows_every_gesture_is_taken_back_and_the_walk_ends(i, answers, kept, tmp_path):
    play('parts', i, answers, kept, tmp_path)


# over 3 s: a leak is what each round of the whole page adds, so the rounds are played whole, one after another
@pytest.mark.chromium_only
@each_study
def test_nothing_is_kept_of_what_was_closed(i, answers, kept, tmp_path):
    play('leaks', i, answers, kept, tmp_path)
