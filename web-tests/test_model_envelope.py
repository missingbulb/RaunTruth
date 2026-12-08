"""req/shell/extractions/file, req/shell/ground-truth/history-file: the model file's envelope (web/shared/model_file.js, under Node by
model_envelope_driver.mjs against the tests' own study): its keys, its text a line per item and per action, a file of before
it read and rewritten, and a later major refused."""
import json
import os

import pytest

pytestmark = pytest.mark.full
HERE = os.path.dirname(os.path.abspath(__file__))
from drivers import run_driver


@pytest.fixture(scope='module')
def out():
    r = run_driver(os.path.join(HERE, 'model_envelope_driver.mjs'), timeout=120, check=False)
    assert r.returncode == 0, r.stderr
    return json.loads(r.stdout)


def test_a_file_is_the_shells_envelope_with_the_model_under_its_own_key(out):
    e = out['envelope']
    assert e['keys'] == ['format', 'study', 'image', 'model', 'history', 'snapshots']
    assert e['format'] == 'rauntruth-model/2' and e['study'] == 'teststudy/1'
    assert e['image'] == {'name': 'a.png', 'sha256': 'ab' * 32, 'um_per_px': 0.5}
    # nothing of the shell's in the model
    assert e['modelKeys'] == ['checked', 'labels', 'marks']
    assert e['history'] == ['a@x.org', 'run', 'add-mark'] and e['snapshots'] == 1
    # read back, it is the document that was written, and its history replays to its model
    assert e['back'] and e['hash'] and e['check'] == 'verified'


def test_the_text_has_a_line_per_item_and_per_action_and_one_edit_changes_only_its_lines(out):
    e = out['envelope']
    assert e['markLines'] == 3 and e['actionLines'] == 2 and e['imageLine'] == 1 and e['endsWithNewline']
    # a file nobody changed is written as the same bytes
    assert e['again']
    # moving one mark: its line in the model changes and one action is added
    assert len(e['gone']) == 1 and '"m3"' in e['gone'][0]
    assert len(e['changed']) == 2 and '"m3"' in e['changed'][0] and '"move-mark"' in e['changed'][1]


def test_a_file_of_before_the_envelope_is_read_and_written_as_one(out):
    o = out['old']
    assert o['read'] and o['keys'] == ['format', 'study', 'image', 'model', 'history', 'snapshots']
    assert o['types'] == [None, 'run', 'add-mark', 'move-mark'] and o['shellKeys'] == [] and o['check'] == 'verified'
    # one with no history: who made it and when become a session holding a base
    assert o['bareLines'] == [['2026-11-20T08:00:00Z', 'b@y.org'], [0, 'base', {'from': {'tagger': 'b@y.org', 'created': '2026-11-20T08:00:00.000Z'}}]]
    assert o['bareCheck'] == 'verified' and o['bareLast'] == {'by': 'b@y.org', 'at': '2026-11-20T08:00:00.000Z'}


def test_an_envelope_of_a_later_major_is_refused(out):
    n = out['newer']
    assert 'newer version' in n['refused'] and n['minor'] == 0


def test_the_study_key_is_the_id_and_the_models_version(out):
    # a study that names its model's version says it itself
    assert out['tag'] == ['vascular/2', 'teststudy/1', 'nor/1', 'shelves/2', 'shelves/1']
