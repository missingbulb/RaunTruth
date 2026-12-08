"""req/shelves/truth/task: the Bookshelf Reader's stored files of before `shelves/2` written again as files of now
(dev/tools/model-migration/), on hand-built files of each form the store holds, under Node."""
import json
import os

import pytest

pytestmark = pytest.mark.full
HERE = os.path.dirname(os.path.abspath(__file__))
from drivers import run_driver


@pytest.fixture(scope='module')
def out():
    r = run_driver(os.path.join(HERE, 'shelves_migration_driver.mjs'), timeout=120, check=False)
    assert r.returncode == 0, r.stderr
    return json.loads(r.stdout)


def rect(x0, y0, x1, y1, turn=0):
    """A box's corners from the one at its text's top left, the text upright once the box is turned `turn` quarter turns clockwise."""
    c = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]
    return [c[(i - turn) % 4] for i in range(4)]


def test_a_file_with_no_history_gets_one_session_holding_its_model_and_its_approvals(out):
    f = out['bare']
    raw = f['raw']
    assert list(raw) == ['format', 'study', 'image', 'model', 'history', 'snapshots']
    assert raw['format'] == 'rauntruth-model/2' and raw['study'] == 'shelves/2'
    # the image's own block is kept, the photo's size beside it
    assert raw['image'] == {'name': 'shelf.png', 'sha256': 'ab' * 32, 'drive_id': 'D1', 'size': [400, 300]}
    # the book marked wrong is no book; the books are numbered in the file's order; nothing of the work is in the model
    assert raw['model'] == {'books': [{'id': 1, 'corners': rect(60, 40, 95, 280, turn=3), 'text': 'A'},
                                      {'id': 2, 'corners': rect(10, 20, 50, 280, turn=3), 'text': 'B'}]}
    # one session, by the file's tagger when the file was made: the model as a base, each approval, none missed
    assert raw['history'][0] == ['2026-11-10T08:00:00Z', 'a@x.org'] and raw['history'][1][:2] == [0, 'base']
    assert raw['history'][2:] == [[0, 'approve', 1], [0, 'approve', 2], [0, 'checked', 'missed', 0, 0, 400, 300]]
    assert f['replay'] == 'verified' and f['final'] and f['again']
    assert f['work'] == {'approved': [1, 2], 'checked': [{'kind': 'missed', 'box': [0, 0, 400, 300]}]}


def test_a_file_with_a_history_keeps_it_said_as_now_and_its_model_is_the_one_it_replays_to(out):
    f = out['logged']
    raw = f['raw']
    # each book where the history put it: the finder's in the order found, then the one added (u1 of the old file),
    # numbered after every book the finder found, the deleted third among them
    assert raw['model'] == {'books': [{'id': 1, 'corners': rect(60, 40, 95, 280, turn=3), 'text': 'Title 1'},
                                      {'id': 2, 'corners': rect(10, 20, 50, 280, turn=3), 'fields': {'title': 'Dune', 'author': 'Herbert'}},
                                      {'id': 4, 'corners': rect(330, 60, 380, 280), 'text': 'Added'}]}
    assert raw['history'][0] == ['2026-11-20T08:00:00Z', 'b@y.org'] and raw['history'][1][:3] == [0, 'run', 'r9']
    assert raw['history'][2:] == [[1, 'approve', 1], [1, 'approve', 2, {'fields': {'title': 'Dune', 'author': 'Herbert'}}], [1, 'delete', 3],
                                  [1, 'add', 4, rect(330, 60, 380, 280)], [1, 'set-text', {'book': 4, 'text': 'Added'}],
                                  [1, 'approve', 4, {'fields': {'title': 'Added'}}], [1, 'checked', 'missed', 0, 0, 400, 300]]
    assert f['replay'] == 'verified' and f['final'] and f['again']
    assert f['work'] == {'approved': [1, 2, 4], 'checked': [{'kind': 'missed', 'box': [0, 0, 400, 300]}]}


def test_a_file_whose_history_makes_another_model_or_other_work_is_refused(out):
    assert 'books' in out['other'] and 'work' in out['unapproved']
