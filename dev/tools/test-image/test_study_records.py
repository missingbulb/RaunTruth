"""req/checks/study-records: each record the test tools keep holds a study's part in that study's folder, and reads as
one record."""
import json
import os

import pytest

import by_study
import reads
import shard

STUDY_TEST = 'studies/acme/web-tests/test_acme.py::t'
PAGE_TEST = 'studies/acme/web-tests/test_acme_page.py::t'
SHARED_TEST = 'web-tests/test_a.py::t'


@pytest.fixture
def root(tmp_path, monkeypatch):
    os.makedirs(tmp_path / 'studies' / 'acme')
    monkeypatch.setattr(by_study, 'ROOT', str(tmp_path))
    monkeypatch.setattr(shard, 'TOOK', str(tmp_path / 'dev' / 'long_test_durations.json'))
    monkeypatch.setattr(shard, 'GROUPS', str(tmp_path / 'dev' / 'groups.json'))
    monkeypatch.setattr(reads, 'MAP', str(tmp_path / 'dev' / 'test_reads.GENERATED.json'))
    return tmp_path


def text(path):
    with open(path, encoding='utf-8') as f:
        return f.read()


def test_a_study_s_test_times_are_kept_in_its_folder_and_read_with_the_rest(root):
    shard.write_took({SHARED_TEST: 1.0, STUDY_TEST: 2.0})
    assert 'acme' not in text(shard.TOOK)
    assert json.loads(text(root / 'studies' / 'acme' / 'test-records' / 'long_test_durations.json')) == {STUDY_TEST: 2.0}
    assert shard.took() == {SHARED_TEST: 1.0, STUDY_TEST: 2.0}


def test_a_study_left_with_no_times_loses_its_part(root):
    shard.write_took({SHARED_TEST: 1.0, STUDY_TEST: 2.0})
    shard.write_took({SHARED_TEST: 1.5})
    assert not os.path.exists(root / 'studies' / 'acme' / 'test-records' / 'long_test_durations.json')
    assert shard.took() == {SHARED_TEST: 1.5}


def test_what_any_test_read_of_a_study_is_kept_in_its_folder(root):
    found = reads._sets({SHARED_TEST: {'web/a.js', 'studies/acme/web/acme.js'}, STUDY_TEST: {'web/a.js', 'studies/acme/web/acme.js'}},
                        ['lab/everyone.py'])
    reads.write(found, {'at': '2026-12-16', 'commit': 'c', 'run': None})
    assert 'acme' not in text(reads.MAP)
    part = json.loads(text(root / 'studies' / 'acme' / 'test-records' / 'test_reads.GENERATED.json'))
    assert set(part['tests']) == {SHARED_TEST, STUDY_TEST}
    back = reads.load()
    assert back['recorded']['commit'] == 'c' and back['all'] == ['lab/everyone.py']
    assert {t: {f for n in ns for f in back['sets'][n]} for t, ns in back['tests'].items()} == \
        {t: {f for n in ns for f in found['sets'][n]} for t, ns in found['tests'].items()}


def test_a_study_s_test_reading_another_study_s_file_is_kept_by_neither(root):
    os.makedirs(root / 'studies' / 'zet')
    found = reads._sets({STUDY_TEST: {'web/a.js', 'studies/zet/study.json'}}, [])
    reads.write(found, {'at': '2026-12-16', 'commit': 'c', 'run': None})
    assert not os.path.exists(root / 'studies' / 'zet' / 'test-records' / 'test_reads.GENERATED.json')
    back = reads.load()
    assert {f for n in back['tests'][STUDY_TEST] for f in back['sets'][n]} == {'web/a.js'}


def test_a_group_s_files_under_a_study_are_matched_before_the_shared_patterns(root):
    os.makedirs(root / 'dev')
    with open(shard.GROUPS, 'w', encoding='utf-8') as f:
        json.dump([{'name': 'Pages', 'files': ['web-tests/*']}, {'name': 'Studies', 'files': ['studies/*']}], f)
    os.makedirs(root / 'studies' / 'acme' / 'test-records')
    with open(root / 'studies' / 'acme' / 'test-records' / 'groups.json', 'w', encoding='utf-8') as f:
        json.dump([{'name': 'Pages', 'files': ['studies/acme/web-tests/test_*_page.py']}], f)
    gs = shard.groups()
    assert 'acme' not in text(shard.GROUPS)
    assert [shard.group_of(t, gs) for t in (PAGE_TEST, STUDY_TEST, SHARED_TEST)] == ['Pages', 'Studies', 'Pages']


def test_a_study_s_group_naming_no_shared_group_is_refused(root):
    os.makedirs(root / 'dev')
    with open(shard.GROUPS, 'w', encoding='utf-8') as f:
        json.dump([{'name': 'Pages', 'files': ['web-tests/*']}], f)
    os.makedirs(root / 'studies' / 'acme' / 'test-records')
    with open(root / 'studies' / 'acme' / 'test-records' / 'groups.json', 'w', encoding='utf-8') as f:
        json.dump([{'name': 'Nowhere', 'files': ['studies/acme/web-tests/*']}], f)
    with pytest.raises(SystemExit, match='Nowhere'):
        shard.groups()


def test_a_study_s_record_goes_to_its_folder_and_the_test_study_s_stays_shared(root):
    shared = str(root / 'dev' / 'tools' / 'test-image' / 'long_test_durations.json')
    assert by_study.home(shared, 'acme') == str(root / 'studies' / 'acme' / 'test-records' / 'long_test_durations.json')
    assert by_study.home(shared, 'teststudy') == shared
