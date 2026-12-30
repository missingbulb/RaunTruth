"""req/shell/drive/save-policy: two devices saving one study, every change the page makes to a file against every other, and three
devices in seeded turns (saves_meeting_driver.mjs, under Node). It runs one save after another: an edit landing between a save's own
read and its write, which Google Drive cannot refuse, is beyond it."""
import json
import os

import pytest

from drivers import run_driver

pytestmark = pytest.mark.full

HERE = os.path.dirname(os.path.abspath(__file__))


def test_a_save_from_a_copy_out_of_date_leaves_what_one_up_to_date_would():
    r = run_driver(os.path.join(HERE, 'saves_meeting_driver.mjs'), *map(str, range(40)), check=False)
    assert r.returncode == 0, r.stderr
    got = json.loads(r.stdout)
    assert got['pairs'] == got['changes'] ** 2 >= 500 and got['steps'] >= 40 * 20, got
    assert not got['wrong'], '\n'.join(got['wrong'][:5])
