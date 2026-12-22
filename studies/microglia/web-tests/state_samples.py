"""The image the shell's states walk loads in this study (web-tests/test_shell_states_page.py): the study's drawn
section of two cells, one of them in the first of the walk's areas, which the walk then opens on, kept as the one file
the page stores a cellSens pair in. The tests asked of every study take `found`, a section of five."""
import os
import sys
import tempfile

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'algorithm-tests'))
from synthetic_microglia import write, zipped  # noqa: E402  (found once its folder is on the path)


def image(d):
    return section(d, [(4.0, 4.0), (38.0, 40.0)], 60)


def found(d):
    return section(d, [(12.0, 12.0), (48.0, 14.0), (80.0, 22.0), (14.0, 60.0), (76.0, 74.0)], 96)


def section(d, cells, side_um):
    with tempfile.TemporaryDirectory() as pair:
        write(pair, 'section', cells, side_um=side_um)
        kept = zipped(pair, 'section')
    path = os.path.join(d, 'microglia.vsi')
    with open(path, 'wb') as f:
        f.write(kept)
    return path
