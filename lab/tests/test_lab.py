"""The lab on TestStudy, against a stand-in Drive: fetching a study's images and its GT marks through its study
file, running and scoring every version, the metrics file it writes, and the speed pass's signature.

    python3 -m pytest lab

How it works: the lab is run on a copy of TestStudy against a stand-in Drive: it fetches, freezes (git in a process),
runs and scores every version and times them (perf runs each in a Python of its own), and the cases list the folders
it writes to see what was cached and what made again.
"""
import base64
import glob
import hashlib
import json
import os
import shutil
import struct
import sys
import zlib

import pytest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..'))
import fetch
import freeze
import model_file
import perf
import run
import stage as lab_stage
import study as lab_study
sys.path.insert(0, os.path.join(HERE, '..', '..', 'dev', 'tools', 'build'))
from build import study_dirs


def png(width, height, pixels):
    rows = b''.join(b'\0' + bytes(pixels[y * width:(y + 1) * width]) for y in range(height))
    chunk = lambda kind, body: struct.pack('>I', len(body)) + kind + body + struct.pack('>I', zlib.crc32(kind + body))
    return b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', width, height, 8, 0, 0, 0, 0)) + \
        chunk(b'IDAT', zlib.compress(rows)) + chunk(b'IEND', b'')


class StandInDrive:
    """Files by id, as Drive answers a link-shared download; counts what it was asked."""

    def __init__(self, files, folders=None):
        self.files, self.downloads, self.folders, self.listed = files, [], folders or {}, []

    unlistable = ()

    def listing(self, folder_id):
        """[{'id', 'name', 'folder'}] of a link-shared folder, as the real transport lists it; one named unlistable cannot be."""
        self.listed.append(folder_id)
        if folder_id in self.unlistable:
            raise fetch.CannotList('the listing page could not be read')
        return self.folders.get(folder_id, [])

    def download(self, fid, out):
        self.downloads.append(fid)
        os.makedirs(os.path.dirname(out), exist_ok=True)
        open(out, 'wb').write(self.files[fid])


STUDY_FILE_ID = 'studyfileid-unique'
sha = lambda b: hashlib.sha256(b).hexdigest()
TEN, TWENTY = png(10, 10, [200] * 10 + [0] * 90), png(10, 10, [200] * 20 + [0] * 80)


def extraction(img, count, created='2026-11-01T00:00:00Z', tagger='a@x'):
    return json.dumps(dict(image=dict(name='x.png', sha256=sha(img), drive_id='imgid-private'), created=created, tagger=tagger,
                           history=dict(actions=[dict(type='run', by=tagger)]), labels=[dict(count=count)])).encode()


INDEX_FILE_ID = 'indexdrive-private'


def put_study_file(drive, index_file=INDEX_FILE_ID, tags=None, **changes):
    """The study file, naming its index file, which holds the index and the tags."""
    doc = dict(format='rauntruth-study/3', stage='Develop', index_file=index_file,
               marks={sha(TEN): dict(locked=dict(file='gtdrive-ten', by='a@x')),
                      sha(TWENTY): dict(locked=dict(file='gtdrive-twenty', by='a@x'))})
    doc.update(changes)
    drive.files[STUDY_FILE_ID] = json.dumps({k: v for k, v in doc.items() if v is not None}).encode()
    if index_file is None:
        return
    drive.files[index_file] = json.dumps(dict(format='rauntruth-images/1', folders=[],
                                              images=[dict(id='imgdrive-ten', name='ten.png', folder='f', path=['Data'], sha=sha(TEN)),
                                                      dict(id='imgdrive-twenty', name='twenty.png', folder='f', path=['Data'], sha=sha(TWENTY))],
                                              tags=tags or dict(images={}, folders={}))).encode()


@pytest.fixture
def acme(tmp_path, monkeypatch):
    """TestStudy copied as `acme` under a scratch studies/, with two images and their marks on a stand-in Drive
    that holds only what the study file names: ten bright pixels and twenty; the second's locked model is the count of 18."""
    studies = tmp_path / 'studies'
    shutil.copytree(next(d for d in study_dirs() if os.path.basename(d) == 'teststudy'), studies / 'acme')
    monkeypatch.setattr(lab_study, 'STUDIES', str(studies))
    monkeypatch.setattr(fetch, 'STUDIES', str(studies))
    monkeypatch.setenv('RAUNTRUTH_STUDY_ACME', STUDY_FILE_ID)
    drive = StandInDrive({'imgdrive-ten': TEN, 'imgdrive-twenty': TWENTY,
                          'gtdrive-ten': extraction(TEN, 10),
                          'gtdrive-twenty': extraction(TWENTY, 18, '2026-11-02T00:00:00Z', 'b@x')})
    put_study_file(drive)
    fetch.images('acme', drive)
    return lab_study.Study('acme'), drive


def test_the_images_are_the_study_file_s_by_name_and_hash_and_the_repo_records_none(acme):
    s, drive = acme
    entries = fetch.images('acme', drive)
    assert [(e['path'], e['sha256']) for e in entries] == [('ten.png', sha(TEN)), ('twenty.png', sha(TWENTY))]
    assert not os.path.exists(os.path.join(s.dir, 'data', 'sources.json'))
    drive.downloads.clear()
    fetch.images('acme', drive)
    assert drive.downloads == [STUDY_FILE_ID, INDEX_FILE_ID], 'an image fetched before is verified, not fetched again'


def test_an_image_changed_on_drive_is_refused(acme):
    s, drive = acme
    path = fetch.image_path(s.data, dict(path='ten.png', sha256=sha(TEN)))
    open(path, 'ab').write(b'x')
    with pytest.raises(fetch.ChecksumMismatch):
        fetch.images('acme', drive)


def test_fetch_downloads_exactly_the_files_the_study_file_names_and_prints_no_drive_id(acme, capsys):
    s, drive = acme
    shutil.rmtree(s.data)
    drive.downloads.clear()
    fetch.main(['acme'], drive)
    assert sorted(drive.downloads) == sorted([STUDY_FILE_ID, INDEX_FILE_ID, 'imgdrive-ten', 'imgdrive-twenty', 'gtdrive-ten', 'gtdrive-twenty'])
    seen = capsys.readouterr()
    assert not any(i in seen.out + seen.err for i in ('unique', 'imgdrive', 'gtdrive', 'indexdrive'))
    assert 'stage: develop' in seen.out


def test_without_the_study_file_s_variable_or_a_file_in_the_root_the_lab_stops_with_exit_2_naming_the_variable(acme, monkeypatch, capsys):
    s, drive = acme
    monkeypatch.delenv('RAUNTRUTH_STUDY_ACME')
    drive.folders = {'teststudyfolder00001': [dict(id='decoy-folder', name='rauntruth-study.json', folder=True), dict(id='other', name='notes.txt', folder=False)]}
    with pytest.raises(SystemExit) as stop:
        fetch.main(['acme'], drive)
    assert stop.value.code == 2
    seen = capsys.readouterr()
    assert 'RAUNTRUTH_STUDY_ACME' in seen.err and 'unique' not in seen.out + seen.err and 'decoy' not in seen.out + seen.err


def test_without_the_variable_the_study_file_is_found_by_listing_the_study_s_root(acme, monkeypatch, capsys):
    """lab/study-file: the root's own file of that name, not a folder of it."""
    s, drive = acme
    monkeypatch.delenv('RAUNTRUTH_STUDY_ACME')
    drive.folders = {'teststudyfolder00001': [dict(id='decoy-folder', name='rauntruth-study.json', folder=True),
                                              dict(id=STUDY_FILE_ID, name='rauntruth-study.json', folder=False)]}
    drive.downloads.clear()
    fetch.main(['acme'], drive)
    assert drive.listed == ['teststudyfolder00001'] and STUDY_FILE_ID in drive.downloads
    seen = capsys.readouterr()
    assert 'stage: develop' in seen.out and not any(i in seen.out + seen.err for i in ('unique', 'teststudyfolder'))


def test_the_variable_wins_over_the_root_s_listing_where_it_is_set(acme, capsys):
    s, drive = acme
    drive.folders = {'teststudyfolder00001': [dict(id='another-file', name='rauntruth-study.json', folder=False)]}
    drive.downloads.clear()
    fetch.main(['acme'], drive)
    assert drive.listed == [] and 'another-file' not in drive.downloads and STUDY_FILE_ID in drive.downloads


def test_the_ground_truth_is_the_locked_models_alone_and_a_lock_naming_another_image_is_refused(acme):
    s, drive = acme
    kept, refused = fetch.truth('acme', drive)
    assert sorted(t['doc']['labels'][0]['count'] for t in kept) == [10, 18] and refused == {}
    drive.files['gtdrive-ten'] = extraction(TWENTY, 10)
    kept, refused = fetch.truth('acme', drive)
    assert [t['doc']['labels'][0]['count'] for t in kept] == [18]
    assert len(refused) == 1


def test_a_lock_that_records_its_file_s_sha_is_scored_only_while_the_file_still_has_it(acme):
    s, drive = acme
    as_locked = drive.files['gtdrive-ten']
    put_study_file(drive, marks={sha(TEN): dict(locked=dict(file='gtdrive-ten', by='a@x', sha256=sha(as_locked))),
                                 sha(TWENTY): dict(locked=dict(file='gtdrive-twenty', by='a@x'))})
    kept, refused = fetch.truth('acme', drive)
    assert sorted(t['doc']['labels'][0]['count'] for t in kept) == [10, 18] and refused == {}
    # changed after the lock: the lock that recorded the SHA refuses it, the one that recorded none follows its file
    drive.files['gtdrive-ten'] = extraction(TEN, 11, '2026-11-09T00:00:00Z', 'b@x')
    drive.files['gtdrive-twenty'] = extraction(TWENTY, 19, '2026-11-09T00:00:00Z', 'b@x')
    kept, refused = fetch.truth('acme', drive)
    assert [t['doc']['labels'][0]['count'] for t in kept] == [19]
    assert list(refused) == [f'gt/{sha(TEN)[:8]}'] and 'changed since it was locked' in refused[f'gt/{sha(TEN)[:8]}']


def test_a_mark_follows_its_file_s_latest_content(acme):
    s, drive = acme
    first, _ = run.measure(s, ['above'], transport=drive)
    assert first['above'][None]['fp'] == 2
    drive.files['gtdrive-twenty'] = extraction(TWENTY, 20, '2026-11-09T00:00:00Z', 'b@x')
    second, _ = run.measure(s, ['above'], transport=drive)
    assert second['above'][None]['fp'] == 0


def test_the_dataset_sha_ignores_what_the_model_does_not_hold(acme):
    s, drive = acme
    _, pairs = run.measure(s, ['above'], transport=drive)
    before = run.dataset_sha(pairs)
    drive.files['gtdrive-ten'] = extraction(TEN, 10, '2027-01-01T00:00:00Z', 'someone-else@x')
    _, pairs = run.measure(s, ['above'], transport=drive)
    assert run.dataset_sha(pairs) == before
    drive.files['gtdrive-ten'] = extraction(TEN, 11)
    _, pairs = run.measure(s, ['above'], transport=drive)
    assert run.dataset_sha(pairs) != before


def test_the_model_only_form_holds_no_history_tagger_creation_time_or_email():
    doc = json.loads(extraction(TEN, 10))
    doc['labels'][0]['note'] = dict(email='a@x', kept=1)
    only = json.dumps(fetch.model_only(doc))
    assert not any(k in only for k in ('history', 'tagger', 'created', 'a@x', 'imgid-private'))
    assert fetch.model_only(doc)['labels'] == [dict(count=10, note=dict(kept=1))]


def enveloped(img, count, lines=(), snapshots=None):
    """An extraction as the page writes it since 2026-12-08: the shell's envelope, the model under its own key."""
    return dict(format='rauntruth-model/2', study='acme/1', image=dict(name='x.png', sha256=sha(img), drive_id='imgid-private'),
                model=dict(labels=[dict(count=count)]), history=list(lines), snapshots=snapshots or {})


def test_the_model_only_form_of_an_envelope_is_that_of_the_file_before_it():
    # req/shell/extractions/file: the same model has the same SHA whichever way its file is written
    lines = [['2026-12-08T09:00:00Z', 'a@x'], [0, 'run', 'above', {'threshold': 5}, {'site': '1.0', 'code': 'abcdef'}, '0a1b2c3d'],
             [4, 'delete-mark', {'mark': 'm1'}]]
    new, old = enveloped(TEN, 10, lines, {'0a1b2c3d': 'eJw='}), json.loads(extraction(TEN, 10))
    assert fetch.model_only(new) == fetch.model_only(old) == dict(image=dict(name='x.png', sha256=sha(TEN)), labels=[dict(count=10)])
    assert fetch.model_sha256(new) == fetch.model_sha256(old)
    assert not any(w in json.dumps(fetch.model_only(new)) for w in ('history', 'snapshots', 'a@x', 'imgid-private', 'rauntruth-model'))
    with pytest.raises(ValueError, match='newer version'):
        fetch.model_only(dict(new, format='rauntruth-model/3'))


def test_a_files_actions_are_read_from_its_plain_history_alone():
    import base64
    import zlib
    import model_file
    run = dict(algorithm=dict(key='above', params=dict(threshold=5)), version=dict(site='1.0', code='abcdef'))
    want = [dict(run, type='run'), dict(type='delete-mark', mark='m1')]
    plain = enveloped(TEN, 10, [['2026-12-08T09:00:00Z', 'a@x'], [0, 'run', 'above', {'threshold': 5}, {'site': '1.0', 'code': 'abcdef'}, None],
                                [4, 'delete-mark', {'mark': 'm1'}]])
    assert model_file.actions(plain) == want
    sessions = [dict(by=0, parent=None, actions=[[0, 'run', dict(run, output={})], [4, 'delete-mark', dict(mark='m1')]])]
    v2 = dict(history=dict(format='rauntruth-gt-history/2', deflate=base64.b64encode(zlib.compress(json.dumps(dict(people=['a@x'], sessions=sessions)).encode())).decode()))
    # a history of a form before the plain lines gives none
    assert model_file.actions(v2) == []
    v1 = dict(history=dict(format='rauntruth-gt-history/1', actions=[dict(run, type='run', output={}), dict(type='delete-mark', mark='m1')]))
    assert model_file.actions(v1) == []
    assert model_file.actions(dict(labels=[])) == []
    # an action written by position keeps its values as they are written: the lab knows no study's columns
    tupled = enveloped(TEN, 10, [['2026-12-08T09:00:00Z'], [0, 'flip', 'b1'], [1, 'approve', 'b1', {'fields': {'title': 'T'}}], [1, 'undo-all']])
    assert model_file.actions(tupled) == [dict(type='flip', args=['b1']), dict(type='approve', args=['b1', {'fields': {'title': 'T'}}]), dict(type='undo-all')]


def test_run_write_stops_in_review_and_public_and_runs_in_develop_and_with_no_stage(acme, monkeypatch, capsys):
    s, drive = acme
    monkeypatch.setattr(fetch, 'GoogleDrive', lambda: drive)
    before = open(s.metrics_path(), 'rb').read()
    for stage in ('Review', 'public'):
        put_study_file(drive, stage=stage)
        with pytest.raises(SystemExit, match='frozen'):
            run.main(['acme', '--write'])
        assert open(s.metrics_path(), 'rb').read() == before, 'the frozen study\'s metrics file is left as it was'
    for stage in ('Develop', None):
        put_study_file(drive, stage=stage)
        run.main(['acme', '--write'])
        said = capsys.readouterr().out
        assert 'wrote ' in said
    assert 'stage: unknown' in said


def test_the_stage_command_says_the_stage_and_stops_an_unattended_run_when_frozen(acme, capsys):
    s, drive = acme
    stages = ('Setup', 'Develop', 'Analyze', 'Review', 'Public', None)
    codes, said = [], {}
    for stage in stages:
        put_study_file(drive, stage=stage)
        codes.append(lab_stage.main(['acme', '--stop-if-frozen'], drive))
        said[stage] = capsys.readouterr().out
    assert codes == [0, 0, 0, 3, 3, 0]
    assert 'frozen' in said['Review'] and 'unknown' in said[None]


def test_no_study_keeps_a_list_of_its_images():
    assert not glob.glob(os.path.join(lab_study.ROOT, 'studies', '*', 'data', 'sources.json')), \
        'a study\'s images are its study file\'s on Drive'


def test_every_version_is_scored_by_the_study_s_own_scorer_and_summed(acme):
    s, drive = acme
    results, pairs = run.measure(s, transport=drive)
    assert len(pairs) == 2
    # above 128: 10 and 20 pixels counted against 10 and 18 marked
    assert {k: results['above'][None][k] for k in ('tp', 'fp', 'fn', 'precision', 'recall')} == \
        dict(tp=28, fp=2, fn=0, precision=round(28 / 30, 4), recall=1.0)


def test_the_metrics_file_carries_the_numbers_what_they_were_measured_on_and_how_they_were_scored(acme):
    s, drive = acme
    results, pairs = run.measure(s, transport=drive)
    doc = run.document(s, results, pairs)
    assert '\n'.join(doc['scoring']) == s.scorer.SCORING and all('\n' not in ln for ln in doc['scoring'])
    assert doc['measured'] == 'on 2 images with ground truth'
    assert sorted(i['truth'] for i in doc['images']) == sorted(t['subfolder'] for _, t in pairs)
    # req/lab/pair-scores
    per = doc['versions']['above']['truths']
    assert set(per) == {i['truth_sha256'] for i in doc['images']}
    assert all({'precision', 'recall'} <= set(c) for c in per.values()), per
    assert doc['versions']['from']['recall'] == 1.0 and set(doc['versions']) == set(s.versions)
    assert doc['dataset_sha256'] == run.dataset_sha(list(reversed(pairs))), 'the data set is named by its files, in any order'
    assert not any(i in json.dumps(doc) for i in ('drive', 'a@x', 'b@x'))


def test_an_answer_is_run_again_only_when_the_study_s_code_changes(acme):
    s, drive = acme
    run.measure(s, ['above'], transport=drive)
    cached = os.listdir(os.path.join(s.data, 'runs', 'above'))
    run.measure(s, ['above'], transport=drive)
    assert os.listdir(os.path.join(s.data, 'runs', 'above')) == cached
    open(os.path.join(s.paths[0], 'teststudy.py'), 'a').write('\n# changed\n')
    run.measure(s, ['above'], transport=drive)
    assert len(os.listdir(os.path.join(s.data, 'runs', 'above'))) == 2 * len(cached)


def test_a_version_asking_for_a_service_is_answered_and_one_asking_for_none_served_fails():
    def asks(image):
        got = yield ('say', image)
        return got + '!'
    assert lab_study.drive(asks('hi'), {'say': lambda x: x.upper()}) == 'HI!'
    with pytest.raises(RuntimeError, match="'say'"):
        lab_study.drive(asks('hi'), {})
    assert lab_study.drive(dict(plain=1), {}) == dict(plain=1)


def test_the_speed_pass_signature_sees_an_array_s_bytes_and_ignores_the_time_taken():
    import numpy as np
    a = dict(mask=np.zeros(4, np.uint8), seconds=1.0, n=1)
    assert perf.signature(a) == perf.signature(dict(a, seconds=9.0))
    assert perf.signature(a) != perf.signature(dict(a, mask=np.array([0, 0, 1, 0], np.uint8)))
    assert perf.signature(a) != perf.signature(dict(a, mask=np.zeros(4, np.int16)))


def test_two_ground_truth_files_on_one_image_are_both_scored(acme, tmp_path):
    s, drive = acme
    _, pairs = run.measure(s, transport=drive)
    img = pairs[0][1]['doc']['image']
    os.makedirs(os.path.join(s.dir, 'lab', 'truth'))
    json.dump(dict(image=img, created='2026-11-03T00:00:00Z', labels=[dict(count=5)]), open(os.path.join(s.dir, 'lab', 'truth', 'own.json'), 'w'))
    results, pairs = run.measure(s, ['above'], transport=drive)
    assert len(pairs) == 3 and len(results['above'][None]['images']) == 3
    assert len(run.document(s, results, pairs)['versions']['above']['truths']) == 3


def test_a_version_asking_for_a_service_is_served_by_the_run_s_services_while_they_are_still_empty():
    class Lazy(dict):
        def __missing__(self, name):
            self[name] = lambda x: x * 2
            return self[name]

    def asks(image):
        return (yield ('double', image))
    s = lab_study.Study.__new__(lab_study.Study)
    s.module = type('m', (), {'VERSIONS': {'asks': asks}})
    assert s.run('asks', 21, Lazy()) == 42


def test_only_the_images_with_ground_truth_are_downloaded(acme):
    s, drive = acme
    put_study_file(drive, marks={sha(TEN): dict(locked=dict(file='gtdrive-ten', by='a@x'))})
    for f in os.listdir(os.path.join(s.data, 'images')):
        os.remove(os.path.join(s.data, 'images', f))
    drive.downloads.clear()
    _, pairs = run.measure(s, transport=drive)
    assert len(pairs) == 1 and 'imgdrive-twenty' not in drive.downloads and 'imgdrive-ten' in drive.downloads


AREA = [[[0, 0], [5, 0], [5, 1], [0, 1]]]


def areas_file(damaged=(), interest=()):
    """An image's areas file as the page writes it (req/shell/data/areas-file), each area with who marked it and when."""
    mark = lambda o: dict(outline=o, by='ada@acme.example', at='2026-12-17T10:00:00.000Z')
    return json.dumps(dict(format='rauntruth-areas/1', image=dict(name='x.png'), damaged=[mark(o) for o in damaged],
                           interest=[mark(o) for o in interest])).encode()


def marked(drive, areas, folder='f'):
    """The stand-in Drive's data folder holding, beside each image named, its areas file with these damaged areas."""
    listed = [e for e in drive.folders.get(folder, []) if not e['name'].endswith('_areas.json')]
    for name, damaged in areas.items():
        fid = 'areasdrive-' + name
        drive.files[fid] = areas_file(damaged)
        listed.append(dict(id=fid, name=fetch.areas_name(name), folder=False))
    drive.folders[folder] = listed


def test_the_damaged_areas_of_each_image_s_areas_file_reach_the_versions(acme):
    # req/shell/data/damaged: half of the ten bright pixels lie in a damaged area, so `above` counts five of them
    s, drive = acme
    marked(drive, {'ten.png': AREA})
    results, _ = run.measure(s, ['above'], transport=drive)
    assert {k: results['above'][None][k] for k in ('tp', 'fp', 'fn')} == dict(tp=23, fp=2, fn=5)


def test_an_answer_is_run_again_when_its_image_s_damaged_areas_change(acme):
    s, drive = acme
    run.measure(s, ['above'], transport=drive)
    cached = os.listdir(os.path.join(s.data, 'runs', 'above'))
    marked(drive, {'ten.png': AREA})
    run.measure(s, ['above'], transport=drive)
    assert len(os.listdir(os.path.join(s.data, 'runs', 'above'))) == len(cached) + 1


def test_the_damaged_areas_reach_a_scorer_that_takes_them(acme, monkeypatch):
    s, drive = acme
    marked(drive, {'twenty.png': AREA})
    seen = []
    monkeypatch.setattr(s.scorer, 'score', lambda model, truth, damaged=(): seen.append(damaged) or dict(tp=0, fp=0, fn=0))
    run.measure(s, ['above'], transport=drive)
    assert sorted(seen, key=len) == [[], AREA]


FROZEN_ON = '2026-11-23'


def started_from(img, count, algorithm, code, note=None):
    """An extraction whose history begins with a run of the algorithm, as the page's saves do."""
    doc = enveloped(img, count, [['2026-12-08T09:00:00Z', 'a@x'], [0, 'run', algorithm, None, {'site': '1.0', 'code': code}, None],
                                 [4, 'delete-mark', {'mark': 'm1'}]])
    doc['model']['labels'][0]['note'] = note
    return json.dumps(doc).encode()


@pytest.fixture
def reviewing(acme):
    """The acme study in Review, its two GT files each begun by a run of `above`."""
    s, drive = acme
    drive.files['gtdrive-ten'] = started_from(TEN, 10, 'above', 'abcdef0123456789')
    drive.files['gtdrive-twenty'] = started_from(TWENTY, 18, 'above', 'abcdef0123456789')
    put_study_file(drive, stage='Review')
    return s, drive


def gt_dir(s, date=FROZEN_ON):
    return os.path.join(s.dir, 'gt', date)


def test_the_freeze_is_the_freeze_of_review_alone(acme):
    # req/lab/freeze
    s, drive = acme
    for stage in ('Setup', 'Develop', 'Analyze', 'Public', None):
        put_study_file(drive, stage=stage)
        with pytest.raises(SystemExit, match='Review'):
            freeze.main(['acme'], drive, today=FROZEN_ON)
    assert not os.path.exists(os.path.join(s.dir, 'gt'))


def test_the_freeze_commits_one_model_only_file_per_locked_model_and_none_of_before(reviewing):
    s, drive = reviewing
    freeze.main(['acme'], drive, today=FROZEN_ON)
    assert sorted(os.listdir(gt_dir(s))) == sorted([sha(TEN) + '.json', sha(TWENTY) + '.json'])
    for name in os.listdir(gt_dir(s)):
        text = open(os.path.join(gt_dir(s), name)).read()
        assert not any(w in text for w in ('history', 'tagger', 'created', 'a@x', 'b@x', 'imgid-private', 'drive_id')), name
        assert json.loads(text)['image']['sha256'] == name[:-5]


def test_the_freeze_publishes_the_scores_with_their_stamp_measured_on_the_committed_files(reviewing):
    s, drive = reviewing
    freeze.main(['acme'], drive, today=FROZEN_ON)
    doc = json.load(open(s.metrics_path()))
    committed = [json.load(open(os.path.join(gt_dir(s), n))) for n in sorted(os.listdir(gt_dir(s)))]
    assert doc['dataset_sha256'] == hashlib.sha256(json.dumps(sorted(
        [[i['image_sha256'], i['truth_sha256']] for i in doc['images']])).encode()).hexdigest()
    assert sorted(i['truth_sha256'] for i in doc['images']) == sorted(fetch.model_sha256(c) for c in committed), \
        'the dataset SHA names the committed files: Drive\'s copy and the repo\'s agree'
    for key, v in doc['versions'].items():
        assert v['stamp'] == dict(version=key, dataset_sha256=doc['dataset_sha256'], frozen=FROZEN_ON, commit=None)
    assert doc['versions']['above']['tp'] == 28 and doc['versions']['above']['fp'] == 2
    assert doc['frozen'] == FROZEN_ON
    assert not any(w in json.dumps(doc) for w in ('a@x', 'b@x', 'drive'))


def test_the_metrics_record_which_algorithm_version_each_gt_file_started_from(reviewing):
    s, drive = reviewing
    drive.files['gtdrive-twenty'] = extraction(TWENTY, 18)
    freeze.main(['acme'], drive, today=FROZEN_ON)
    started = {i['image_sha256']: i['started_from'] for i in json.load(open(s.metrics_path()))['images']}
    assert started == {sha(TEN): dict(algorithm=dict(key='above'), code='abcdef0123456789'), sha(TWENTY): None}


def test_the_metrics_read_the_first_run_of_a_file_written_as_an_envelope(reviewing):
    s, drive = reviewing
    lines = [['2026-12-08T09:00:00Z', 'a@x'], [0, 'run', 'above', None, {'site': '1.0', 'code': 'fedcba9876543210'}, None]]
    drive.files['gtdrive-ten'] = json.dumps(enveloped(TEN, 10, lines)).encode()
    freeze.main(['acme'], drive, today=FROZEN_ON)
    started = {i['image_sha256']: i['started_from'] for i in json.load(open(s.metrics_path()))['images']}
    assert started[sha(TEN)] == dict(algorithm=dict(key='above'), code='fedcba9876543210')


def test_the_freeze_refuses_to_commit_an_email_address_it_finds_in_a_file(reviewing):
    s, drive = reviewing
    drive.files['gtdrive-ten'] = started_from(TEN, 10, 'above', 'abcdef0123456789', note='ask who@lab.example')
    with pytest.raises(SystemExit, match='email'):
        freeze.main(['acme'], drive, today=FROZEN_ON)
    assert not os.path.exists(os.path.join(s.dir, 'gt'))


def test_the_stamp_step_names_the_commit_that_holds_the_files_and_waits_for_there_to_be_one(reviewing):
    s, drive = reviewing
    before = open(s.metrics_path(), 'rb').read()
    with pytest.raises(SystemExit, match='no freeze'):
        freeze.stamp('acme', commit_of=lambda path: 'abc')
    freeze.main(['acme'], drive, today=FROZEN_ON)
    with pytest.raises(SystemExit, match='not committed'):
        freeze.stamp('acme', commit_of=lambda path: None)
    asked = []
    freeze.stamp('acme', commit_of=lambda path: asked.append(path) or 'c0ffee' * 6 + 'abcd')
    doc = json.load(open(s.metrics_path()))
    assert all(v['stamp']['commit'] == 'c0ffee' * 6 + 'abcd' for v in doc['versions'].values()) and doc['commit'] == 'c0ffee' * 6 + 'abcd'
    assert [os.path.relpath(p, s.dir) for p in asked] == [os.path.join('gt', FROZEN_ON)]
    assert open(s.metrics_path(), 'rb').read() != before


def test_a_locked_model_is_scored_whatever_its_tagging_tasks_and_a_lab_truth_file_with_one_undone_is_left_out(acme, monkeypatch, capsys):
    """The owner's lock says a model is right to use (the owner, 2026-12-08), so a locked model is scored even where a study's
    undone(doc) names a task it left undone; the files of the study's own lab/truth/, which nobody locks, are scored only with
    every task done (the owner, 2026-11-26), and the lab says which task it left out."""
    s, drive = acme
    monkeypatch.setattr(s.module, 'undone', lambda doc: 'acme-task undone' if doc['labels'][0]['count'] == 10 else None, raising=False)
    kept, refused = fetch.truth('acme', drive)
    assert sorted(t['doc']['labels'][0]['count'] for t in kept) == [10, 18]
    assert refused == {}
    os.makedirs(os.path.join(s.dir, 'lab', 'truth'))
    for n, count in enumerate((10, 30)):
        with open(os.path.join(s.dir, 'lab', 'truth', f'acme-{n}.json'), 'wb') as f:
            f.write(extraction(TWENTY, count))
    pairs = run.corpus(s, drive, which='lab')
    assert [t['doc']['labels'][0]['count'] for _, t in pairs] == [30]
    assert 'acme-task undone' in capsys.readouterr().err


def test_a_lab_truth_file_written_as_a_model_s_file_has_its_tasks_read_from_its_history(acme, monkeypatch, capsys):
    """req/lab/gt-tasks-done: a model's file holds no verdict and no check, so a study that asks for it (its
    undone(doc, work)) is handed what the file's history says a person did, and the model as the scorer reads it."""
    s, drive = acme
    seen = []

    def undone(doc, work=()):
        seen.append((doc['labels'][0]['count'], work))
        return None if any(a['type'] == 'checked' for a in work) else 'acme-check undone'
    monkeypatch.setattr(s.module, 'undone', undone, raising=False)
    said = [['2026-12-08T09:00:00Z', 'a@x'], [0, 'approve', 7], [1, 'approve', [8, 9], {'why': 'x'}], [1, 'unapprove', 8], [2, 'flip', 3]]
    checked = [[3, 'checked', 'missed', 0, 0, 40, 30, {'area': 0}], [1, 'unchecked', 'missed', 0, 0, 4, 3]]
    os.makedirs(os.path.join(s.dir, 'lab', 'truth'))
    for n, (count, lines) in enumerate(((10, said), (30, said + checked))):
        with open(os.path.join(s.dir, 'lab', 'truth', f'acme-{n}.json'), 'w') as f:
            json.dump(enveloped(TWENTY, count, lines), f)
    pairs = run.corpus(s, drive, which='lab')
    assert [t['doc']['labels'][0]['count'] for _, t in pairs] == [30], 'the model is read out of its envelope'
    assert 'acme-check undone' in capsys.readouterr().err
    approvals = [dict(type='approve', id=7), dict(type='approve', id=[8, 9]), dict(type='unapprove', id=8)]
    assert seen == [(10, approvals), (30, approvals + [dict(type='checked', kind='missed', box=[0, 0, 40, 30]), dict(type='unchecked', kind='missed', box=[0, 0, 4, 3])])]
    # a base starts the work anew, with what its model was handed with
    held = base64.b64encode(zlib.compress(json.dumps(dict(labels=[], work=dict(approved=[4], checked=[dict(kind='missed', box=[0, 0, 1, 1])]))).encode())).decode()
    based = enveloped(TWENTY, 10, said + [[5, 'base', 'aa11bb22', {'from': {}}], [1, 'approve', 5]], {'aa11bb22': held})
    assert model_file.work(based) == [dict(type='approve', id=4), dict(type='checked', kind='missed', box=[0, 0, 1, 1]), dict(type='approve', id=5)]
    assert model_file.work(json.loads(extraction(TEN, 10))) == []


def test_the_damaged_areas_are_read_from_each_image_s_areas_file_by_listing_its_data_folder(acme):
    """lab/study-file, req/shell/data/areas-file: outlines alone, never who marked them"""
    s, drive = acme
    marked(drive, {'ten.png': [[[0, 0], [1, 0], [1, 1]]]})
    drive.files['areasdrive-ten.png'] = areas_file([[[0, 0], [1, 0], [1, 1]]], interest=[[[0, 0], [9, 0], [9, 9]]])
    sf = fetch.study_file('acme', drive)
    drive.listed.clear()
    assert sf.damaged() == {sha(TEN): [[[0, 0], [1, 0], [1, 1]]]}
    assert drive.listed == ['f'] and 'areasdrive-ten.png' in drive.downloads


def test_damaged_areas_in_the_index_file_s_tags_are_not_read(acme):
    """req/shell/data/areas-file: the areas of before are not migrated"""
    s, drive = acme
    put_study_file(drive, tags=dict(images={'imgdrive-ten': dict(damaged=[[[0, 0], [1, 0], [1, 1]]])}, folders={}))
    assert fetch.study_file('acme', drive).damaged() == {}


def test_a_data_folder_that_cannot_be_listed_stops_the_run_rather_than_score_without_its_areas(acme):
    s, drive = acme
    drive.unlistable = {'f'}
    with pytest.raises(SystemExit) as stop:
        run.measure(s, ['above'], transport=drive)
    said = str(stop.value.code)
    assert said and "'f'" not in said and 'areas' in said


def test_only_the_folders_of_images_some_ground_truth_names_are_listed(acme):
    s, drive = acme
    held = json.loads(drive.files[INDEX_FILE_ID])
    held['images'][1]['folder'] = 'g'
    drive.files[INDEX_FILE_ID] = json.dumps(held).encode()
    put = json.loads(drive.files[STUDY_FILE_ID]); put['marks'] = {sha(TEN): put['marks'][sha(TEN)]}
    drive.files[STUDY_FILE_ID] = json.dumps(put).encode()
    drive.listed.clear()
    run.measure(s, ['above'], transport=drive)
    assert drive.listed == ['f']


def test_an_image_whose_name_repeats_in_its_folder_has_no_areas(acme):
    """req/shell/extractions/unique-names: ten.png and ten.tif would share one areas file"""
    s, drive = acme
    held = json.loads(drive.files[INDEX_FILE_ID])
    held['images'].append(dict(id='imgdrive-tif', name='ten.tif', folder='f', path=['Data'], sha='0' * 64))
    drive.files[INDEX_FILE_ID] = json.dumps(held).encode()
    marked(drive, {'ten.png': AREA})
    assert fetch.study_file('acme', drive).damaged() == {}


def test_the_lab_names_an_areas_file_as_the_page_does():
    """The name the lab finds an image's areas file by is the one the page writes it under (web/formats/image_names.js)."""
    page = open(os.path.join(HERE, '..', '..', 'web', 'formats', 'image_names.js'), encoding='utf-8').read()
    suffix = __import__('re').search(r'const AREAS_SUFFIX = "([^"]+)"', page).group(1)
    assert [fetch.areas_name(n) for n in ('r_4.tif', 'a.b.tif', 'noext')] == ['r_4' + suffix, 'a.b' + suffix, 'noext' + suffix]


def test_an_index_and_tags_held_in_the_study_file_itself_are_not_read(acme):
    """lab/study-file: a study file of before 2026-12-10 held them; none does now"""
    s, drive = acme
    held = json.loads(drive.files[INDEX_FILE_ID])
    put_study_file(drive, index_file=None, format='rauntruth-study/2', index=dict(folders=[], images=held['images']),
                   tags=None)
    doc = json.loads(drive.files[STUDY_FILE_ID]); doc['tags'] = dict(images={'imgdrive-ten': dict(damaged=[[[0, 0], [1, 0], [1, 1]]])}, folders={})
    drive.files[STUDY_FILE_ID] = json.dumps(doc).encode()
    sf = fetch.study_file('acme', drive)
    assert sf.index_images() == [] and sf.damaged() == {}


def test_the_index_file_is_asked_for_by_the_id_the_settings_file_names_and_only_once(acme):
    s, drive = acme
    put_study_file(drive)
    drive.downloads.clear()
    fetch.study_file('acme', drive)
    assert drive.downloads == [STUDY_FILE_ID, INDEX_FILE_ID]


def test_an_index_file_the_transport_cannot_fetch_stops_the_lab_naming_the_settings_key_and_no_id(acme, capsys):
    s, drive = acme
    put_study_file(drive, index_file='gone-private')
    del drive.files['gone-private']
    with pytest.raises(SystemExit) as stop:
        fetch.study_file('acme', drive)
    said = str(stop.value.code)
    assert 'index_file' in said and 'gone-private' not in said
    seen = capsys.readouterr()
    assert 'Traceback' not in seen.out + seen.err


def test_an_index_file_that_is_not_json_stops_the_lab_naming_the_settings_key(acme):
    s, drive = acme
    put_study_file(drive)
    drive.files['indexdrive-private'] = b'<html>sign in</html>'
    with pytest.raises(SystemExit) as stop:
        fetch.study_file('acme', drive)
    assert 'index_file' in str(stop.value.code)


FOLDER_PAGE = '<html><body><div class="flip-contents"><div class="flip-entries">{}</div></div></body></html>'
ENTRY = ('<div class="flip-entry" id="entry-{id}" tabindex="0" role="link"><div class="flip-entry-info">'
         '<a href="https://drive.google.com/{href}/{id}" target="_blank"><div class="flip-entry-visual">'
         '<div class="flip-entry-icon"><div aria-label="{kind}" class="icon"></div></div></div>'
         '<div class="flip-entry-title">{name}</div></a></div><div class="flip-entry-last-modified"><div>Sep 25</div></div></div>')


class PageDrive(fetch.GoogleDrive):
    """The real transport's listing, over a page a test draws instead of the network."""

    def __init__(self, page):
        self.page = page

    def listing_page(self, folder_id):
        return self.page


def entries(*rows):
    return FOLDER_PAGE.format(''.join(ENTRY.format(id=i, name=n, kind='Folder' if f else 'Image',
                                                   href='drive/folders' if f else 'file/d') for i, n, f in rows))


def test_a_link_shared_folder_s_listing_is_its_entries_by_id_name_and_kind():
    got = PageDrive(entries(('idone', 'Down &amp; Out', True), ('idtwo', 'a_model.json', False))).listing('folder')
    assert got == [dict(id='idone', name='Down & Out', folder=True), dict(id='idtwo', name='a_model.json', folder=False)]


def test_an_empty_folder_lists_as_nothing():
    assert PageDrive(entries()).listing('folder') == []


def test_a_page_of_another_shape_is_refused_loudly_with_no_id_in_the_message():
    for page in ('<html><body>Sign in</body></html>', '', FOLDER_PAGE.format('<div class="flip-entry"><b>x</b></div>')):
        with pytest.raises(fetch.CannotList) as stop:
            PageDrive(page).listing('folder-private-id')
        assert 'folder-private-id' not in str(stop.value) and str(stop.value)


def test_the_lab_names_the_study_file_as_the_page_does():
    """The name the lab finds the study file by in a root is the one the page writes it under (web/storage/study_root.js's SETTINGS)."""
    page = open(os.path.join(HERE, '..', '..', 'web', 'storage', 'study_root.js'), encoding='utf-8').read()
    assert fetch.STUDY_FILE_NAME == __import__('re').search(r'export const SETTINGS = "([^"]+)"', page).group(1)


def test_every_study_with_an_algorithm_keeps_its_state_in_one_place():
    """req/lab/state: a study the lab works on says where it stands in its docs/STATE.md."""
    worked = [d for d in study_dirs() if os.path.isdir(os.path.join(d, 'algorithm'))
              and os.path.dirname(d) == os.path.join(os.path.dirname(os.path.dirname(HERE)), 'studies')]
    assert len(worked) >= 3, f'found {len(worked)} studies with an algorithm: the sweep is not looking at the studies'
    assert not [d for d in worked if not os.path.isfile(os.path.join(d, 'docs', 'STATE.md'))]
