"""A study's 3D drawing over the stack, sent from its worker in the sandbox's own frame (model3d_driver.mjs;
req/shell/study/sandbox/drawings/gltf, req/shell/study/sandbox/picking, req/shell/study/sandbox/voxels,
req/shell/study/sandbox/view-changes)."""
import os

import pytest
from drivers import run_driver

pytestmark = pytest.mark.full

HERE = os.path.dirname(os.path.abspath(__file__))


def test_a_3d_drawing_lies_on_the_stack():
    run_driver(os.path.join(HERE, 'model3d_driver.mjs'))
