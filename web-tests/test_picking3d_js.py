"""Which element of a 3D drawing is under the pointer (req/shell/study/sandbox/picking), in Node (test_picking3d.mjs)."""
import os

from drivers import run_driver

HERE = os.path.dirname(os.path.abspath(__file__))


def test_picking_in_3d():
    run_driver(os.path.join(HERE, 'test_picking3d.mjs'))
