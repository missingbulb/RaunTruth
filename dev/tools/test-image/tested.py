"""Whether main may be released (req/checks/ci-sets/release-gate): its newest commit that is not a release, and the Tests
run GitHub records on that commit; a run still going is waited on. Prints "passed URL", "failed URL", "running URL" or
"none" and the commit, and exits 0 only on "passed". Run from the repo root, main fetched:

  python3 dev/tools/test-image/tested.py OWNER/REPO REF

How it works: it asks git log in a process for the last commit before a release.
"""
import json
import subprocess
import sys
import time

import shard

RELEASE = 'Claudinite-Task: cloudflare-site/site-release'
# the events whose runs test main itself; a pull request's run tests its merge with main, not main
MAINS = ('push', 'workflow_dispatch', 'schedule')
# how long a run still going is waited on, and how often it is asked again, in seconds
WAIT = 3600
POLL = 30


def gh(path):
    return shard.gh(path)


def subject(repo, ref):
    """The newest commit at or under ref whose message carries no release trailer: a release only stamps the version."""
    return subprocess.run(['git', '-C', repo, 'log', '-1', '--first-parent', '--invert-grep', f'--grep=^{RELEASE}$', '--format=%H', ref],
                          check=True, capture_output=True, text=True).stdout.strip()


def runs(repo, sha):
    """The Tests runs on sha, newest first."""
    return json.loads(gh(f'repos/{repo}/actions/workflows/tests.yml/runs?head_sha={sha}&per_page=20'))['workflow_runs']


def verdict(found):
    """('passed' | 'failed' | 'running' | 'none', the deciding run's URL): the newest run testing main decides."""
    mine = [r for r in found if r['event'] in MAINS]
    if not mine:
        return 'none', None
    r = mine[0]
    if r['status'] != 'completed':
        return 'running', r['html_url']
    return ('passed' if r['conclusion'] == 'success' else 'failed'), r['html_url']


def waited(repo, sha, wait=WAIT, poll=POLL, sleep=time.sleep):
    """The verdict on sha, asked again every poll seconds while its run is still going, up to wait seconds."""
    said, slept = verdict(runs(repo, sha)), 0
    while said[0] == 'running' and slept < wait:
        sleep(poll)
        slept += poll
        said = verdict(runs(repo, sha))
    return said


if __name__ == '__main__':
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    sha = subject('.', sys.argv[2])
    state, url = waited(sys.argv[1], sha)
    print(' '.join(w for w in (state, url, 'on', sha) if w))
    sys.exit(0 if state == 'passed' else 1)
