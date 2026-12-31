"""The frame a study's code runs in, as each page's HTML holds it: its policies come first and allow no network, and it
is allowed no more than scripts (test_study_frame.mjs, under Node); and its script is boot.js as it is now."""
import os

import study_frame
from drivers import run_driver

HERE = os.path.dirname(os.path.abspath(__file__))


def test_the_policy_of_a_studys_frame():
    r = run_driver(os.path.join(HERE, 'test_study_frame.mjs'), check=False)
    assert r.returncode == 0, r.stdout + r.stderr


def test_each_page_holds_the_boot_script_as_it_is():
    for name in ('web/index.html', 'web/setup.html'):
        page = study_frame.read(name)
        assert page == study_frame.filled(page, study_frame.read(study_frame.BOOT)), 'run python3 dev/tools/build/study_frame.py'


def test_both_pages_hold_the_same_frame():
    frames = [study_frame.FRAME.search(study_frame.read(name)) for name in ('web/index.html', 'web/setup.html')]
    assert all(frames) and frames[0][0] == frames[1][0]
