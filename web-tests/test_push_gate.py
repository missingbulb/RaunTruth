"""The push gate (dev/tools/build/push_gate.py): a session's git push waits on the Claudinite checks."""
import json
import os
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GATE = os.path.join(ROOT, 'dev', 'tools', 'build', 'push_gate.py')


def gate(command, check, tmp_path, tool='Bash'):
    """The hook's answer to a tool call running command, with check standing in for the Claudinite checks; the check
    leaves a file behind where it ran."""
    ran = tmp_path / 'ran'
    call = [sys.executable, GATE, sys.executable, '-c', f'open({str(ran)!r}, "w"); print("finding: a check broke"); raise SystemExit({check})']
    done = subprocess.run(call, input=json.dumps({'tool_name': tool, 'tool_input': {'command': command}}), capture_output=True, text=True)
    return done.returncode, done.stderr, ran.exists()


def test_a_push_the_checks_fail_is_blocked_with_their_findings(tmp_path):
    code, said, ran = gate('git push -u origin claude/acme', 1, tmp_path)
    assert (code, ran) == (2, True)
    assert 'a check broke' in said


def test_a_push_the_checks_pass_goes_ahead(tmp_path):
    assert gate('cd /repo && git push origin HEAD', 0, tmp_path)[:1] == (0,)


def test_a_command_that_pushes_nothing_runs_no_check(tmp_path):
    for command in ('git status', 'git commit -m "push the button"', 'gh api repos/acme/acme/pulls'):
        assert gate(command, 1, tmp_path)[::2] == (0, False), command
    assert gate('git push', 1, tmp_path, tool='Read')[::2] == (0, False)


def test_the_check_the_hook_runs_by_default_is_the_repos_engine():
    sys.path.insert(0, os.path.dirname(GATE))
    import push_gate
    assert os.access(push_gate.CHECK[0], os.X_OK), push_gate.CHECK
