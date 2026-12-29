"""The weekly improvement round runs only on something added since the last one to build on
(req/lab/round-on-additions): its own precondition, asked over drawn commits and live lists.

How it works: each case runs the task's preconditions.mjs under Node in a process, over a scratch repo holding the
live lists it reads, and reads its answer.
"""
import json
import os
import sys

import pytest

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
sys.path.insert(0, os.path.join(ROOT, 'dev', 'tools', 'build'))
from drivers import run_driver

GATE = os.path.join(ROOT, '.claudinite', 'local', 'packs', 'lab', 'tasks', 'improvement-round', 'preconditions.mjs')
NOW = '2026-12-29T06:00:00Z'
ASK = """
const { terms } = await import(process.argv[1]);
const { commits, now, windowDays } = JSON.parse(process.argv[2]);
console.log(JSON.stringify(terms['improvement-material-added'].holds({ commits }, { now, windowDays })));
"""


@pytest.fixture
def ask(tmp_path):
    def run(*commits, items=(), signal=True):
        for path, added in items:
            f = tmp_path / path
            f.parent.mkdir(parents=True, exist_ok=True)
            f.write_text(''.join(f"- id: item-{i}\n  added: '{d}'\n" for i, d in enumerate(added)))
        given = {'commits': {'list': list(commits)} if signal else None, 'now': NOW, 'windowDays': 7}
        out = run_driver(None, GATE, json.dumps(given), node_args=['--input-type=module', '-e', ASK], timeout=60,
                         check=False, env={**os.environ, 'CLAUDINITE_REPO_ROOT': str(tmp_path)})
        assert out.returncode == 0, out.stderr
        return json.loads(out.stdout)
    return run


def commit(*files, task=None, message='A change'):
    return {'sha': 'abcdef0123', 'message': message, 'files': list(files), 'task': task}


@pytest.mark.parametrize('path', [
    'studies/acme/algorithm/v2_acme.py', 'studies/acme/scorer.py', 'studies/acme/lab/truth/a.json',
    'studies/acme/docs/literature/a-paper.md', 'lab/trick_pool/pool.yaml', 'lab/recipe_book/recipes/acme.yaml'])
def test_something_to_build_on_starts_a_round_that_names_it(ask, path):
    answer = ask(commit('web/page.html'), commit(path))
    assert answer['holds'] is True
    assert path in ' '.join(answer['context'])


@pytest.mark.parametrize('path', [
    'web/base/a.js', 'studies/acme/web/a.js', 'studies/acme/lab/test_a.py', 'studies/acme/lab/README.md',
    'lab/recipe_book/imagej_dictionary.yaml', 'lab/improvement/runs.yaml', 'lab/trick_pool/test_pool.py'])
def test_a_change_that_gives_nothing_to_build_on_starts_none(ask, path):
    assert ask(commit(path))['holds'] is False


def test_a_task_s_own_commit_starts_no_round(ask):
    assert ask(commit('lab/trick_pool/pool.yaml', task='lab/improvement-round'))['holds'] is False


def test_the_owner_s_merge_of_a_task_s_pull_request_starts_no_round(ask):
    merge = 'Merge pull request #7 from acme/claudinite/lab/improvement-round/2026-12-20-0-81a3\n\nImprovement round'
    assert ask(commit('lab/trick_pool/pool.yaml', message=merge))['holds'] is False


LIST = 'studies/acme/lab/frontier.yaml'


def test_an_item_a_person_added_to_a_live_list_since_the_last_round_starts_one(ask):
    answer = ask(commit(LIST), items=[(LIST, ['2026-12-01', '2026-12-26'])])
    assert answer['holds'] is True
    assert 'item-1' in ' '.join(answer['context']) and 'item-0' not in ' '.join(answer['context'])


def test_an_item_dated_the_day_of_the_last_round_counts(ask):
    assert ask(commit(LIST), items=[(LIST, ['2026-12-22'])])['holds'] is True


def test_a_live_list_a_person_removed_starts_none(ask):
    assert ask(commit(LIST))['holds'] is False


def test_a_live_list_changed_with_no_new_item_starts_none(ask):
    assert ask(commit(LIST), items=[(LIST, ['2026-12-01', '2026-12-20'])])['holds'] is False


def test_an_item_a_round_added_starts_none(ask):
    assert ask(commit(LIST, task='lab/improvement-round'), items=[(LIST, ['2026-12-26'])])['holds'] is False


def test_commits_that_could_not_be_read_fail_the_ask_rather_than_decline_it(ask):
    assert 'error' in ask(signal=False)
