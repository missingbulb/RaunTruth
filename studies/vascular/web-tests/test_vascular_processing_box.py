"""req/vascular/model/run: what the page's Processing box is given, the study's list (web/algorithms.json). Every
algorithm it offers is one of the study's versions, in their order, with its icon, its name and its steps as a
Markdown outline, as its module says."""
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


def test_every_offered_algorithm_is_a_version_with_an_icon_a_name_and_its_steps():
    algos = offered()
    assert [a['key'] for a in algos] == list(vascular.VERSIONS)
    for a in algos:
        assert a['icon'] and a['title'], a
        about = '\n'.join([a['about']] if isinstance(a['about'], str) else a['about'])
        lines = [l for l in about.split('\n') if l.strip()]
        assert lines and all(l.lstrip().startswith('- ') for l in lines), about
        mod = importlib.import_module(vascular.VERSIONS[a['key']].args[0])
        assert (a['title'], a['icon'], about) == (mod.TITLE, mod.ICON, mod.STEPS)
