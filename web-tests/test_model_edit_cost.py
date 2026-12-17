"""req/checks/render-cost: each study's GT actions held to how much of the model they hand back as new objects, at the
usual size, ten times it and forty times it, with the input frozen (model_edit_bench.mjs), against the study's
model_edit_counts.json, beside its render counts. Recording it is asked for, never done by a run on its own:

  MODEL_EDIT_COUNTS=update python3 -m pytest -q web-tests/test_model_edit_cost.py

rewrites the file from the run and fails, so it is read before it passes."""
import json
import os

from drivers import run_driver
import pytest

HERE = os.path.dirname(os.path.abspath(__file__))


def baseline_of(study):
    if study == 'teststudy':
        return os.path.join(HERE, 'teststudy_model_edit_counts.json')
    return os.path.join(HERE, '..', 'studies', study, 'web-tests', 'model_edit_counts.json')


def baselines(studies):
    """Each study's recorded counts, a study with none left out."""
    out = {}
    for study in studies:
        if os.path.exists(baseline_of(study)):
            with open(baseline_of(study), encoding='utf-8') as f:
                out[study] = json.load(f)
    return out


def bench():
    r = run_driver(os.path.join(HERE, 'model_edit_bench.mjs'), 'count', cwd=os.path.dirname(HERE))
    assert r.returncode == 0, r.stdout + r.stderr
    line = next(l for l in r.stdout.splitlines() if l.startswith('model-edit: '))
    return json.loads(line[len('model-edit: '):])


def judged(now, base):
    """What the run breaks of the baseline: a count above or below it, a scaling action whose count moves with the
    size, an action newly writing its input, an action or study the baseline does not hold."""
    fails = []
    for study, acts in now.items():
        for act, got in acts.items():
            old = base.get(study, {}).get(act)
            if old is None:
                fails.append(f'{study} {act}: not in the baseline')
                continue
            if got.get('writes_input') and not old.get('writes_input'):
                fails.append(f'{study} {act}: writes to the model it is given')
            if got['changed'] != old['changed']:
                fails.append(f'{study} {act}: changed {got["changed"]}, the baseline {old["changed"]}')
            if old.get('scales') and len(set(got['changed'].values())) > 1:
                fails.append(f'{study} {act}: recorded as scaling, changes {got["changed"]}')
    return fails


def test_model_edits_change_what_the_baseline_says():
    now = bench()
    base = baselines(now)
    if os.environ.get('MODEL_EDIT_COUNTS') == 'update':
        for study, acts in now.items():
            rows = {act: {'scales': base.get(study, {}).get(act, {}).get('scales', False), **got} for act, got in acts.items()}
            with open(baseline_of(study), 'w', encoding='utf-8') as f:
                json.dump(rows, f, indent=1, sort_keys=True)
                f.write('\n')
        pytest.fail('model edit counts recorded in each study\'s model_edit_counts.json; review the diff and run again')
    if not base:
        pytest.fail('no study holds a baseline: record them with MODEL_EDIT_COUNTS=update')
    fails = judged(now, base)
    assert not fails, '\n'.join(fails)


def test_a_frozen_input_refuses_a_write():
    """The bench's frozen model refuses a write to an object, an array and a map alike, so an action that writes its
    input is caught whichever it writes."""
    r = run_driver(os.path.join(HERE, 'model_edit_bench.mjs'), 'frozen', cwd=os.path.dirname(HERE))
    assert r.stdout.strip().splitlines()[-1] == 'model-edit-frozen: ["object","array","map","set"]', r.stdout + r.stderr
