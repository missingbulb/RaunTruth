"""Writes cpu_costs.json, each test's CPU seconds, from the lines a run with cpu_cost.py wrote (CPU_COSTS), for the
tests spending over a quarter of a second; shard.py splits the runners by them. A cost kept stays until a run finds
it moved by half or more, so a refresh rewrites only what moved past the noise of one run.
    CPU_COSTS=run.jsonl python3 -m pytest -p cpu_cost ...; python3 dev/tools/test-image/cpu_costs.py run.jsonl"""
import json
import sys

import by_study
import shard

# a test costing less counts as none in a runner's weight
LEAST = 0.25
# how far a run's cost may stray from the one kept before it is written
BAND = 1.5


def measured(lines):
    out = {}
    for line in lines:
        if line.strip():
            r = json.loads(line)
            out[r['id']] = out.get(r['id'], 0.0) + r['cpu']
    return {i: round(s, 1) for i, s in sorted(out.items())}


def settled(before, now):
    """now's costs over LEAST, but where one kept in before is within BAND of now's, the one kept."""
    out = {}
    for i, s in now.items():
        if i in before and before[i] / BAND < s < before[i] * BAND:
            out[i] = before[i]
        elif s > LEAST:
            out[i] = s
    return dict(sorted(out.items()))


def _dump(part, path):
    with open(path, 'w', encoding='utf-8') as f:
        json.dump({i: round(s, 1) for i, s in sorted(part.items())}, f, indent=0, sort_keys=True)
        f.write('\n')


if __name__ == '__main__':
    with open(sys.argv[1], encoding='utf-8') as f:
        run = measured(f)
    kept = shard.costs()
    each = settled(kept, run)
    by_study.write(shard.COSTS, by_study.split(each, lambda i, _: by_study.owner(i)), _dump)
    moved = sum(1 for i, s in each.items() if kept.get(i) != s) + sum(1 for i in kept if i not in each)
    print(f'{len(each)} tests weighed, {sum(each.values()):.0f} CPU s in all; {moved} costs written anew')
