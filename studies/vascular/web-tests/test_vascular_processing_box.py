"""req/vascular/model/run: what the page's Processing box is given, the study's list (web/algorithms.json). Each
algorithm's icon, name and steps are what its module says."""
import importlib
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
STUDY = os.path.join(HERE, '..')
sys.path.insert(0, os.path.join(STUDY, 'algorithm'))

import vascular


def offered():
    return json.load(open(os.path.join(STUDY, 'web', 'algorithms.json')))


def test_every_offered_algorithm_reads_as_its_module_says():
    for a in offered():
        about = '\n'.join([a['about']] if isinstance(a['about'], str) else a['about'])
        mod = importlib.import_module(vascular.VERSIONS[a['key']].args[0])
        assert (a['title'], a['icon'], about) == (mod.TITLE, mod.ICON, mod.STEPS)
