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


def play(case, i, answers, tmp_path):
    s = study(i)
    with open(answers[0], encoding='utf-8') as f:
        said = json.load(f)
    said['live'] = [i]
    said['ready'][i] = json.loads(s.module.ready()) if hasattr(s.module, 'ready') else {}
    out, root = tmp_path / 'answers.json', tmp_path / 'drive'
    out.write_text(json.dumps(said))
    root.mkdir()
    run_driver(os.path.join(HERE, 'every_study_page_driver.mjs'), case, i, out, answers[1], root, s.sample(tmp_path))


# over 3 s: the study's own algorithm runs, its sample opened first, as a person has it before any part shows
@each_study
def test_every_part_shows_and_an_edit_comes_back(i, answers, tmp_path):
    play('parts', i, answers, tmp_path)


# over 3 s: every gesture the study offers is taken, twice, and taken back, on the page as its run left it
@each_study
def test_every_gesture_is_taken_back(i, answers, tmp_path):
    play('gestures', i, answers, tmp_path)


# over 3 s: every step of the study's walk is answered, one after another, to the ground truth's end
@each_study
def test_the_walk_ends_with_the_ground_truth_whole(i, answers, tmp_path):
    play('walk', i, answers, tmp_path)


# over 3 s: a leak is what each round of the whole page adds, so the rounds are played whole, one after another
@pytest.mark.chromium_only
@each_study
def test_nothing_is_kept_of_what_was_closed(i, answers, tmp_path):
    play('leaks', i, answers, tmp_path)
