"""req/shell/ground-truth/history, req/shell/ground-truth/history-replay (Needs GT): the GT action log (web/shared/truth_actions.js,
under Node by truth_actions_driver.mjs against TestStudy's pure GT actions): replay, undo, redo, the check of a stored
model against its log, and the packing of a run's output. No page and no clock are involved."""
import json
import os

import pytest

pytestmark = pytest.mark.full
HERE = os.path.dirname(os.path.abspath(__file__))
from drivers import run_driver


@pytest.fixture(scope='module')
def out():
    r = run_driver(os.path.join(HERE, 'truth_actions_driver.mjs'), timeout=120, check=False)
    assert r.returncode == 0, r.stderr
    return json.loads(r.stdout)


def marks(*triples):
    return [{'id': i, 'x': x, 'y': y} for i, x, y in triples]


def test_a_replay_gives_the_model_the_actions_built(out):
    r = out['replay']
    assert r['equal'] and r['skipped'] == [] and r['dead'] == -1
    assert r['types'] == ['open', 'run', 'move-mark', 'add-mark', 'delete-mark', 'check'] and r['count'] == 4 and r['timed']
    assert r['model'] == {'threshold': 5, 'count': 2, 'marks': marks(('m1', 12, 13), ('m3', 70, 70)), 'checked': True, 'next': 4,
                          'edited': ['m1', 'm3']}


@pytest.mark.parametrize('kind', ['move-mark', 'add-mark', 'delete-mark', 'check'])
def test_undo_then_redo_returns_the_same_model_for_every_test_study_action(out, kind):
    u = out['undoRedo'][kind]
    assert u['changed'] and u['undoneIsBefore'] and u['redoneIsDone']
    assert (u['movedType'], u['redoType'], u['canRedo'], u['atEnd']) == (kind, kind, True, True)


def test_a_new_action_forgets_what_was_undone(out):
    f = out['forgets']
    assert (f['before'], f['after'], f['canRedo']) == (1, 0, False)
    assert f['types'] == ['open', 'run', 'check', 'move-mark']


def test_undo_stops_at_the_first_run(out):
    s = out['stops']
    assert s['canUndo'] is False and s['undo'] is None and s['same'] and s['types'] == ['open', 'run'] and s['floor'] == 1
    # an image only opened has nothing to undo, and no jump takes its opening away
    assert s['opened'] == {'can': False, 'undo': None, 'types': ['open']}


def test_a_second_run_replays_the_actions_after_the_first_by_id_and_skips_the_rest(out):
    s = out['second']
    # the new run's one spot is m1: m1's move lands on it; it has no m2, so m2's move is skipped
    assert s['marks'] == marks(('m1', 11, 11)) and s['next'] == 2
    assert [i for i, _ in s['skipped']] == [3] and s['types'] == 4
    # undoing the run goes back to the model on run 1, both moves in
    assert s['undoneToRun1'] and s['undoneMarks'] == marks(('m1', 11, 11), ('m2', 52, 52))


def test_two_runs_with_nothing_between_are_one(out):
    t = out['twoRuns']
    assert t['types'] == ['open', 'run'] and t['threshold'] == 9 and t['marks'] == 1 and t['undone'] == 0


def test_a_run_on_the_empty_model_with_nothing_marked_takes_its_place(out):
    r = out['runOnBlank']
    assert r['bare'] == ['open', 'run']
    assert r['marked'] == ['open', 'base', 'add-mark', 'run']
    assert r['other'] == ['open', 'base', 'run']


def test_no_action_before_a_run(out):
    r = out['refused']
    assert r['threw'] is True and r['none'] == 1


def test_an_action_on_a_missing_item_is_not_recorded(out):
    r = out['refused']
    assert r['appended'] == 0 and 'skip' in r['skip'] and 'skip' in r['delSkip']


def test_goto_equals_a_replay_of_that_many(out):
    g = out['goto']
    for n, c in g['checks'].items():
        assert c['same'] and c['len'] == min(int(n), 8) and c['undone'] == 8 - c['len'], (n, c)
    # clamped to the first action after the run, and to the whole list
    assert g['low'] == 2 and g['high'] == 8 and g['highSame']


def test_an_undo_replays_at_most_25_actions(out):
    c = out['cap']
    assert c['acts'] == 60 and c['worst']['undo'] <= 25 and c['worst']['goto'] <= 25 and c['right']


def test_the_check_says_verified_mismatch_or_none(out):
    c = out['check']
    assert c['ok'] == 'verified' and c['okSame']
    # a mismatch: the stored model wins as a base, the earlier log stays but is not replayed
    assert c['bad'] == 'mismatch' and c['badTypes'] == ['open', 'run', 'move-mark', 'base']
    assert c['badModelWins'] and c['badDead'] == 3 and c['badDeadLog'] == 3 and c['badFloor'] == 3 and c['badCanUndo'] is False
    # a log the study can no longer run is a mismatch too, and says why
    b = c['broken']
    assert b['replay'] == 'mismatch' and b['types'] == ['open', 'run', 'move-mark', 'base'] and 'no such mark' in b['error']
    assert b['at'] == 'then' and b['plain'] and c['okError'] is False
    assert c['none'] == 'none' and c['noneTypes'] == ['base']
    assert c['noneFrom'] == {'tagger': 'a@b.c', 'created': '2026-11-17T10:00:00Z'}
    # the study's image block is its own: a base keeps it, the shell's keys go
    assert set(c['noneModel']) == {'labels', 'marks', 'checked', 'image'} and c['noneModel']['image']['um_per_px'] == 0.5


def test_the_check_reads_a_file_as_its_study_loads_it(out):
    # req/shell/study/model-schema: a file saved before the study's schema verifies when its study reads it as the model replayed
    assert out['check']['older'] == 'verified'


def test_a_runs_output_packs_and_unpacks(out):
    p = out['pack']
    assert p['equal'] and p['plainLeft'] and p['keys'] == ['deflate'] and p['smaller'] and p['others'] and p['notChanged']


def test_the_hash_ignores_the_shells_keys_and_key_order(out):
    h = out['hash']
    assert h['equal'] and h['differs'] and h['hex']
    assert h['canonical'] == '{"a":{"c":[2,{"y":0,"z":1}]},"b":1}'
    assert set(h['bare']) == {'labels', 'marks', 'checked'}


def test_clear_goes_back_to_the_last_run(out):
    c = out['clear']
    assert c['types'] == ['open', 'run'] and c['undone'] == 0 and c['run'] and c['model'] and c['marks'] == 2
    assert c['base'] == ['open', 'base']


def test_no_model_is_changed_in_place(out):
    f = out['frozen']
    assert f['error'] is None and f['calls'] > 10 and f['allFrozen']


def test_an_action_keeps_its_time_or_takes_the_clock_given(out):
    c = out['clock']
    assert c['ats'] == ['T1', 'T2', 'T3', 'mine'] and c['default'] is True
    # `at` is the time: a place handed in under that name is refused
    assert c['place'] and len(c['ats']) == 4
    assert c['open']['type'] == 'open' and c['open']['study'] == 'teststudy' and c['run']['algorithm']['key'] == 'count'


def test_every_studys_gt_actions_load_without_a_page_and_export_the_seven(out):
    found = out['studies']
    # raised as each study names its GT actions
    assert len(found) >= 3 and {'teststudy', 'vascular', 'shelves'} <= set(found)
    for study, fns in found.items():
        assert fns == {n: 'function' for n in ['start', 'run', 'describe', 'where', 'document', 'load', 'final']}, study


def test_the_test_studys_model_is_final_once_its_count_is_checked(out):
    assert out['final'] == {'before': False, 'after': True, 'loaded': True}


def test_a_history_is_plain_lines_of_sessions_and_actions(out):
    # req/shell/ground-truth/history-file
    v = out['plain']
    assert v['keys'] == ['lines', 'snapshots'] and len(v['key']) == 8
    # a time is whole seconds where the action is recorded
    assert v['ats'] == ['2026-11-29T10:00:01.000Z', '2026-11-29T10:00:02.000Z', '2026-11-29T10:00:04.000Z', '2026-11-29T10:00:05.000Z']
    # one session line, when it began and who; each action the seconds since the line before; the opening is not written,
    # and a run's output is a snapshot, named by the first 8 hex digits of its hash
    assert v['lines'] == [['2026-11-29T10:00:01Z', 'a@x.org'],
                          [1, 'run', 'count', {'threshold': 5}, {'site': '0.11208.1', 'code': 'c0de' * 16}, v['key']],
                          [2, 'check', {'on': True}],
                          [1, 'delete-mark', {'mark': 'm2'}]]
    assert v['snapshot'] == {'threshold': 5, 'count': 2, 'spots': [[10, 10], [50, 50]]}
    assert v['read'] == [['run', '2026-11-29T10:00:02.000Z', 'a@x.org', '2026-11-29T10:00:01.000Z'],
                         ['check', '2026-11-29T10:00:04.000Z', 'a@x.org', '2026-11-29T10:00:01.000Z'],
                         ['delete-mark', '2026-11-29T10:00:05.000Z', 'a@x.org', '2026-11-29T10:00:01.000Z']]
    assert v['same'] and v['runBack']
    # a second person's session is lines added at the end: what was there is unchanged, the snapshot as it was
    assert v['lines2'] == [['2026-11-30T10:00:07Z', 'b@y.org'], [0, 'move-mark', {'mark': 'm1', 'to': [11, 11]}]]
    assert v['firstKept'] and v['snapshotKept'] and v['replays']
    # signed out, and a file that names nobody: a session line with no author, never an email made up
    assert v['lines3'] == [['2026-11-30T10:00:08Z'], [0, 'check', {'on': False}]] and v['unknownRead'] is None
    assert v['anon'] == [['2026-11-29T10:00:01Z'], ['2026-11-30T10:00:07Z']]
    # a base's model is a snapshot too
    assert v['base'] == [['2026-11-30T08:00:00Z'], [0, 'base', 'string', {'from': {'note': 'an old file'}}],
                         ['2026-11-30T10:00:09Z', 'a@x.org'], [0, 'check', {'on': False}]]
    assert v['baseSnapshots'] == 1 and v['baseBack']
    # versions 1 and 2 are still read, from a file and from a draft, and written plain
    assert v['v1'] and v['v1Draft'] == 4 and v['v1Rewritten'] == [None, 'run', 'check', 'delete-mark']
    assert v['v2Types'] == ['open', 'run', 'check', 'delete-mark'] and v['v2By'] == ['a@x.org'] * 4
    assert v['v2Rewritten'] == v['lines']
    assert v['v1Check'] == 'verified' and v['v2Check'] == 'verified' and v['plainCheck'] == 'verified'
    # a time that is not a whole ISO time is kept as it was; an algorithm that is not {key, params} whole
    assert v['odd'] == ['then', '2026-11-17T10:00:00Z'] and v['strange'] and v['none'] == 0


def test_a_run_records_the_version_that_made_it_and_an_old_file_says_unknown(out):
    v = out['version']
    assert v['recorded'] == {'site': '0.11121.154', 'code': 'c0de' * 16} and v['kept'] == v['recorded']
    assert v['label'] == 'site 0.11121.154, code c0dec0de'
    # a file from before has none: it still loads, its run's version is unknown and never a guess
    assert v['old'] is None and v['oldLabel'] == 'version unknown' and v['oldLoads'] == 'verified'
    assert v['notARun'] == ''


def test_a_save_holds_what_the_store_has_and_replays_the_rest_on_newer_work(out):
    # req/shell/extractions/save-safe: the store's lines are the first of ours
    s = out['safeSave']
    # the same session grown since, or the same history: held; another person's session after it, or an undo of what was
    # saved: not held; a history of no session is held by none
    assert s['grown'] and s['same'] and not s['other'] and s['onTheirs'] and not s['undone'] and not s['empty']
    # what ours holds that theirs lacks is the one move made after the save, by its author; nothing where theirs holds it all
    assert s['tail'] == [['move-mark', 'm1', 'a@x.org']] and s['none'] == 0
    # replayed on theirs, both the other's mark and the move are in the model
    assert ['m3', 70] in s['replayed'] and ['m1', 12] in s['replayed']
    assert s['last'] == {'by': 'b@y.org', 'at': '2026-11-29T10:00:05.000Z'}
    assert s['nobody']['by'] is None and s['blank'] == {'by': None, 'at': None}


def test_an_action_with_columns_is_written_by_position(out):
    # req/shell/ground-truth/history-file
    t = out['tuples']
    assert t['lines'] == [
        [0, 'move-mark', 'm1', [11, 11]], [1, 'delete-mark', 'm2'],
        # a value left off from the end where there is none; a field that is no column after every column
        [1, 'move-mark', 'm1'], [1, 'move-mark', 'm1', [1, 2], {'note': 'by eye'}], [1, 'move-mark', 'm1', None, {'note': 'nowhere'}],
        # a type with no columns keeps its fields as one object
        [1, 'check', {'on': True}],
        # the shell's own, whatever the study
        [1, 'approve', 'm1'], [1, 'approve', 'm1', {'fields': {'title': 'T'}}], [1, 'unapprove', 'm1'],
        [1, 'checked', 'missed', 0, 0, 640, 480], [1, 'unchecked', 'missed', 0, 0, 5, 640, 480, 9],
        [1, 'approve', None, {'book': 'b1', 'text': 'of before'}]]
    assert t['back'], 'read with the columns, every action is as it was made'
    # without the study's columns the values stay as written, and are written back so; the shell's own are still read
    assert t['unknown'] == [['move-mark', ['m1', [11, 11]]], ['delete-mark', ['m2']]] and t['rewritten'] and t['standardUnknown']
    # a line of before, its fields one object, is still read
    assert t['before'] == [{'type': 'move-mark', 'mark': 'm1', 'to': [11, 11]}, {'type': 'approve', 'id': 'm1'},
                           {'type': 'checked', 'kind': 'missed', 'box': [0, 0, 4, 4]}]
    assert t['check'] == 'verified' and t['checkBefore'] == 'verified'
    # a history stored as before the columns is still held by the one that grew from it, and what it lacks is told
    assert t['differ'] and t['extends'] and t['extendsBefore'] and t['tail'] == [['delete-mark', 'm2']]
    assert t['last'] == '2026-12-08T09:00:11.000Z'


def test_the_work_done_on_a_model_comes_from_its_history_and_is_never_written_in_it(out):
    # req/shell/study/model-schema
    w = out['work']
    assert w['given'] == {'approved': ['m1'], 'checked': []} and w['rest']
    # a history that does not replay to the model says nothing of it; nor does a study that names no work, or no history
    assert not w['mismatch'] and w['noWork'] and not w['noHistory']
    assert not w['written'] and not w['bare'] and w['sameSha']
    # a base keeps it, so a model loaded as one holds the work its history made
    assert w['base'] == {'approved': ['m1'], 'checked': []}
    assert w['mismatchBase'] == ['mismatch', 'base', {'approved': ['m1'], 'checked': []}]


def test_an_action_is_kept_as_its_study_records_it(out):
    # req/shell/ground-truth/history-file
    r = out['recorded']
    assert r['kept'] == [12, 14] and r['replayed']
    # a study that names no recorded form keeps the action as it was handed
    assert r['asHanded'] == [12.4, 13.6]


def test_an_undo_keeps_what_it_did_not_touch(out):
    # req/shell/study/watched: a list drawn item by item is drawn again only where an undo changed it
    assert out['shares'] == {'m2': True, 'whole': True, 'base': True}
