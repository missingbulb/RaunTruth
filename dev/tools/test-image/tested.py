"""Whether a tree was already tested deep enough to release (req/checks/ci-sets/release-gate): a Tests run at release
depth or deeper records, once every Chromium group and the Claudinite checks passed, an artifact named for its depth and
the tree it tested; a push to main whose tree has one is released on it, and one whose tree has none runs Tests first.
Run from the repo root:

  python3 dev/tools/test-image/tested.py OWNER/REPO TREE   the id of a run that tested TREE that deep, or "none"
"""
import json
import sys

import shard

# the depths deep enough to release on
DEEP = ('release', 'nightly')


def name(depth, tree):
    return f'tested-{depth}-{tree}'


def found(repo, tree):
    """The id of a run whose record of having tested tree at a releasable depth has not expired, or None."""
    for depth in DEEP:
        held = json.loads(shard.gh(f'repos/{repo}/actions/artifacts?name={name(depth, tree)}&per_page=5'))['artifacts']
        live = [a for a in held if not a['expired']]
        if live:
            return live[0]['workflow_run']['id']
    return None


if __name__ == '__main__':
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    print(found(sys.argv[1], sys.argv[2]) or 'none')
