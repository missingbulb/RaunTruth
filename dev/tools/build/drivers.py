"""Runs a test's Node driver for a pytest test: its output printed, which pytest shows for a failed test; no Node here,
or exit 2, the driver saying it cannot run here (no Playwright, no browser), a skip, which CI fails (pytest_ci.py); any
other non-zero exit a failure carrying what it said. One still running at timeout is asked to stop, then stopped, and the failure says
how far it got. check=False: for a test that reads the exit code and the output itself; node_args: Node's own
arguments, before the script (an inline one: node_args=['--input-type=module', '-e', code], path=None)."""
import os
import pathlib
import shutil
import subprocess

import pytest

NODE = shutil.which('node')
# how long a driver asked to stop has to say how far it got
STOPPING = 10
# how long a driver runs before it is taken for hung: each of its waits has its own deadline (web-tests/deadlines.mjs),
# so this stops only one stuck between them, and sits well past the longest driver's run on a loaded runner
HUNG = 600
# preloaded into each Node of a run recording what its tests read (TEST_READS; dev/tools/test-image/reads.py)
READS = pathlib.Path(__file__).resolve().parents[1] / 'test-image' / 'reads_recorder.mjs'


def run_driver(path, *args, timeout=HUNG, env=None, cwd=None, check=True, node_args=()):
    if not NODE:
        pytest.skip('node missing')
    if os.environ.get('TEST_READS'):
        node_args = ['--import', READS.as_uri(), *node_args]
        if env is not None:
            env = {**env, 'TEST_READS': os.environ['TEST_READS'], 'PYTEST_CURRENT_TEST': os.environ.get('PYTEST_CURRENT_TEST', '')}
    command = [NODE, *node_args, *([path] if path else []), *map(str, args)]
    with subprocess.Popen(command, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, env=env, cwd=cwd) as p:
        try:
            out, err = p.communicate(timeout=timeout)
        except subprocess.TimeoutExpired:
            # asked to stop first, so it says what it was doing; killed if it does not
            p.terminate()
            try:
                out, err = p.communicate(timeout=STOPPING)
            except subprocess.TimeoutExpired:
                p.kill()
                out, err = p.communicate()
            pytest.fail(f'{path or "the script"} still running after {timeout:g} s; it had got this far:\n{out}{err}')
    r = subprocess.CompletedProcess(command, p.returncode, out, err)
    if not check:
        return r
    print(out, err)
    if r.returncode == 2:
        pytest.skip(err.strip())
    assert r.returncode == 0, out + err
    return r
