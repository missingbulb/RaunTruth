"""The suite-in-background guard, run through the engine's own pre-tool-use hook: a run of many tests (a pytest over
its workers or over a whole suite folder, or the test image's run) is refused in the foreground, where its failures
reach the session only once it ends; the quick loop (quick.py), about a minute, is not such a run, and its run of every
test a change reaches (quick.py affected) is.

    python3 -m pytest .claudinite/local/packs/nor-finder/tests

How it works: each case hands the cn engine's pre-tool-use hook a drawn tool call as JSON on its input, in a process,
and reads whether it is refused; the engine's own hook is what is under test, so it cannot be called in process.
"""
import json
import subprocess

import pytest

from test_async_wait_predicate import CN, ROOT


def guarded(tmp_path, tool_input):
    """Whether the hook names suite-in-background for a Bash call with this input."""
    transcript = tmp_path / 'transcript.jsonl'
    transcript.write_text('')
    event = {'hook_event_name': 'PreToolUse', 'tool_name': 'Bash', 'tool_input': tool_input,
             'cwd': ROOT, 'session_id': 'acme', 'transcript_path': str(transcript)}
    out = subprocess.run([CN, 'hook', 'pre-tool-use'], input=json.dumps(event), capture_output=True, text=True, cwd=ROOT)
    return 'suite-in-background' in out.stdout + out.stderr


SUITE = 'python3 -m pytest web-tests studies -n auto --dist worksteal > /tmp/acme.log 2>&1'


@pytest.mark.parametrize('tool_input', [{'command': SUITE}, {'command': SUITE, 'run_in_background': False},
                                        {'command': 'cd acme && pytest -q -n 4 lab'},
                                        {'command': 'python3 -m pytest web-tests studies lab/trick_pool'},
                                        {'command': 'sh dev/tools/test-image/run.sh rauntruth-tests'},
                                        {'command': 'python3 dev/tools/test-image/quick.py --with test_acme affected > /tmp/acme.log'}],
                         ids=['unset', 'false', 'chained', 'serial-suite', 'test-image', 'every-test-a-change-reaches'])
def test_a_suite_in_the_foreground_is_found(tmp_path, tool_input):
    assert guarded(tmp_path, tool_input)


@pytest.mark.parametrize('tool_input', [{'command': SUITE, 'run_in_background': True},
                                        {'command': 'python3 -m pytest web-tests/test_acme.py -q'},
                                        {'command': 'python3 -m pytest web-tests/test_acme.py lab/tests/test_acme.py -q -n 2'},
                                        {'command': 'python3 -m pytest web-tests -m "not full" -q'},
                                        {'command': 'python3 dev/tools/test-image/quick.py --with test_acme'},
                                        {'command': 'python3 dev/tools/test-image/quick.py affected', 'run_in_background': True},
                                        {'command': 'python3 dev/tools/test-image/quick.py list'},
                                        {'command': 'grep -n "pytest -n auto" REPO_STRUCTURE.md'}],
                         ids=['background', 'one-file', 'named-files-on-workers', 'without-node', 'quick-loop', 'affected-in-background',
                              'quick-list', 'not-a-run'])
def test_a_background_suite_or_a_short_run_is_not(tmp_path, tool_input):
    assert not guarded(tmp_path, tool_input)
