"""req/nor/model/nodes: the NoR Finder's files of before `nor/2` written again as files of now
(dev/tools/model-migration/), on hand-built files of each form a computer may still hold, under Node. The store held
none on 2026-12-08."""
import json
import os

import pytest

pytestmark = pytest.mark.full
HERE = os.path.dirname(os.path.abspath(__file__))
from drivers import run_driver

IMAGE = {'name': 'slide.tif', 'sha256': 'ab' * 32, 'width': 400, 'height': 300, 'um_per_px': 0.17, 'location': {'source': 'drive', 'id': 'D1'}}


@pytest.fixture(scope='module')
def out():
    r = run_driver(os.path.join(HERE, 'nor_migration_driver.mjs'), timeout=120, check=False)
    assert r.returncode == 0, r.stderr
    return json.loads(r.stdout)


def test_a_file_with_a_history_keeps_it_said_as_now_and_its_model_is_the_one_it_replays_to(out):
    f, raw = out['logged'], out['logged']['raw']
    assert list(raw) == ['format', 'study', 'image', 'model', 'history', 'snapshots']
    assert (raw['format'], raw['study'], raw['image'], f['replay']) == ('rauntruth-model/2', 'nor/2', IMAGE, 'verified')
    # the finalists left and the added NoR, each a number, its length line and its red rectangle; the rejected one absent
    assert raw['model'] == {'nodes': [[1, 5, 10, 15, 10, 8, 8, 12, 12], [2, 45, 50, 55, 50, 48, 48, 52, 52], [4, 23, 70, 37, 70, 28, 68, 32, 72],
                                      [6, 195, 100, 205, 100, 198, 98, 202, 102]]}
    lines = raw['history']
    assert lines[0] == ['2026-11-20T08:00:00Z', 'b@y.org'] and lines[1][:5] == [0, 'run', 'tl', {'reach': 2}, 3]
    # c1 is node 1, u1 the node after the run's five, a verdict the shell's own, a checked area the shell's check
    assert lines[2:] == [[0, 'approve', 1], [0, 'delete', 3], [0, 'move', 4, [23, 70, 37, 70, 28, 68, 32, 72], {'line': 'length'}], [0, 'approve', 4],
                         [0, 'unapprove', 4], [0, 'approve', 2], [0, 'add', 6, [195, 100, 205, 100, 198, 98, 202, 102]], [0, 'approve', 6],
                         [0, 'checked', 'missed', 0, 0, 200, 150, {'area': 0}], [0, 'checked', 'missed', 200, 0, 400, 150, {'area': 1}],
                         [0, 'unchecked', 'missed', 200, 0, 400, 150, {'area': 1}]]
    assert f['work'] == dict(approved=[1, 2, 6], checked=[dict(kind='missed', box=[0, 0, 200, 150])])


def test_a_file_with_no_history_gets_its_model_as_a_base_and_its_verdicts_as_actions(out):
    f, raw = out['bare'], out['bare']['raw']
    assert f['replay'] == 'verified' and f['types'] == ['base', 'approve', 'approve', 'approve', 'checked']
    # a NoR known by its place alone has all four points there; a person's own NoR counts on from the largest number
    assert raw['model'] == {'nodes': [[1, 5, 10, 15, 10, 8, 8, 12, 12], [4, 25, 70, 35, 70, 28, 68, 32, 72], [7, 300, 200, 300, 200, 300, 200, 300, 200],
                                      [8, 195, 100, 205, 100, 198, 98, 202, 102]]}
    assert raw['history'][0] == ['2026-11-20T08:00:00Z', 'b@y.org']
    assert f['work'] == dict(approved=[1, 7, 8], checked=[dict(kind='missed', box=[0, 0, 200, 150])]), 'the NoR left unchecked is a node, and not approved'


def test_a_file_whose_history_makes_another_model_is_refused(out):
    assert 'does not replay to its model: the nodes' in out['wrong']
