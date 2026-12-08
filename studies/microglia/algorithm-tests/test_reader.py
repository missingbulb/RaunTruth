"""req/microglia/algorithm/reads-the-pair: the finder reads a cellSens image in plain numpy, as the page's Python must,
from the pair the page keeps as one file and from a .vsi with its folder beside it, alike."""
import os
import sys

import numpy as np
import pytest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'algorithm'))
import cellsens  # noqa: E402  (found once its folder is on the path)
import microglia_finder  # noqa: E402  (found once its folder is on the path)
from synthetic_microglia import UM, cells, planes, write, zipped  # noqa: E402  (found once its folder is on the path)
from cellsens_fixture import write_pair  # noqa: E402  (found once its folder is on the path)


def test_the_pair_and_the_kept_file_read_alike(tmp_path):
    at = cells(side_um=60, n=2)
    vsi = write(str(tmp_path), 'scan', at, side_um=60)
    kept = tmp_path / 'kept.vsi'
    kept.write_bytes(zipped(str(tmp_path), 'scan'))
    a, um_a = cellsens.read(vsi)
    b, um_b = cellsens.read(str(kept))
    drawn = planes(at, side_um=60)
    assert np.array_equal(a, np.moveaxis(drawn, 0, -1)) and np.array_equal(a, b)
    assert um_a == um_b == pytest.approx(UM)
    image = microglia_finder.read(str(kept))
    assert np.array_equal(image['iba1'], drawn[1])


def test_a_vsi_without_its_folder_says_where_its_pixels_are(tmp_path):
    vsi = write(str(tmp_path), 'scan', cells(side_um=60, n=1), side_um=60)
    os.rename(vsi, tmp_path / 'alone.vsi')
    with pytest.raises(ValueError, match='folder'):
        cellsens.read(str(tmp_path / 'alone.vsi'))


@pytest.mark.parametrize('compression', ['j2k', 'jpeg'])
def test_a_compressed_image_says_it_is_not_read(tmp_path, compression):
    write_pair(str(tmp_path), 'scan', planes(cells(side_um=30, n=1), side_um=30)[None], um=UM, zstep=1.0,
               names=['DAPI', 'GFP', 'Cy3'], colours=[(0, 0, 255)] * 3, compression=compression)
    with pytest.raises(ValueError, match='compression'):
        cellsens.read(str(tmp_path / 'scan.vsi'))


def test_a_stack_says_the_study_reads_one_plane(tmp_path):
    p = planes(cells(side_um=30, n=1), side_um=30)
    write_pair(str(tmp_path), 'scan', np.stack([p, p]), um=UM, zstep=1.0, names=['DAPI', 'GFP', 'Cy3'],
               colours=[(0, 0, 255)] * 3)
    with pytest.raises(ValueError, match='one focal plane'):
        cellsens.read(str(tmp_path / 'scan.vsi'))
