"""req/checks/ci-sets/release-gate: the site is released only once main's newest commit that is not a release passed
Tests, as GitHub records that commit's runs; a run still going is waited on, and a failed or missing one ships nothing.

How it works: each case builds a small git history in a scratch repo, with git in a process, and asks tested.py which
commit a release waits on.
"""
import json
import subprocess

import pytest

import tested

RELEASE = 'Claudinite-Task: cloudflare-site/site-release'


def git(repo, *args):
    return subprocess.run(['git', '-C', repo, *args], check=True, capture_output=True, text=True).stdout.strip()


@pytest.fixture
def repo(tmp_path):
    r = str(tmp_path)
    git(r, 'init', '-q', '-b', 'main')
    git(r, 'config', 'user.email', 'acme@example.com')
    git(r, 'config', 'user.name', 'acme')
    return r


def commit(repo, message):
    git(repo, 'commit', '-q', '--allow-empty', '-m', message)
    return git(repo, 'rev-parse', 'HEAD')


def test_the_commit_judged_is_the_newest_that_is_not_a_release(repo):
    work = commit(repo, 'a page change')
    commit(repo, f'Release site version 1.0.1\n\n{RELEASE}')
    commit(repo, f'Release site version 1.0.2\n\n{RELEASE}')
    assert tested.subject(repo, 'HEAD') == work
    later = commit(repo, f'another change\n\nClaudinite-Task: acme-pack/acme-task')
    assert tested.subject(repo, 'HEAD') == later


def run(status, conclusion=None, event='push', n=1):
    return {'id': n, 'status': status, 'conclusion': conclusion, 'event': event, 'html_url': f'https://runs/{n}'}


def test_a_passed_run_releases_and_a_failed_one_does_not():
    assert tested.verdict([run('completed', 'success')]) == ('passed', 'https://runs/1')
    assert tested.verdict([run('completed', 'failure')]) == ('failed', 'https://runs/1')
    assert tested.verdict([run('completed', 'cancelled')]) == ('failed', 'https://runs/1')


def test_a_run_still_going_is_waited_on_and_no_run_at_all_is_said():
    assert tested.verdict([run('in_progress')]) == ('running', 'https://runs/1')
    assert tested.verdict([run('queued')]) == ('running', 'https://runs/1')
    assert tested.verdict([]) == ('none', None)


def test_the_newest_run_of_the_commit_decides_and_a_pull_requests_run_does_not_count():
    # GitHub lists a commit's runs newest first: a rerun that passed after a failure decides
    assert tested.verdict([run('completed', 'success', n=2), run('completed', 'failure', n=1)]) == ('passed', 'https://runs/2')
    assert tested.verdict([run('completed', 'success', event='pull_request')]) == ('none', None)
    assert tested.verdict([run('completed', 'success', event='workflow_dispatch', n=3)]) == ('passed', 'https://runs/3')
    assert tested.verdict([run('completed', 'success', event='schedule', n=4)]) == ('passed', 'https://runs/4')


def test_the_runs_are_read_from_github_for_that_commit(monkeypatch):
    asked = []
    monkeypatch.setattr(tested, 'gh', lambda path: asked.append(path) or json.dumps({'workflow_runs': [run('completed', 'success')]}))
    assert tested.runs('acme/repo', 'c' * 40) == [run('completed', 'success')]
    assert asked == [f'repos/acme/repo/actions/workflows/tests.yml/runs?head_sha={"c" * 40}&per_page=20']


def test_a_wait_ends_on_the_runs_last_word_or_once_its_bound_is_reached(monkeypatch):
    said = iter([[run('in_progress')], [run('in_progress')], [run('completed', 'success')]])
    monkeypatch.setattr(tested, 'runs', lambda repo, sha: next(said))
    slept = []
    assert tested.waited('acme/repo', 'c', wait=600, poll=30, sleep=slept.append) == ('passed', 'https://runs/1')
    assert slept == [30, 30]
    # exactly on the bound: two polls of 30 s fill a 60 s wait, and the run still going is said as it is
    monkeypatch.setattr(tested, 'runs', lambda repo, sha: [run('in_progress')])
    slept.clear()
    assert tested.waited('acme/repo', 'c', wait=60, poll=30, sleep=slept.append) == ('running', 'https://runs/1')
    assert slept == [30, 30]
