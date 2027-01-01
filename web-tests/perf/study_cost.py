"""What a study's page costs a person (README.md says how to read, record and prove it): perf_driver.mjs plays the page,
and guard.py judges what it gave.

  python3 web-tests/perf/study_cost.py record LOG [LOG ...]    before.json from CI logs of one commit
  python3 web-tests/perf/study_cost.py prove [STUDY ...]       the guard tried here: as it is passes, 30% slower fails
"""
import json
import os
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
sys.path[:0] = [os.path.join(REPO, 'dev', 'tools', 'build'), os.path.dirname(HERE), HERE]
import guard  # noqa: E402  (found once its folder is on the path)
from drivers import run_driver  # noqa: E402  (as above)

# how long the driver may take: every measure of the slowest study, thrice over on a busy machine
PLAY = 900


def measure(study, folder, slowed=0):
    """The study's page played once: its measures; slowed: the share its page is made slower by."""
    from render_cost import studies_list
    env = {**os.environ, 'PERF_SLOWED': str(slowed)}
    r = run_driver(os.path.join(HERE, 'perf_driver.mjs'), study, guard.INPUTS[study], studies_list(folder), timeout=PLAY,
                   env=env)
    line = next(l for l in r.stdout.splitlines() if l.startswith('perf-samples: '))
    said = json.loads(line[len('perf-samples: '):])
    if os.environ.get('PERF_KEEP'):
        with open(os.path.join(os.environ['PERF_KEEP'], 'samples.jsonl'), 'a', encoding='utf-8') as f:
            f.write(line + '\n')
    of = {k: said[k] for k in ('load', 'reader', 'restless')}
    return {name: {**m, **of} for name, m in guard.measures(said['samples']).items()}


def prove(studies):
    """Each study measured twice for its before-numbers, then as it is and 30% slower, on this machine: the page as it is
    must pass, the slowed one fail. A gated measure the slowing did not take over the line in each run is named."""
    wrong = []
    for study in studies:
        with tempfile.TemporaryDirectory() as folder:
            kept = guard.recorded({study: [measure(study, folder), measure(study, folder)]}, 'here')
            print(json.dumps({k: v for k, v in kept.items() if k != 'recorded'}), flush=True)
            _, fails = guard.held(study, lambda: measure(study, folder), kept)
            slowed, slow_fails = guard.held(study, lambda: measure(study, folder, slowed=0.3), kept)
        gated = [n for n, m in slowed[0].items() if 'cost' in m and f'{study} {n} only told' not in kept]
        missed = [n for n in gated if not any(f.startswith(f'{study} {n}:') for f in slow_fails)]
        print(f'{study}: gated {gated}; as it is fails {fails}', flush=True)
        print(f'{study} 30% slower fails {slow_fails}, missing {missed}', flush=True)
        wrong += fails + ([] if slow_fails else [f'{study}: 30% slower and it passes'])
    print('\n'.join(wrong) or 'the guard holds: as it is each page passes, 30% slower each fails')
    return bool(wrong)


if __name__ == '__main__':
    if sys.argv[1:2] == ['record'] and len(sys.argv) > 2:
        guard.record(sys.argv[2:])
    elif sys.argv[1:2] == ['prove']:
        sys.exit(prove(sys.argv[2:] or guard.STUDIES))
    else:
        print(__doc__)
        sys.exit(2)
