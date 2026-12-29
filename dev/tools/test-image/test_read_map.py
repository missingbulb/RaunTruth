"""req/checks/quick-loop/reads: the map the quick loop picks by, taken from GitHub at most once a day and kept, and done
without where GitHub gives none; here from an answer made up for each case."""
import io
import json
import subprocess
import zipfile

import pytest

import read_map

MAP = {'recorded': {'commit': 'c0', 'at': '2026-12-01'}, 'all': ['a.py'], 'sets': [['b.js']], 'tests': {'t/test_a.py::test_a': [0]}}
DAY = read_map.HOLDS


@pytest.fixture(autouse=True)
def kept(tmp_path, monkeypatch):
    monkeypatch.setattr(read_map, 'KEPT', str(tmp_path / 'read-map'))


def artifact(number, at='2026-12-01T00:00:00Z', branch='main', head=1, expired=False):
    return {'id': number, 'created_at': at, 'expired': expired, 'workflow_run': {'head_branch': branch, 'head_repository_id': head, 'repository_id': 1}}


def github(listed, held=MAP):
    """GitHub's answers, each question kept in asked: the artifacts listed, and held in the one downloaded."""
    def ask(path):
        ask.asked.append(path)
        if not path.endswith('/zip'):
            return json.dumps({'artifacts': listed}).encode()
        out = io.BytesIO()
        with zipfile.ZipFile(out, 'w') as z:
            z.writestr('map.json', held if isinstance(held, str) else json.dumps(held))
        return out.getvalue()
    ask.asked = []
    return ask


def test_the_newest_artifact_of_mains_own_runs_is_taken():
    ask = github([artifact(1), artifact(2, at='2026-12-03T00:00:00Z'), artifact(3, at='2026-12-04T00:00:00Z', branch='claude/x'),
                  artifact(4, at='2026-12-05T00:00:00Z', head=2), artifact(5, at='2026-12-06T00:00:00Z', expired=True)])
    assert read_map.current(ask, now=0) == (MAP, None)
    assert ask.asked[1:] == ['actions/artifacts/2/zip']


def test_github_is_asked_once_a_day_and_the_map_kept_between():
    ask = github([artifact(1)])
    read_map.current(ask, now=0)
    first = len(ask.asked)
    assert read_map.current(ask, now=DAY - 1) == (MAP, None) and len(ask.asked) == first
    read_map.current(ask, now=DAY)
    assert len(ask.asked) == 2 * first


def refusal(error):
    def ask(path):
        ask.asked += 1
        raise error
    ask.asked = 0
    return ask


@pytest.mark.parametrize('error', [OSError('no sign-in'), FileNotFoundError('gh'), subprocess.TimeoutExpired('gh', 20)],
                         ids=['refused', 'no-gh', 'no-answer'])
def test_a_refusal_leaves_no_map_says_why_and_holds_for_the_day_too(error):
    ask = refusal(error)
    found, refused = read_map.current(ask, now=0)
    assert found is None and str(error) in refused
    assert read_map.current(ask, now=DAY - 1) == (None, refused) and ask.asked == 1


def test_a_refusal_keeps_the_map_there_was():
    read_map.current(github([artifact(1)]), now=0)
    found, refused = read_map.current(refusal(OSError('offline')), now=DAY)
    assert found == MAP and 'offline' in refused


@pytest.mark.parametrize('ask', [github([]), github([artifact(1)], held='not json'), github([artifact(1)], held=[]), github([artifact(1)], held={'tests': {}}),
                                 github([artifact(1)], held={**MAP, 'tests': {'t': [7]}}), lambda path: b'<html>'],
                         ids=['none-listed', 'not-json', 'a-list', 'parts-missing', 'a-set-missing', 'no-listing'])
def test_an_answer_that_holds_no_map_is_a_refusal(ask):
    found, refused = read_map.current(ask, now=0)
    assert found is None and refused


def test_a_kept_file_cut_short_is_asked_for_again(tmp_path):
    read_map.current(github([artifact(1)]), now=0)
    (tmp_path / 'read-map' / 'asked.json').write_text('{"at"')
    assert read_map.current(github([artifact(1)]), now=1) == (MAP, None)
