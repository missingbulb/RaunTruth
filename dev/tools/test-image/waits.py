"""Where the tests' time goes, from the output of a pytest run with --durations=0 (a file, or stdin): every test's time from
pytest's durations, and each page test's split by reason from its WAITS line (dev/tools/build/wait_ledger.py,
req/checks/test-waits).
    python3 dev/tools/test-image/waits.py report run.txt            the tests waiting most, and the time by test length
    python3 dev/tools/test-image/waits.py check run.txt             exits 1 naming each test waiting more than it may
    python3 dev/tools/test-image/waits.py compare before.txt after.txt
    python3 dev/tools/test-image/waits.py measure OWNER/NAME        check on main's last green full run, with its report
A test waits more than it may where its waiting (WAITING below, never a sleep its site declares unavoidable) is over
SHARE of its time and at least FLOOR seconds."""
import json
import re
import sys

from durations import took

SHARE, FLOOR = 0.20, 0.5
# what a test waits on: a clock, never work
WAITING = ('debounce', 'sleep', 'poll')
# the reasons a test's time is told by, in the order a table shows them, each from the ledger's reasons
KINDS = {
    'start': ('node-start', 'launch', 'open'),
    'load': ('load',),
    'actions': ('act',),
    'page calls': ('evaluate',),
    'page work': ('work:',),
    'debounce': ('debounce',),
    'sleep': ('sleep',),
    'poll': ('poll',),
    'unavoidable': ('justified:',),
    'frames': ('frames',),
    'page waits': ('page-wait', 'idle-other'),
    'driver steps': ('steps',),
}
BANDS = [(0, 1), (1, 3), (3, 5), (5, 10), (10, 20), (20, 30), (30, 60), (60, None)]


def parse(lines):
    """{test: seconds} and {test: {took, ms, n}}"""
    lines = list(lines)
    ledger = {}
    for line in lines:
        if line.startswith('WAITS '):
            _, test, record = line.rstrip('\n').split(' ', 2)
            ledger[test] = json.loads(record)
    return took(lines), ledger


def kind_of(reason):
    for kind, prefixes in KINDS.items():
        if any(reason == p or (p.endswith(':') and reason.startswith(p)) for p in prefixes):
            return kind
    return 'driver steps'


def split(seconds, record):
    """a test's seconds by kind: its ledger's, and what pytest took beyond its drivers as python; a test with no
    ledger is python alone"""
    out = {k: 0.0 for k in [*KINDS, 'python']}
    told = 0.0
    for reason, ms in (record or {}).get('ms', {}).items():
        out[kind_of(reason)] += ms / 1000
        told += ms / 1000
    out['python'] = max(0.0, seconds - told)
    return out


def waiting(record):
    return sum(v for k, v in record['ms'].items() if k in WAITING) / 1000


def over(seconds, ledger):
    """[(test, share, waited, seconds)] waiting more than they may, most first"""
    out = []
    for test, record in ledger.items():
        total = seconds.get(test) or record['took']
        w = waiting(record)
        if total and w / total > SHARE and w >= FLOOR:
            out.append((test, w / total, w, total))
    return sorted(out, key=lambda o: -o[2])


def band(s):
    for lo, hi in BANDS:
        if hi is None or s < hi:
            return f'{lo}-{hi} s' if hi else f'>{lo} s'
    return ''


def by_band(seconds, ledger):
    rows = {}
    for test, s in seconds.items():
        b = rows.setdefault(band(s), {'tests': 0, 'total': 0.0, **{k: 0.0 for k in [*KINDS, 'python']}})
        b['tests'] += 1
        b['total'] += s
        for k, v in split(s, ledger.get(test)).items():
            b[k] += v
    order = [band(lo) for lo, _ in BANDS]
    return [(b, rows[b]) for b in order if b in rows]


def table(seconds, ledger):
    cols = ['tests', 'total', *KINDS, 'python']
    out = ['band      ' + ''.join(f'{c:>13}' for c in cols)]
    all_ = {c: 0.0 for c in cols}
    for b, row in by_band(seconds, ledger):
        out.append(f'{b:<10}' + ''.join(f'{row[c]:>13.0f}' for c in cols))
        for c in cols:
            all_[c] += row[c]
    out.append(f'{"all":<10}' + ''.join(f'{all_[c]:>13.0f}' for c in cols))
    return out


def report(seconds, ledger):
    flagged = over(seconds, ledger)
    print(f'Waiting over {SHARE:.0%} of their time and {FLOOR} s ({len(flagged)} of {len(ledger)} page tests):')
    for test, share, w, total in flagged:
        print(f'  {share:4.0%} {w:6.1f} s of {total:6.1f} s  {test}')
    print('\nSeconds by test length and reason:')
    print('\n'.join(table(seconds, ledger)))


def main(argv):
    if not argv or argv[0] not in ('report', 'check', 'compare', 'measure'):
        sys.exit(__doc__)
    if argv[0] == 'measure':
        from shard import full_run_log
        run, lines = full_run_log(argv[1])
        seconds, ledger = parse(lines)
        print(f'From {run["html_url"]}:')
        report(seconds, ledger)
        return 1 if over(seconds, ledger) else 0
    read = lambda p: parse(open(p, encoding='utf-8')) if p != '-' else parse(sys.stdin)
    if argv[0] == 'compare':
        for name, path in (('before', argv[1]), ('after', argv[2])):
            print(f'== {name}: {path}')
            report(*read(path))
            print()
        return 0
    seconds, ledger = read(argv[1] if len(argv) > 1 else '-')
    if argv[0] == 'report':
        report(seconds, ledger)
        return 0
    flagged = over(seconds, ledger)
    for test, share, w, total in flagged:
        print(f'{test} waits {w:.1f} s of its {total:.1f} s ({share:.0%})')
    return 1 if flagged else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
