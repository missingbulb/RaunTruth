"""A Claude Code PreToolUse hook: a session's git push waits on the Claudinite checks over the change, and a blocking
finding stops it, so the finding costs seconds here rather than a CI run. Reads the hook's tool call on stdin.
    python3 dev/tools/build/push_gate.py [CHECK ...]      CHECK, the command judging the change (the CI gate's)"""
import json
import os
import re
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
CHECK = [os.path.join(ROOT, '.claudinite', 'bin', 'cn'), 'check', 'work-and-world']
# git push, wherever it stands in a chain of commands
PUSH = re.compile(r'(^|[;&|(]\s*|\s)git(\s+-\S+(\s+\S+)?)*\s+push\b')
# the hook's own way of refusing a tool call, its stderr told to the session
BLOCK = 2


def pushes(call):
    return call.get('tool_name') == 'Bash' and bool(PUSH.search(call.get('tool_input', {}).get('command', '')))


def main(check):
    if not pushes(json.load(sys.stdin)):
        return 0
    env = dict(os.environ)
    if not env.get('GITHUB_TOKEN'):
        # the world checks read the repository's GitHub state; where gh is not signed in they run without it
        token = subprocess.run(['gh', 'auth', 'token'], capture_output=True, text=True) if subprocess.run(['sh', '-c', 'command -v gh'], capture_output=True).returncode == 0 else None
        if token and token.returncode == 0:
            env['GITHUB_TOKEN'] = token.stdout.strip()
    done = subprocess.run(check, cwd=ROOT, env=env, capture_output=True, text=True)
    if done.returncode == 0:
        return 0
    out = (done.stdout + done.stderr).strip().splitlines()
    print('The Claudinite checks broke on this change; fix what they found, then push again:', file=sys.stderr)
    print('\n'.join(line for line in out if not line.startswith('advisory') and not line.startswith('  why:'))[-4000:], file=sys.stderr)
    return BLOCK


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:] or CHECK))
