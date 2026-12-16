"""req/checks/other-engines: the nightly run on Firefox and WebKit fails the night only for an engine whose browser the page
supports (web/browsers.json); for any other its failures are reported and the night stays green."""
import importlib.util
import os
import re

import pytest

pytestmark = pytest.mark.full

SCRIPT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'dev', 'tools', 'build', 'other_engines.py')
spec = importlib.util.spec_from_file_location('other_engines', SCRIPT)
other_engines = importlib.util.module_from_spec(spec)
spec.loader.exec_module(other_engines)

CHROMIUM_ONLY = [{'name': 'Chrome', 'from': 114}, {'name': 'Edge', 'from': 114}]
WITH_FIREFOX = CHROMIUM_ONLY + [{'name': 'Firefox', 'from': 125}]


def test_an_engine_counts_only_once_its_browser_is_supported():
    assert not other_engines.counts('firefox', CHROMIUM_ONLY)
    assert other_engines.counts('firefox', WITH_FIREFOX)
    assert not other_engines.counts('webkit', WITH_FIREFOX)
    assert other_engines.counts('webkit', WITH_FIREFOX + [{'name': 'Safari', 'from': 17}])


def test_an_engine_it_does_not_know_is_refused():
    with pytest.raises(ValueError):
        other_engines.counts('servo', WITH_FIREFOX)


def test_a_failure_is_reported_and_kept_green_where_the_browser_is_not_supported(capsys):
    assert other_engines.verdict('firefox', 1, CHROMIUM_ONLY) == 0
    assert 'Firefox' in capsys.readouterr().out
    assert other_engines.verdict('firefox', 1, WITH_FIREFOX) == 1
    assert other_engines.verdict('firefox', 0, WITH_FIREFOX) == 0


def test_a_run_that_could_not_collect_or_finish_its_tests_fails_whatever_the_engine():
    for code in (2, 3, 4, 5):
        assert other_engines.verdict('firefox', code, CHROMIUM_ONLY) == code


def test_the_run_leaves_out_only_what_chromium_alone_can_measure():
    """A test marked chromium_only (it needs what only Playwright's Chromium offers) is left out; the rest of the
    memory test's module, and every other full test, is run."""
    import subprocess
    import sys
    root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
    out = subprocess.run([sys.executable, '-m', 'pytest', '--collect-only', '-q', '-p', 'no:cacheprovider', *other_engines.SELECTED,
                          'studies/nor/web-tests/test_memory.py', 'web-tests/test_offline_page.py', 'web-tests/test_ruler_page.py'],
                         cwd=root, capture_output=True, text=True, timeout=120).stdout
    collected = [line for line in out.splitlines() if '::' in line]
    assert len(collected) >= 2, out
    assert not any('test_page_holds_no_more_after_repeats' in line for line in collected), collected
    assert not any('test_offline_page.py' in line for line in collected), collected
    assert any('test_ruler_page.py' in line for line in collected), collected



def test_the_run_leaves_out_the_tests_timed_against_a_bound():
    """A test marked alone is timed against a bound, which the Chromium runs measure with nothing else on the CPU; in
    the other engines' run every test shares it, so the bound would measure the load."""
    import subprocess
    import sys
    root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
    out = subprocess.run([sys.executable, '-m', 'pytest', '--collect-only', '-q', '-p', 'no:cacheprovider', *other_engines.SELECTED,
                          'studies/vascular/web-tests/test_model_js.py'],
                         cwd=root, capture_output=True, text=True, timeout=120).stdout
    collected = [line for line in out.splitlines() if '::' in line]
    assert not any('test_the_summarys_numbers_take_no_longer_than_their_bounds' in line for line in collected), collected


def test_a_runner_given_a_group_runs_that_group_alone():
    """GROUP names one of the groups the Chromium runners split the set by (shard.py); the engine's runner given one
    collects that group's tests and no other's, so an engine's night is split across runners as Chromium's is."""
    import subprocess
    import sys
    root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
    sys.path.insert(0, os.path.join(root, 'dev', 'tools', 'test-image'))
    import shard
    gs = shard.groups()
    args, env = other_engines.command('firefox')
    out = subprocess.run([*args, '--collect-only', '-q', '-p', 'no:cacheprovider', '-n', '0'], cwd=root, env={**env, 'GROUP': gs[0]['name']},
                         capture_output=True, text=True, timeout=300).stdout
    # the run is already quiet, so each file is said with how many of its tests were collected
    files = dict(line.rsplit(': ', 1) for line in out.splitlines() if re.fullmatch(r'\S+\.py: \d+', line))
    assert sum(int(n) for n in files.values()) >= 20, out[-2000:]
    assert {shard.group_of(f, gs) for f in files} == {gs[0]['name']}, sorted(f for f in files if shard.group_of(f, gs) != gs[0]['name'])



ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')


def workflow(name):
    import yaml
    with open(os.path.join(ROOT, '.github', 'workflows', name)) as f:
        return yaml.safe_load(f)


def test_the_tests_workflow_runs_on_chromium_alone():
    """req/checks/other-engines: a failure on Firefox or WebKit never turns a Tests run red, at any depth."""
    text = open(os.path.join(ROOT, '.github', 'workflows', 'tests.yml')).read()
    assert 'firefox' not in text and 'webkit' not in text


def test_the_other_engines_run_follows_a_green_nightly_tests_run():
    """The Other engines workflow starts when a Tests run finished, and runs only where that run was the scheduled one
    and passed, on the tree it tested; by hand too."""
    wf = workflow('other-engines.yml')
    on = wf[True]  # YAML reads the bare key `on` as true
    assert on['workflow_run']['workflows'] == ['Tests'] and on['workflow_run']['types'] == ['completed']
    assert 'workflow_dispatch' in on
    gate = wf['jobs']['groups']['if']
    assert "conclusion == 'success'" in gate and "event == 'schedule'" in gate
    text = open(os.path.join(ROOT, '.github', 'workflows', 'other-engines.yml')).read()
    assert 'workflow_run.head_sha' in text


def run(conclusion, id=1):
    return {'id': id, 'conclusion': conclusion, 'html_url': f'https://github.com/o/r/actions/runs/{id}', 'head_sha': 'abc'}


def test_the_last_run_is_the_newest_finished_one():
    assert other_engines.last_run([run('failure', 2), run('success', 1)])['id'] == 2
    assert other_engines.last_run([]) is None


def test_the_task_has_work_only_where_the_last_run_failed():
    """The daily fixing task hands off to an agent where the last finished run failed, and does nothing where it
    passed or none has finished; a cancelled or timed-out run is a failure to look at too."""
    assert not other_engines.needs_fixing(None)
    assert not other_engines.needs_fixing(run('success'))
    for c in ('failure', 'cancelled', 'timed_out'):
        assert other_engines.needs_fixing(run(c))
