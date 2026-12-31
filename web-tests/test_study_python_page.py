"""req/shell/study/sandbox/algorithm, req/checks/every-study: every study's own Python runs on the study page as a person
runs it, in the study's worker in the sandbox, in a browser, with nothing standing in for any of it: its default version,
on its sample image, finds the elements the lab's own Python finds. test_study_imports.py asks the same under Node, where no
sandbox holds it.

How it works: one case per study, by its id (every_study.py); the site is built into a scratch folder and served, and
study_python_driver.mjs opens the sample there, runs the study on it and downloads the analysis.
"""
import json
import os
import shutil
import sys

import pytest

from drivers import run_driver
from every_study import HERE, REPO, STUDIES, study

pytestmark = pytest.mark.full


@pytest.fixture(scope='module')
def site(tmp_path_factory):
    sys.path.insert(0, os.path.join(REPO, 'dev', 'tools', 'build'))
    import build
    at = tmp_path_factory.mktemp('built') / 'site'
    build.assemble(REPO, str(at), {})
    # the analytics loader the release's own tree holds, which the app's pages load from the site's top
    shutil.copy(os.path.join(REPO, 'dev', 'build', 'site', 'analytics.js'), at / 'analytics.js')
    build.offline_list(str(at))
    return at


@pytest.mark.parametrize('i', STUDIES)
def test_a_study_s_python_runs_in_the_page_s_sandbox(i, site, tmp_path):  # over a second: Pyodide itself starts, which is the case
    s = study(i)
    file = s.sample(tmp_path)
    found = s.ids(s.output(s.run(s.default, s.module.read(file)))['model'])
    r = run_driver(os.path.join(HERE, 'study_python_driver.mjs'), site, i, file)
    model = json.loads(next(line for line in r.stdout.splitlines() if line.startswith('model: '))[len('model: '):])
    assert found and s.ids(model) == found
