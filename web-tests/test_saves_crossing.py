"""req/shell/drive/save-check: four devices saving one study at the same moment, the requests of them all interleaved by a seed, one
tab closed at any moment in every other run, and a page of before changing a file as it stands (saves_crossing_driver.mjs, under Node). Every change is in the files at the end."""
import json
import os

import pytest

from drivers import run_driver

pytestmark = pytest.mark.full

HERE = os.path.dirname(os.path.abspath(__file__))
# in the last, two devices each make the study its index file, and the one not taken up is written once more
SEEDS = [*range(59), 88]
RUNS = len(SEEDS)


def test_no_change_is_lost_however_the_saves_cross():
    r = run_driver(os.path.join(HERE, 'saves_crossing_driver.mjs'), 'keeps', *map(str, SEEDS), check=False)
    assert r.returncode == 0, r.stderr
    got = json.loads(r.stdout)
    # the runs crossed, and closed tabs, as they were meant to
    assert got['runs'] == RUNS and got['saves'] > 15 * RUNS and got['clashes'] > 20 * RUNS and got['closed'] > RUNS / 3 and got['strangers'] > RUNS, got
    assert got['left'] == 0, 'a save that is done is still noted as under way'
    assert not got['wrong'], '\n'.join(got['wrong'][:5])


def test_nor_where_the_store_refuses_a_save_made_from_an_older_file():
    r = run_driver(os.path.join(HERE, 'saves_crossing_driver.mjs'), 'refuses', *map(str, SEEDS), check=False)
    assert r.returncode == 0, r.stderr
    got = json.loads(r.stdout)
    assert got['runs'] == RUNS and got['saves'] > 15 * RUNS and got['refused'] > 3 * RUNS and got['closed'] > RUNS / 3 and got['strangers'] > RUNS, got
    assert got['left'] == 0, 'a save that is done is still noted as under way'
    assert not got['wrong'], '\n'.join(got['wrong'][:5])
