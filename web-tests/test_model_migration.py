"""req/shell/extractions/migration: the proposal of which file of before becomes each image's model.json, from a listing of the
extractions folder alone (dev/tools/extractions/propose_models.py), against a fixture listing; it reaches no store."""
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
        {'id': 'N', 'name': 'e__55555555.needs_gt', 'folder': False},
    ],
    'subfolders': {
        # two people and a run: the newer person's file becomes the model
        'S1': [{'id': 'P1', 'name': X1, 'modified': '2026-11-20T10:00:00Z'}, {'id': 'P2', 'name': X2, 'modified': '2026-11-21T10:00:00Z'},
               {'id': 'R1', 'name': 'run_count__0.1.2.json', 'modified': '2026-11-25T10:00:00Z'}, {'id': 'T', 'name': 'notes.txt'}],
        # runs alone: the newest run's
        'S2': [{'id': 'R2', 'name': 'run_count__0.1.2.json', 'modified': '2026-11-22T10:00:00Z'},
               {'id': 'R3', 'name': 'run_count__0.1.3.json', 'modified': '2026-11-23T10:00:00Z'}],
        # a model already: nothing to rename
        'S3': [{'id': 'M', 'name': 'model.json', 'modified': '2026-11-29T10:00:00Z'}, {'id': 'G', 'name': 'gt_old@x.org.json', 'modified': '2026-11-01T10:00:00Z'}],
        'S4': [],
    },
}


def test_each_image_is_proposed_its_newest_persons_file_else_its_newest_run_as_its_model():
    p = {x['image']: x for x in pm.propose(LISTING)}
    assert list(p) == ['a__11111111', 'b__22222222', 'c__33333333', 'd__44444444']
    assert p['b__22222222']['becomes']['id'] == 'P2' and [f['id'] for f in p['b__22222222']['earlier']] == ['R1', 'P1']
    assert p['a__11111111']['becomes']['id'] == 'R3' and [f['id'] for f in p['a__11111111']['earlier']] == ['R2']
    assert p['c__33333333']['model']['id'] == 'M' and p['c__33333333']['becomes'] is None and [f['id'] for f in p['c__33333333']['earlier']] == ['G']
    assert p['d__44444444'] == {'image': 'd__44444444', 'model': None, 'becomes': None, 'earlier': []}


def test_it_prints_the_proposal_image_by_image(tmp_path):
    listing = tmp_path / 'listing.json'
    listing.write_text(json.dumps(LISTING))
    r = subprocess.run([sys.executable, SCRIPT, str(listing)], capture_output=True, text=True, check=True)
    assert r.stdout.split('\n\n')[1] == ('b__22222222\n'
                                         f'  rename {X2} (by hand, 2026-11-21T10:00:00Z) to model.json.\n'
                                         '  keep run_count__0.1.2.json (run of count 0.1.2, 2026-11-25T10:00:00Z) as an earlier file.\n'
                                         f'  keep {X1} (by hand, 2026-11-20T10:00:00Z) as an earlier file.')
    assert 'has its model already: model.json' in r.stdout and 'd__44444444\n  holds no extraction: nothing to do.' in r.stdout
    j = subprocess.run([sys.executable, SCRIPT, str(listing), '--json'], capture_output=True, text=True, check=True)
    assert [x['becomes'] and x['becomes']['id'] for x in json.loads(j.stdout)] == ['R3', 'P2', None, None]
