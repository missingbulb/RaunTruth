"""The push gate (dev/tools/build/push_gate.py): a session's git push waits on the Claudinite checks."""
import io
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'dev', 'tools', 'build'))
import push_gate


def gate(command, check, tmp_path, monkeypatch, capsys, tool='Bash'):
    """The hook's answer to a tool call running command, with check standing in for the Claudinite checks; the check
    leaves a file behind where it ran."""
    ran = tmp_path / 'ran'
    monkeypatch.setattr(sys, 'stdin', io.StringIO(json.dumps({'tool_name': tool, 'tool_input': {'command': command}})))
    code = push_gate.main([sys.executable, '-c', f'open({str(ran)!r}, "w"); print("finding acme: a check broke"); raise SystemExit({check})'])
    return code, capsys.readouterr().err, ran.exists()


def test_a_push_the_checks_fail_is_blocked_with_their_findings(tmp_path, monkeypatch, capsys):
    code, said, ran = gate('git push -u origin claude/acme', 1, tmp_path, monkeypatch, capsys)
    assert (code, ran) == (2, True)
    assert 'a check broke' in said


def test_a_push_the_checks_pass_goes_ahead(tmp_path, monkeypatch, capsys):
    assert gate('cd /repo && git -C /repo push origin HEAD', 0, tmp_path, monkeypatch, capsys)[::2] == (0, True)


def test_a_command_that_pushes_nothing_runs_no_check(tmp_path, monkeypatch, capsys):
    for command in ('git status', 'git commit -m "push the button"', 'gh api repos/acme/acme/pulls'):
        assert gate(command, 1, tmp_path, monkeypatch, capsys)[::2] == (0, False), command
    assert gate('git push', 1, tmp_path, monkeypatch, capsys, tool='Read')[::2] == (0, False)


def test_a_gate_that_cannot_run_its_checks_refuses_the_push(tmp_path, monkeypatch, capsys):
    monkeypatch.setattr(sys, 'stdin', io.StringIO(json.dumps({'tool_name': 'Bash', 'tool_input': {'command': 'git push'}})))
    assert push_gate.main([str(tmp_path / 'no-such-check')]) == 2


def test_the_gate_runs_its_checks_from_the_repos_root():
    assert os.path.samefile(push_gate.ROOT, ROOT)
