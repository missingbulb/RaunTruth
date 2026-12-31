"""Vascular's model as the glTF the shell draws in 3D (web/model/vessel_gltf.js), in its own JavaScript, run under Node
(test_vessel_gltf.mjs)."""
import os

from drivers import run_driver

HERE = os.path.dirname(os.path.abspath(__file__))


def test_vessel_gltf():
    r = run_driver(os.path.join(HERE, 'test_vessel_gltf.mjs'), check=False)
    assert r.returncode == 0, r.stdout + r.stderr
