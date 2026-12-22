"""The rerun-is-not-a-fix guard, run through the engine's own pre-tool-use hook.

    python3 -m pytest .claudinite/local/packs/nor-finder/tests

How it works: each case hands the cn engine's pre-tool-use hook a drawn tool call as JSON on its input, in a process,
and reads whether it is refused; the engine's own hook is what is under test, so it cannot be called in process.
"""
import json
import subprocess

import pytest

from test_async_wait_predicate import CN, ROOT


def guarded(tmp_path, command):
    """Whether the hook names rerun-is-not-a-fix for a Bash call running this command."""
    transcript = tmp_path / 'transcript.jsonl'
    transcript.write_text('')
    event = {'hook_event_name': 'PreToolUse', 'tool_name': 'Bash', 'tool_input': {'command': command},
             'cwd': ROOT, 'session_id': 'acme', 'transcript_path': str(transcript)}
    out = subprocess.run([CN, 'hook', 'pre-tool-use'], input=json.dumps(event), capture_output=True, text=True, cwd=ROOT)
    return 'rerun-is-not-a-fix' in out.stdout + out.stderr


@pytest.mark.parametrize('command', [
    'gh api -X POST repos/acme/site/actions/runs/123/rerun-failed-jobs',
    'gh api -X POST repos/acme/site/actions/runs/123/rerun',
    'gh api -X POST repos/acme/site/actions/jobs/456/rerun',
    'gh run rerun 123 --failed',
    'cd repo && gh api -X POST repos/acme/site/actions/runs/9/rerun-failed-jobs',
])
def test_a_rerun_of_a_run_or_a_job_is_found(tmp_path, command):
    assert guarded(tmp_path, command)


@pytest.mark.parametrize('command', [
    'gh api repos/acme/site/actions/runs/123/jobs',
    'gh api repos/acme/site/actions/jobs/456/logs',
    'python3 -m pytest web-tests/test_rerun_page.py',
    "cat > notes.md <<'EOF'\nthe act a re-run clears: `gh run rerun`\nEOF",
])
def test_reading_a_run_and_a_test_named_rerun_are_not(tmp_path, command):
    assert not guarded(tmp_path, command)
