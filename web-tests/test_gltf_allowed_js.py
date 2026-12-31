"""req/shell/study/sandbox/drawings/gltf: what of a study's 3D drawing the page takes, under Node (test_gltf_allowed.mjs)."""
import os

from drivers import run_driver

HERE = os.path.dirname(os.path.abspath(__file__))


def test_a_3d_drawing_holds_only_what_it_may():
    r = run_driver(os.path.join(HERE, 'test_gltf_allowed.mjs'), check=False)
    assert r.returncode == 0, r.stdout + r.stderr
