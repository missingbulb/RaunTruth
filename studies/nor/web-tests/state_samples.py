"""The image the shell's states walk loads in this study (web-tests/test_shell_states_page.py), and the one the tests
of every study run it on: the study's drawn slide, which every finder finds nodes in."""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'algorithm-tests'))
from synthetic_nor import nor_image  # noqa: E402  (found once its folder is on the path)


def image(d):
    return nor_image(os.path.join(d, 'nor.tif'))
