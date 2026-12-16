"""The image the shell's style sweep loads in this study: one whose first area holds a NoR the finder finds, so the
walk opens on its card."""
import importlib.util
import os

SYNTHETIC = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'algorithm-tests', 'synthetic_nor.py')


def sweep(d):
    spec = importlib.util.spec_from_file_location('synthetic_nor', SYNTHETIC)
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return {'image': m.nor_image(os.path.join(d, 'nor.tif'), side=200, n=20, seed=21)}
