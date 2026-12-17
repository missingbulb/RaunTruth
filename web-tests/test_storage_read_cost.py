"""req/checks/storage-reads: what the storage layer asks of Drive for each of its reads and saves, at 1, 10 and 100 of what
it reads (storage_read_bench.mjs), held to storage_read_counts.json. Recording it is asked for, never done by a run on its own:

  STORAGE_READ_COUNTS=update python3 -m pytest -q web-tests/test_storage_read_cost.py

rewrites the counts from the run, keeping each scenario's grows and why, and fails, so the diff is read before it passes.
grows is a person's: which counts may grow with the size, each "linear", or "capped" for one that grows up to a ceiling
and is the same at the two largest sizes; every other count the same at every size."""
import json
import os

from drivers import run_driver
import pytest

HERE = os.path.dirname(os.path.abspath(__file__))
BASELINE = os.path.join(HERE, 'storage_read_counts.json')
GROWTHS = ('linear', 'capped')


def bench():
    r = run_driver(os.path.join(HERE, 'storage_read_bench.mjs'), cwd=os.path.dirname(HERE))
    line = next(l for l in r.stdout.splitlines() if l.startswith('storage-reads: '))
    return json.loads(line[len('storage-reads: '):])


def counts(row):
    """A size's counts, a kind's as kinds.<kind>."""
    return {**{k: v for k, v in row.items() if k != 'kinds'}, **{f'kinds.{k}': v for k, v in row['kinds'].items()}}


def grown(sizes, grows):
    """The counts of a scenario's sizes that grow other than its grows lets them: any count not named in grows that is not
    the same at every size, and a linear one whose growth is not a line through the sizes."""
    ns = sorted(sizes, key=int)
    seen = [counts(sizes[n]) for n in ns]
    out = []
    for q in sorted(set().union(*seen)):
        v = [s.get(q, 0) for s in seen]
        how = grows.get(q)
        if how is None and len(set(v)) > 1:
            out.append(f'{q} grows {dict(zip(ns, v))}, and grows does not let it')
        elif how == 'linear' and any((v[k + 1] - v[k]) * (int(ns[k]) - int(ns[k - 1])) != (v[k] - v[k - 1]) * (int(ns[k + 1]) - int(ns[k])) for k in range(1, len(v) - 1)):
            out.append(f'{q} grows {dict(zip(ns, v))}, not linearly')
        elif how == 'capped' and (v != sorted(v) or v[-1] != v[-2]):
            out.append(f'{q} grows {dict(zip(ns, v))}, not up to a ceiling')
    return out


def judged(now, base):
    """What the run breaks of the baseline: a scenario either lacks, a count other than recorded, a count that grows where
    grows does not let it, a grows the baseline gives no reason for."""
    fails = [f'{s}: not in the baseline' for s in now if s not in base] + [f'{s}: in the baseline, not played' for s in base if s not in now]
    for s, sizes in now.items():
        old = base.get(s)
        if old is None:
            continue
        grows = old.get('grows', {})
        fails += [f'{s}: grows says {q} grows "{h}", which is none of {GROWTHS}' for q, h in grows.items() if h not in GROWTHS]
        if grows and not old.get('why'):
            fails.append(f'{s}: grows lets counts grow and no why says why')
        fails += [f'{s}: {g}' for g in grown(sizes, grows)]
        for n, got in sizes.items():
            if got != old['sizes'].get(n):
                fails.append(f'{s} at {n}: {json.dumps(got, sort_keys=True)}, the baseline {json.dumps(old["sizes"].get(n), sort_keys=True)}')
    return fails


def test_storage_reads_ask_what_the_baseline_says():
    now = bench()
    base = None
    if os.path.exists(BASELINE):
        with open(BASELINE, encoding='utf-8') as f:
            base = json.load(f)
    if os.environ.get('STORAGE_READ_COUNTS') == 'update':
        if os.environ.get('CI'):
            pytest.fail('STORAGE_READ_COUNTS=update records the counts on a working tree, never on CI')
        old = base or {}
        rows = {s: {'grows': old.get(s, {}).get('grows', {}), **({'why': old[s]['why']} if 'why' in old.get(s, {}) else {}), 'sizes': sizes}
                for s, sizes in now.items()}
        with open(BASELINE, 'w', encoding='utf-8') as f:
            json.dump(rows, f, indent=1, sort_keys=True)
            f.write('\n')
        pytest.fail(f'storage read counts recorded in {os.path.basename(BASELINE)}; review the diff and run again')
    if base is None:
        pytest.fail(f'{os.path.basename(BASELINE)} holds no baseline: record one with STORAGE_READ_COUNTS=update')
    fails = judged(now, base)
    assert not fails, '\n'.join(fails)
