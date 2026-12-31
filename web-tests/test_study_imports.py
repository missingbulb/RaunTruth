"""req/shell/python/packages, req/checks/every-study: every study's own Python loads and runs in Pyodide, the page's runtime,
under Node with only the packages its study.json names, as the worker picks them (study_imports_driver.mjs), each study a
case of its own, known by its id alone (every_study.py). Every module of it imports, and its default version, run on its
sample image through the shell's bridge, finds the elements the lab's own Python finds. The page
answers a version no service, so a study whose version asks for one fails here.

How it works: one case per study, by its id (every_study.py); study_imports_driver.mjs imports each study's modules and
runs its default version in Pyodide under Node.
"""
import json
import os

import pytest

from drivers import run_driver
from every_study import HERE, STUDIES, study

pytestmark = pytest.mark.full


@pytest.mark.parametrize('i', STUDIES)
def test_a_study_loads_with_only_the_named_packages_and_runs_in_pyodide(i, tmp_path):
    import tifffile
    s = study(i)
    file = s.sample(tmp_path)
    found = s.ids(s.output(s.run(s.default, s.module.read(file)))['model'])
    run = tmp_path / 'run.json'
    run.write_text(json.dumps(dict(name=os.path.basename(file), file=file, version=s.default)))
    r = run_driver(os.path.join(HERE, 'study_imports_driver.mjs'), os.path.dirname(tifffile.__file__), i, run)
    ids = json.loads(next(line for line in r.stdout.splitlines() if line.startswith('ids: '))[len('ids: '):])
    assert found and ids == found
