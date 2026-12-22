"""What a test run makes once, whichever of its workers asks first: kept, as JSON, in a folder the run's workers share,
the others waiting for it.

How it works: the first worker to ask takes a file lock (fcntl) in the run's shared folder and writes the answer as
JSON; the others wait on the lock and read it.
"""
import fcntl
import json
import os


def once_a_run(tmp_path_factory, key, make):
    """make()'s answer, made by the first case of the run asking for key; key, a file's name."""
    base = tmp_path_factory.getbasetemp()
    folder = (base.parent if os.environ.get('PYTEST_XDIST_WORKER') else base) / 'once-a-run'
    folder.mkdir(exist_ok=True)
    kept = folder / f'{key}.json'
    with open(folder / f'{key}.lock', 'w') as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        if kept.exists():
            return json.loads(kept.read_text())
        answer = make()
        kept.write_text(json.dumps(answer))
        return answer
