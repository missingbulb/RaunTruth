"""Whether a push to main has anything for the site release to ship, asked of the release's own decision (release/ships.mjs):
The Release workflow wakes the release, and waits to check the released site, only when it does (req/checks/live-site).

    python3 -m pytest .claudinite/local/packs/nor-finder/tests

How it works: each case builds a small git history in a scratch repo and runs release/ships.mjs under Node in a
process on a commit, reading its answer; git's history is the input, so it cannot be drawn in memory.
"""
import json
import os
import subprocess

import pytest

SHIPS = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'release', 'ships.mjs'))
RELEASE = 'Claudinite-Task: cloudflare-site/site-release'


def git(repo, *args):
    return subprocess.run(['git', '-C', repo, *args], check=True, capture_output=True, text=True).stdout.strip()


def commit(repo, message, files=()):
    for f in files:
        os.makedirs(os.path.dirname(os.path.join(repo, f)) or repo, exist_ok=True)
        with open(os.path.join(repo, f), 'a') as out:
            out.write(message + '\n')
    git(repo, 'add', '-A')
    git(repo, 'commit', '-q', '--allow-empty', '-m', message)
    return git(repo, 'rev-parse', 'HEAD')


@pytest.fixture
def repo(tmp_path):
    r = str(tmp_path)
    git(r, 'init', '-q', '-b', 'main')
    git(r, 'config', 'user.email', 'acme@example.com')
    git(r, 'config', 'user.name', 'acme')
    with open(os.path.join(r, 'wrangler.json'), 'w') as f:
        json.dump({'build': {'command': 'make', 'watch_dir': ['web']}, 'assets': {'directory': './out'}}, f)
    commit(r, 'start', ['web/page.html', 'package.json'])
    commit(r, f'Release site version 1.0.0\n\n{RELEASE}', ['package.json'])
    return r


def ships(repo, sha):
    out = subprocess.run(['node', SHIPS, sha], cwd=repo, capture_output=True, text=True, timeout=60,
                         env={**os.environ, 'GITHUB_WORKSPACE': repo})
    assert out.returncode == 0, out.stderr
    return out.stdout.strip()


def test_a_change_to_what_the_site_ships_is_released(repo):
    assert ships(repo, commit(repo, 'a page change', ['web/page.html'])).startswith('yes')


def test_a_change_to_nothing_the_site_ships_is_not(repo):
    assert ships(repo, commit(repo, 'a test change', ['tests/test_page.py'])).startswith('no')


def test_an_unreleased_shipping_change_before_the_commit_still_is(repo):
    commit(repo, 'a page change', ['web/page.html'])
    assert ships(repo, commit(repo, 'a test change', ['tests/test_page.py'])).startswith('yes')


def test_a_change_released_already_is_not(repo):
    sha = commit(repo, 'a page change', ['web/page.html'])
    commit(repo, f'Release site version 1.0.1\n\n{RELEASE}', ['package.json'])
    assert ships(repo, git(repo, 'rev-parse', 'HEAD')).startswith('no')
    assert sha
