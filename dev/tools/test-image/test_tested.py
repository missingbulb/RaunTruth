"""req/checks/ci-sets/release-gate: a push to main is released on a Tests run at release depth or deeper that passed on
the same tree, found by the artifact that run recorded; a run at pull-request depth, or one whose record expired, is no
such run."""
import json

import shard
import tested

TREE = 'a' * 40


def answering(monkeypatch, held):
    asked = []

    def gh(path):
        asked.append(path)
        name = path.split('name=')[1].split('&')[0]
        return json.dumps({'artifacts': held.get(name, [])})
    monkeypatch.setattr(shard, 'gh', gh)
    return asked


def test_a_release_run_of_the_same_tree_is_found(monkeypatch):
    answering(monkeypatch, {f'tested-release-{TREE}': [{'expired': False, 'workflow_run': {'id': 7}}]})
    assert tested.found('acme/repo', TREE) == 7


def test_a_nightly_run_of_the_same_tree_is_found(monkeypatch):
    answering(monkeypatch, {f'tested-nightly-{TREE}': [{'expired': False, 'workflow_run': {'id': 9}}]})
    assert tested.found('acme/repo', TREE) == 9


def test_an_expired_record_or_none_is_not(monkeypatch):
    asked = answering(monkeypatch, {f'tested-release-{TREE}': [{'expired': True, 'workflow_run': {'id': 7}}]})
    assert tested.found('acme/repo', TREE) is None
    # a pull request's run records nothing, so no depth below release is ever asked for
    assert sorted(a.split('name=')[1].split('&')[0] for a in asked) == [f'tested-nightly-{TREE}', f'tested-release-{TREE}']
