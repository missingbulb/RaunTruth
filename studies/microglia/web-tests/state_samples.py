"""The image the shell's states walk loads in this study (web-tests/test_shell_states_page.py): the study's drawn
section of two cells, one of them in the first of the walk's areas, which the walk then opens on, kept as the one file
the page stores a cellSens pair in."""
import os
import sys
import tempfile

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'algorithm-tests'))
from synthetic_microglia import write, zipped  # noqa: E402  (found once its folder is on the path)


def image(d):
    with tempfile.TemporaryDirectory() as pair:
        write(pair, 'section', [(4.0, 4.0), (38.0, 40.0)], side_um=60)
        kept = zipped(pair, 'section')
    path = os.path.join(d, 'microglia.vsi')
    with open(path, 'wb') as f:
        f.write(kept)
    return path
