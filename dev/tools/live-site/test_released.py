"""req/checks/live-site: after a push to main, the live check waits for a release that holds the push's commit to be served,
whichever run woke that release (released.sh)."""
import functools
import http.server
import json
import os
import subprocess
import threading

import pytest

HERE = os.path.dirname(os.path.abspath(__file__))
RELEASE = 'Claudinite-Task: cloudflare-site/site-release'


def git(repo, *args):
    return subprocess.run(['git', '-C', repo, *args], check=True, capture_output=True, text=True).stdout.strip()


def commit(repo, message, version=None):
    if version:
        with open(os.path.join(repo, 'package.json'), 'w') as f:
            json.dump({'version': version}, f)
    git(repo, 'add', '-A')
    git(repo, 'commit', '-q', '--allow-empty', '-m', message)
    return git(repo, 'rev-parse', 'HEAD')


@pytest.fixture
def repo(tmp_path):
    origin, work = str(tmp_path / 'origin.git'), str(tmp_path / 'work')
    subprocess.run(['git', 'init', '-q', '--bare', '-b', 'main', origin], check=True)
    subprocess.run(['git', 'clone', '-q', origin, work], check=True, capture_output=True)
    git(work, 'config', 'user.email', 'acme@example.com')
    git(work, 'config', 'user.name', 'acme')
    git(work, 'checkout', '-q', '-b', 'main')
    commit(work, 'start', '1.0.0')
    commit(work, f'Release site version 1.0.0\n\n{RELEASE}')
    return work


@pytest.fixture
def site(tmp_path):
    root = tmp_path / 'site'
    root.mkdir()
    serve = lambda v: (root / 'index.html').write_text(f'<html title="version {v}"></html>')
    server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(root)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    yield f'http://127.0.0.1:{server.server_address[1]}/', serve
    server.shutdown()


def released(repo, sha, url, wait=3):
    out = subprocess.run(['sh', os.path.join(HERE, 'released.sh'), sha, url], cwd=repo, capture_output=True, text=True, timeout=60,
                         env={**os.environ, 'WAIT': str(wait), 'POLL': '1'})
    assert out.returncode == 0, out.stderr
    return out.stdout.strip()


def test_a_release_another_run_woke_that_holds_the_commit_is_checked_at_once(repo, site):
    url, serve = site
    sha = commit(repo, 'a change')
    commit(repo, f'Release site version 1.0.1\n\n{RELEASE}', '1.0.1')
    git(repo, 'push', '-q', 'origin', 'main')
    serve('1.0.1')
    assert released(repo, sha, url) == 'check 1.0.1'


def test_a_release_not_yet_served_is_waited_for_and_then_not_checked(repo, site):
    url, serve = site
    sha = commit(repo, 'a change')
    commit(repo, f'Release site version 1.0.1\n\n{RELEASE}', '1.0.1')
    git(repo, 'push', '-q', 'origin', 'main')
    serve('1.0.0')
    assert released(repo, sha, url).startswith('none')


def test_a_release_from_before_the_commit_is_not_its_release(repo, site):
    url, serve = site
    sha = commit(repo, 'a change')
    git(repo, 'push', '-q', 'origin', 'main')
    serve('1.0.0')
    assert released(repo, sha, url).startswith('none')
