"""req/vascular/model/run: what the page's Processing box is given, the study's list (web/algorithms.json) and its
numbers (web/algorithm_metrics.json). Every algorithm it offers is one of the study's versions, in their order, with
its icon, its name and its steps as a Markdown outline, as its module says; and the numbers the page shows are of
those versions, scored as the study's scorer says it scores."""
import importlib
import json
import importlib.util
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
STUDY = os.path.join(HERE, '..')
sys.path.insert(0, os.path.join(STUDY, 'algorithm'))

import vascular

# the study's own scorer, by a name of its own: every study's is scorer.py
_spec = importlib.util.spec_from_file_location('vascular_scorer', os.path.join(STUDY, 'scorer.py'))
scorer = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(scorer)

METRICS = os.path.join(STUDY, 'web', 'algorithm_metrics.json')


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


def test_the_metrics_the_page_shows_are_of_every_offered_version_and_say_how_they_were_scored():
    # regenerate with: python3 lab/run.py vascular --write
    q = json.load(open(METRICS))
    assert '\n'.join(q['scoring']) == scorer.SCORING
    assert set(q['versions']) == {a['key'] for a in offered()}
    for v in q['versions'].values():
        assert 0 <= v['precision'] <= 1 and 0 <= v['recall'] <= 1
