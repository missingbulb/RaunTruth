"""req/vascular/model/graph: the Vascular study's stored files of before `vascular/4` written again as files of now
(dev/tools/model-migration/), on hand-built files of each form the store holds, under Node."""
import json
import os

import pytest

pytestmark = pytest.mark.full
HERE = os.path.dirname(os.path.abspath(__file__))
from drivers import run_driver


@pytest.fixture(scope='module')
def out():
    r = run_driver(os.path.join(HERE, 'vascular_migration_driver.mjs'), timeout=120, check=False)
    assert r.returncode == 0, r.stderr
    return json.loads(r.stdout)


def unordered(model):
    return dict(nodes=sorted(model['nodes']), links=sorted(sorted(l[:2]) + l[2:] for l in model['links']))


def work(w):
    return dict(w, approved=sorted(w['approved'], key=str), widths=sorted(w.get('widths', [])))


IMAGE = {'name': 'acme.tif', 'sha256': 'ab' * 32, 'drive_id': 'D1', 'size': [200, 200, 4], 'um_per_px': 0.5, 'z_step_um': 1}


def test_a_file_with_a_history_keeps_it_said_as_now_and_its_model_is_the_one_it_replays_to(out):
    f, raw = out['logged'], out['logged']['raw']
    assert list(raw) == ['format', 'study', 'image', 'model', 'history', 'snapshots']
    assert raw['format'] == 'rauntruth-model/2' and raw['study'] == 'vascular/4'
    # the image's own block is kept, the stack's size and calibration beside it
    assert raw['image'] == IMAGE
    assert raw['model'] == {k: out['expected']['model'][k] for k in ('nodes', 'links')}
    # the point a tagger made is 11 and not 1,000,000, the one after it 12, and the id given twice then names the later
    # point, 13, now; a segment likewise: u1 is 8, and the u4 drawn again is 13
    assert raw['history'][0] == ['2026-11-20T08:00:00Z', 'b@y.org'] and raw['history'][1][:3] == [0, 'run', 'v9']
    assert raw['history'][2:] == [
        [1, 'draw', 4, [120.247, 40, 1]], [1, 'move', 11, 122.667, 42, 1.25], [1, 'split', 8, 0.5], [1, 'remove-bend', 12], [1, 'draw', 11, [140, 60, 2]],
        [1, 'draw', 8, [3, 0.5]], [1, 'delete-segment', [12]], [1, 'draw', 8, 14], [1, 'width', [[13, 6.2], [11, None, 'unclear']]], [1, 'approve', 2],
        [1, 'approve', [1, 2]], [1, 'review', 5, 'rejected'], [1, 'split', 13, 0.5], [1, 'checked', 'missed', 0, 0, 0, 100, 100, 3, {'area': 0}]]
    assert [[a['type'], {k: v for k, v in a.items() if k not in ('type', 'at', 'by', 'session')}] for a in f['actions'][1:]] == out['now']
    text = json.dumps(raw)
    assert '1000000' not in text and '"u1"' not in text and '"s1"' not in text
    assert f['replay'] == 'verified' and f['again']
    assert f['work'] == out['expected']['work']


def test_a_file_with_no_history_gets_one_session_holding_its_model_and_what_a_person_did_on_it(out):
    f, raw = out['bare'], out['bare']['raw']
    assert raw['format'] == 'rauntruth-model/2' and raw['study'] == 'vascular/4' and raw['image'] == IMAGE
    # the same vessels, a vessel's ends listed before its curve points as the file of before listed them
    assert unordered(raw['model']) == unordered(out['expected']['model']) and list(raw['model']) == ['nodes', 'links']
    # one session, by the file's tagger when the file was made: the model, and the work done on it, as its base
    assert raw['history'][0] == ['2026-11-10T08:00:00Z', 'a@x.org'] and raw['history'][1][:2] == [0, 'base'] and len(raw['history']) == 2
    assert f['replay'] == 'verified' and f['again']
    assert work(f['work']) == work(out['expected']['work'])


def test_a_file_whose_history_makes_another_model_or_other_work_is_refused(out):
    assert 'points' in out['other'] and 'answered' in out['unapproved']


def test_a_file_whose_history_says_other_work_is_written_with_the_history_s_when_asked(out):
    f = out['asReplayed']
    assert f['raw']['model'] == {k: out['expected']['model'][k] for k in ('nodes', 'links')} and f['replay'] == 'verified'
    assert [1, 9] not in f['work']['approved'] and [4, 11] in f['work']['approved']


def test_what_describes_the_image_is_kept_as_the_image_gave_it(out):
    # the model's numbers are rounded to its step; the image's own calibration is not the model's to round
    assert out['calibrated']['um_per_px'] == 0.5500002475001113 and out['calibrated']['z_step_um'] == 1.2500000001


def test_a_file_of_before_opened_as_it_is_loads_as_a_base_holding_its_model(out):
    # its history names points from 1,000,000 up and segments u1, which no longer replay: the earlier actions stay on
    # the list, and the model the file held is taken whole
    assert out['opened'] == {'replay': 'mismatch', 'last': 'base', 'kept': 15, 'intact': True}
