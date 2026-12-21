"""Writes long_test_durations.json, what each test took, from the output of a pytest run with --durations=0 (a file, or stdin):
the seconds of each test's call, setup and teardown summed, to a tenth, for the tests taking over a quarter of a second.
A time kept stays until a run finds it moved twice or more: runs differ by about a third, and a file rewritten for
that noise on every refresh is a pull request's diff saying nothing.
shard.py starts each runner's longest tests first by it, and the quick loop picks by it; a test it does not name only
counts as none.
    python3 -m pytest ... --durations=0 > run.txt; python3 dev/tools/test-image/durations.py run.txt"""
import re
import sys

import shard

# a test taking less counts as none in a group's time
LEAST = 0.25
# how far a run's time may stray from the one kept before it is written
BAND = 2.0


def measured(lines):
    out = {}
    for line in lines:
        m = re.match(r'^\s*([\d.]+)s (?:call|setup|teardown)\s+(.+?)\s*$', line)
        if m:
            out[m.group(2)] = out.get(m.group(2), 0) + float(m.group(1))
    return {i: round(s, 1) for i, s in sorted(out.items())}


def took(lines):
    return {i: s for i, s in measured(lines).items() if s > LEAST}


def settled(before, now):
    """now's times, but where a time kept in before is within BAND of now's, the one kept."""
    out = {}
    for i, s in now.items():
        if i in before and before[i] / BAND < s < before[i] * BAND:
            out[i] = before[i]
        elif s > LEAST:
            out[i] = s
    return dict(sorted(out.items()))


if __name__ == '__main__':
    with (open(sys.argv[1], encoding='utf-8') if len(sys.argv) > 1 else sys.stdin) as f:
        run = measured(f)
    kept = shard.took()
    each = settled(kept, run)
    shard.write_took(each)
    moved = sum(1 for i, s in each.items() if kept.get(i) != s) + sum(1 for i in kept if i not in each)
    print(f'{len(each)} tests timed, {sum(each.values()):.0f} s in all; {moved} times written anew')
