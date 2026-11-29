"""req/shell/extractions/migration, req/shell/extractions/layout: the proposal of how each image's subfolder of before moves to
the layout of one model per image, from a listing of the extractions folder alone (dev/tools/extractions/propose_models.py),
against a fixture listing; it reaches no store."""
import json
import os
import subprocess
import sys

import pytest

pytestmark = pytest.mark.full
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
SCRIPT = os.path.join(ROOT, 'dev', 'tools', 'extractions', 'propose_models.py')
sys.path.insert(0, os.path.dirname(SCRIPT))
import propose_models as pm  # noqa: E402  (dev/tools/extractions/ is not a package)

X1, X2 = 'x_' + '1' * 16 + '.json', 'x_' + '2' * 16 + '.json'
LISTING = {
    'folder': [
        {'id': 'S1', 'name': 'b__22222222', 'folder': True},
        {'id': 'S2', 'name': 'a__11111111', 'folder': True},
        {'id': 'S3', 'name': 'c__33333333', 'folder': True},
        {'id': 'S4', 'name': 'd__44444444', 'folder': True},
        {'id': 'S5', 'name': 'e__55555555', 'folder': True},
        {'id': 'N', 'name': 'e__55555555.needs_gt', 'folder': False},
        # e is migrated already: its model is in the folder, and the two folders of the layout are no image's
        {'id': 'F', 'name': 'e__55555555.json', 'folder': False},
        {'id': 'RUNS', 'name': 'Runs', 'folder': True},
        {'id': 'EARLIER', 'name': 'Earlier', 'folder': True},
    ],
    'subfolders': {
        # two people and a run: the newer person's file moves up, the run to Runs, the older person's to Earlier
        'S1': [{'id': 'P1', 'name': X1, 'modified': '2026-11-20T10:00:00Z'}, {'id': 'P2', 'name': X2, 'modified': '2026-11-21T10:00:00Z'},
               {'id': 'R1', 'name': 'run_count__0.1.2.json', 'modified': '2026-11-25T10:00:00Z'}, {'id': 'T', 'name': 'notes.txt'}],
        # runs alone: the newest run's moves up, the other to Runs
        'S2': [{'id': 'R2', 'name': 'run_count__0.1.2.json', 'modified': '2026-11-22T10:00:00Z'},
               {'id': 'R3', 'name': 'run_count__0.1.3.json', 'modified': '2026-11-23T10:00:00Z'}],
        # a model.json: it moves up, whatever is newer
        'S3': [{'id': 'M', 'name': 'model.json', 'modified': '2026-11-01T10:00:00Z'}, {'id': 'G', 'name': 'gt_old@x.org.json', 'modified': '2026-11-02T10:00:00Z'}],
        'S4': [],
        # a model in the folder already: the subfolder's model.json is an earlier file
        'S5': [{'id': 'M5', 'name': 'model.json', 'modified': '2026-11-03T10:00:00Z'}],
    },
}


def moves(p):
    return [(m['id'], m['to'], m['as']) for m in p['moves']]


def test_each_subfolder_moves_its_model_up_its_runs_to_runs_and_the_rest_to_earlier():
    p = {x['image']: x for x in pm.propose(LISTING)}
    assert list(p) == ['a__11111111', 'b__22222222', 'c__33333333', 'd__44444444', 'e__55555555']
    assert moves(p['b__22222222']) == [('P2', 'Analysis', 'b__22222222.json'), ('R1', 'Runs', 'b__22222222.count__0.1.2.json'),
                                       ('P1', 'Earlier', f'b__22222222.{X1}')]
    assert p['b__22222222']['left'] == ['notes.txt']
    assert moves(p['a__11111111']) == [('R3', 'Analysis', 'a__11111111.json'), ('R2', 'Runs', 'a__11111111.count__0.1.2.json')]
    assert moves(p['c__33333333']) == [('M', 'Analysis', 'c__33333333.json'), ('G', 'Earlier', 'c__33333333.gt_old@x.org.json')]
    assert p['d__44444444'] == {'image': 'd__44444444', 'moves': [], 'left': []}
    assert moves(p['e__55555555']) == [('M5', 'Earlier', 'e__55555555.model.json')]


def test_it_prints_a_table_to_follow_by_hand(tmp_path):
    listing = tmp_path / 'listing.json'
    listing.write_text(json.dumps(LISTING))
    r = subprocess.run([sys.executable, SCRIPT, str(listing)], capture_output=True, text=True, check=True)
    lines = r.stdout.splitlines()
    assert lines[0].split() == ['Subfolder', 'File', 'What', 'it', 'is', 'Move', 'to', 'Rename', 'to'] and set(lines[1]) <= {'-', ' '}
    rows = [[c for c in line.split('  ') if c.strip()] for line in lines[2:]]
    rows = [[c.strip() for c in r] for r in rows]
    assert rows[:3] == [['a__11111111', 'run_count__0.1.3.json', 'run of count 0.1.3, 2026-11-23T10:00:00Z', 'Analysis', 'a__11111111.json'],
                        ['a__11111111', 'run_count__0.1.2.json', 'run of count 0.1.2, 2026-11-22T10:00:00Z', 'Runs/', 'a__11111111.count__0.1.2.json'],
                        ['a__11111111', '(the subfolder)', 'empty once moved', 'delete']]
    assert ['b__22222222', '(the subfolder)', 'still holds notes.txt', 'keep'] in rows
    assert ['b__22222222', X1, 'by hand, 2026-11-20T10:00:00Z', 'Earlier/', f'b__22222222.{X1}'] in rows
    assert ['d__44444444', '(the subfolder)', 'empty once moved', 'delete'] in rows
    j = subprocess.run([sys.executable, SCRIPT, str(listing), '--json'], capture_output=True, text=True, check=True)
    assert [x['moves'][0]['id'] if x['moves'] else None for x in json.loads(j.stdout)] == ['R3', 'P2', 'M', None, 'M5']
