"""req/shell/python/packages: every module of a study's own Python imports in Pyodide under Node with only the packages its
study.json names, as the worker picks them (study_imports_driver.mjs), each study a case of its own. It runs no algorithm:
what a study's Python answers is its own tests', and the shell's bridge carrying a run is test_study_runs.py's.

How it works: it lists the studies' folders, one case each, and study_imports_driver.mjs imports each study's modules
in Pyodide under Node.
"""
import os

import pytest

from drivers import run_driver

pytestmark = pytest.mark.full
HERE = os.path.dirname(os.path.abspath(__file__))
STUDIES = os.path.join(HERE, '..', 'studies')


def with_python():
    found = []
    for i in sorted(os.listdir(STUDIES)):
        path = os.path.join(STUDIES, i, 'study.json')
        if os.path.exists(path) and '"python"' in open(path, encoding='utf-8').read():
            found.append(i)
    return found


@pytest.mark.parametrize('study', with_python())
def test_every_module_imports_with_only_the_named_packages(study):
    import tifffile
    r = run_driver(os.path.join(HERE, 'study_imports_driver.mjs'), os.path.dirname(tifffile.__file__), study, check=False)
    print(r.stdout, r.stderr)
    if r.returncode == 2:
        pytest.skip(r.stderr.strip())
    assert r.returncode == 0, r.stdout + r.stderr
