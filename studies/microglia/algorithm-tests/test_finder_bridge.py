"""req/microglia/algorithm/runs-in-the-page: Run algorithm runs in the page's Python, Pyodide with only the packages the
study's study.json names, through web/bridge.js (finder_bridge_driver.mjs, under Node), on a drawn cellSens image kept
the way the page keeps one; each algorithm the study lists finds every drawn cell."""
import os

import pytest

from drivers import run_driver
from synthetic_microglia import cells, write, zipped

pytestmark = pytest.mark.full

HERE = os.path.dirname(os.path.abspath(__file__))


def test_the_page_runs_the_finder(tmp_path):
    at = cells(side_um=150, n=12)
    write(str(tmp_path), 'scan', at, side_um=150)
    kept = tmp_path / 'scan.vsi'
    kept.write_bytes(zipped(str(tmp_path), 'scan'))
    r = run_driver(os.path.join(HERE, 'finder_bridge_driver.mjs'), str(kept), len(at), timeout=300, check=False)
    print(r.stdout, r.stderr)
    if r.returncode == 2:
        pytest.skip(r.stderr.strip())
    assert r.returncode == 0, r.stdout + r.stderr
