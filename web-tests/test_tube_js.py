"""A vessel as a tube's mesh and a drawing as binary glTF, the frame's 3D helpers (web/sandbox/inside/), in their own
JavaScript, run under Node (test_tube.mjs)."""
import os

from drivers import run_driver

HERE = os.path.dirname(os.path.abspath(__file__))


def test_tube_mesh():
    r = run_driver(os.path.join(HERE, 'test_tube.mjs'), check=False)
    assert r.returncode == 0, r.stdout + r.stderr
