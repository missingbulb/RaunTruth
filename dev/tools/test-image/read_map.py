"""The map of what each test of the quick loop reads (reads.py), as this machine holds it (req/checks/quick-loop/reads).
The daily test-read-map task keeps it as an artifact of its run on main, and quick.py takes the newest from there, asking
GitHub at most once a day and keeping it beside pytest's own cache. Without one, whatever the reason, the quick loop runs
every test it holds; deleting the folder KEPT names has the next run ask again.
"""
import datetime
import io
import json
import os
import subprocess
import time
import zipfile

import reads

ARTIFACT = 'test-read-map'
KEPT = os.path.join(reads.ROOT, '.pytest_cache', 'read-map')
# how long an answer holds, in seconds, a refusal too
HOLDS = 24 * 3600
# how long one question to GitHub may take, in seconds
PATIENCE = 20


def gh(path):
    """What GitHub's API answers at path, as bytes; gh names the checkout's own repo in {owner}/{repo}."""
    done = subprocess.run(['gh', 'api', 'repos/{owner}/{repo}/' + path], cwd=reads.ROOT, capture_output=True, timeout=PATIENCE)
    if done.returncode:
        raise OSError(done.stderr.decode(errors='replace').strip() or f'gh ended with {done.returncode}')
    return done.stdout


def newest(listed):
    """The newest artifact of those listed that a run on this repo's main left and GitHub still holds."""
    runs = [(a, a.get('workflow_run') or {}) for a in listed if not a['expired']]
    ours = [a for a, run in runs if run.get('head_branch') == 'main' and run.get('head_repository_id') == run.get('repository_id')]
    return max(ours, key=lambda a: a['created_at'], default=None)


def download(ask):
    found = newest(json.loads(ask(f'actions/artifacts?name={ARTIFACT}&per_page=20'))['artifacts'])
    if found is None:
        raise OSError('main has no such artifact yet')
    with zipfile.ZipFile(io.BytesIO(ask(f'actions/artifacts/{found["id"]}/zip'))) as z:
        return usable(json.loads(z.read(z.namelist()[0])))


def usable(found):
    """found, where it has a map's parts and shape; anything else raises."""
    {t: [found['sets'][n] for n in ns] for t, ns in found['tests'].items()}
    datetime.date.fromisoformat(found['recorded']['at'])
    return {**found, 'all': list(found['all'])}


def _keep(name, value):
    os.makedirs(KEPT, exist_ok=True)
    whole = os.path.join(KEPT, name)
    with open(f'{whole}.{os.getpid()}', 'w', encoding='utf-8') as f:
        json.dump(value, f)
    os.replace(f.name, whole)


def _kept(name):
    try:
        with open(os.path.join(KEPT, name), encoding='utf-8') as f:
            return json.load(f)
    except (OSError, ValueError):
        return None


def current(ask=gh, now=None):
    """The map to pick by, or None, and why the last question to GitHub brought none, or None where it did."""
    now = time.time() if now is None else now
    asked = _kept('asked.json')
    if not asked or not 0 <= now - asked['at'] < HOLDS:
        asked = {'at': now, 'refused': None}
        try:
            _keep('map.json', download(ask))
        # no gh, no network, no sign-in, nothing there, or not a map: the loop runs without it, and says why
        except (OSError, subprocess.SubprocessError, ValueError, LookupError, TypeError, AttributeError, zipfile.BadZipFile) as e:
            asked['refused'] = f'{type(e).__name__}: {e}'.splitlines()[0]
        _keep('asked.json', asked)
    return _kept('map.json'), asked['refused']
