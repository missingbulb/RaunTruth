"""req/shell/study/sandbox/algorithm: Pyodide starts from bytes as the page's worker starts it, asking the network for its two
files alone, and is the version the page pins (pyodide_shim_driver.mjs).

How it works: pyodide_shim_driver.mjs starts the installed Pyodide under Node through web/python_worker.js.
"""
import json
import os
import re

import pytest

from drivers import run_driver

HERE = os.path.dirname(os.path.abspath(__file__))
PYTHON_FILES = os.path.join(HERE, '..', 'web', 'study', 'python_files.js')

pytestmark = pytest.mark.full


def test_pyodide_loads_from_bytes_asking_for_two_files():
    """An upgrade that asks for another file fails here, naming it."""
    got = json.loads(run_driver(os.path.join(HERE, 'pyodide_shim_driver.mjs')).stdout.splitlines()[-1])
    assert sorted(got['asked']) == ['pyodide.asm.wasm', 'python_stdlib.zip']
    assert got['sum'] == 45


def test_the_pyodide_the_page_pins_is_the_one_tested():
    with open(PYTHON_FILES, encoding='utf-8') as f:
        pinned = re.search(r'/pyodide/v([^/]+)/full/', f.read()).group(1)
    with open(os.path.join(HERE, 'node_modules', 'pyodide', 'package.json'), encoding='utf-8') as f:
        assert pinned == json.load(f)['version']
