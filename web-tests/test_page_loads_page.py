"""req/checks/page-loads: each load of the study app and of Study Setup held to page_load_counts.json: the reads of Drive
and of the user's app folder in their rounds, after how many rounds the page is usable, and how often each of its parts is
drawn before then and after (page_load_driver.mjs). Any difference fails, a round or a redraw fewer as one more, so the
baseline is recorded again whenever a load changes. Recording it is asked for, never done by a run on its own:

  PAGE_LOADS=update python3 -m pytest -q web-tests/test_page_loads_page.py

plays each case three times, refuses a case that came out differently between them, rewrites the file keeping each case's
why, and fails, so the diff is read before it passes."""
import json
import os

import pytest

from drivers import run_driver

HERE = os.path.dirname(os.path.abspath(__file__))
DRIVER = os.path.join(HERE, 'page_load_driver.mjs')
BASELINE = os.path.join(HERE, 'page_load_counts.json')
CASES = ('app, no study', 'app, a study', 'app, a study and an image', 'app, a study, an image and its model',
         'app, a study, the settings answered last', 'setup, no study', 'setup, a study')
# how many plays a recorded baseline is taken over, so that a load that differs between plays is found
RECORD_PLAYS = 3

pytestmark = [pytest.mark.full, pytest.mark.chromium_only, pytest.mark.reached]


def played(case):
    r = run_driver(DRIVER, case)
    line = next((l for l in r.stdout.splitlines() if l.startswith('page-loads: ')), None)
    assert line, f'the driver printed no load:\n{r.stdout}{r.stderr}'
    got = json.loads(line[len('page-loads: '):])
    del got['case']
    return got


def judged(got, had):
    """What differs between a case's load now and its baseline, each said by what moved."""
    if had is None:
        return ['not in the baseline']
    fails = []
    rounds, was = got['rounds'], had['rounds']
    for k in range(max(len(rounds), len(was))):
        now, then = (rounds[k] if k < len(rounds) else None), (was[k] if k < len(was) else None)
        if now != then:
            fails.append(f'round {k + 1}: {json.dumps(now)}, the baseline {json.dumps(then)}')
    if got['usable'] != had['usable']:
        fails.append(f'usable after {got["usable"]} rounds, the baseline {had["usable"]}')
    for what in ('draws', 'changes', 'later'):
        for part in sorted(set(got[what]) | set(had[what])):
            if got[what].get(part) != had[what].get(part):
                fails.append(f'{what} of {part}: {got[what].get(part)}, the baseline {had[what].get(part)}')
    return fails


def baseline():
    if not os.path.exists(BASELINE):
        return None
    with open(BASELINE, encoding='utf-8') as f:
        return json.load(f)


# over 3 s: a whole load of the page in a browser of its own, with every answer from Drive held and let go a round at
# a time, each round waiting for the page to come to rest; a shorter load would be another load
@pytest.mark.parametrize('case', CASES)
def test_a_page_load_asks_and_draws_as_the_baseline_says(case):
    base = baseline()
    if os.environ.get('PAGE_LOADS') == 'update':
        if os.environ.get('CI'):
            pytest.fail('PAGE_LOADS=update records the loads on a working tree, never on CI')
        plays = [played(case) for _ in range(RECORD_PLAYS)]
        unsteady = [f'play {k + 1}: {f}' for k, p in enumerate(plays[1:], 1) for f in judged(p, plays[0])]
        assert not unsteady, 'the load came out differently between plays, so no baseline is recorded:\n' + '\n'.join(unsteady)
        rows = dict(base or {})
        rows[case] = {**({'why': rows[case]['why']} if 'why' in rows.get(case, {}) else {}), **plays[0]}
        with open(BASELINE, 'w', encoding='utf-8') as f:
            json.dump({k: rows[k] for k in sorted(rows)}, f, indent=1)
            f.write('\n')
        pytest.fail(f'{case}: recorded in {os.path.basename(BASELINE)}; review the diff and run again')
    if base is None:
        pytest.fail(f'{os.path.basename(BASELINE)} holds no baseline: record one with PAGE_LOADS=update')
    fails = judged(played(case), base.get(case))
    assert not fails, f'{case}:\n' + '\n'.join(fails)


def test_the_baseline_holds_no_case_that_is_not_played():
    assert sorted(set(baseline() or {}) - set(CASES)) == []
