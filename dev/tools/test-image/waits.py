"""Where the tests' time goes, from the output of a pytest run with --durations=0 (a file, or stdin): every test's time from
pytest's durations, and each page test's split by reason from its WAITS line (dev/tools/build/wait_ledger.py,
req/checks/test-waits).
    python3 dev/tools/test-image/waits.py report run.txt            the tests waiting most, and the time by test length
    python3 dev/tools/test-image/waits.py check run.txt             exits 1 naming each test waiting more than it may
    python3 dev/tools/test-image/waits.py compare before.txt after.txt
    python3 dev/tools/test-image/waits.py groups run.txt [--ids ids.txt] [--figure out.png]
    python3 dev/tools/test-image/waits.py blocks run.txt [--figure out.png]       (a run with WAIT_LEDGER_WHERE=1)
    python3 dev/tools/test-image/waits.py record run.txt --ids ids.txt --wall S --what TEXT
The groups are the tests' kinds by their paths, each with its tests' durations; ids.txt (pytest --collect-only -q) adds
the tests pytest gives no duration, under 5 ms. The blocks are each kind of time by the call site that spent it, and
the page's work by its name. record appends the groups and kinds to TREND, the run's row beside those before it.
A test waits more than it may where its waiting (WAITING below, never a sleep its site declares unavoidable) is over
SHARE of its time and at least FLOOR seconds."""
import datetime
import json
import os
import re
import statistics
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
TREND = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'perf', 'test_timings.json')
# the tests' kinds, by their paths: the walks are the shell's page tests that cross every study
WALKS = ('test_shell_states_page', 'test_study_conformance_page', 'test_style_sweep_page')
GROUPS = ['shell page', 'cross-study walks', 'study page', 'render-cost', 'study non-page', 'web-tests non-page', 'explorer', 'tooling']
BANDS = [(0, 1), (1, 3), (3, 5), (5, 10), (10, 20), (20, 30), (30, 60), (60, None)]


def parse(lines):
    """{test: seconds} and {test: {took, ms, n}}"""
    lines = list(lines)
    ledger = {}
    for line in lines:
        # a test's id may hold spaces, its parameters' own words; its record is the JSON that ends the line
        m = re.match(r'^WAITS (.+?) (\{".*\})$', line.rstrip('\n'))
        if m:
            ledger[m.group(1)] = json.loads(m.group(2))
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


def group_of(test):
    f = test.split('::')[0]
    if f.endswith('_render_cost_page.py'):
        return 'render-cost'
    if f.startswith('studies/'):
        return 'study page' if f.endswith('_page.py') else 'study non-page'
    if any(w in f for w in WALKS):
        return 'cross-study walks'
    if f.startswith('web-tests/explore/'):
        return 'explorer'
    if f.startswith('web-tests/'):
        return 'shell page' if f.endswith('_page.py') else 'web-tests non-page'
    return 'tooling'


def groups(seconds, ledger, ids=()):
    """{group: {tests, quick, seconds, median, slowest, durations, kinds}}: quick, the tests in ids pytest gave no duration"""
    out = {g: {'tests': 0, 'quick': 0, 'seconds': 0.0, 'durations': [], 'kinds': {k: 0.0 for k in [*KINDS, 'python']}} for g in GROUPS}
    for test, s in seconds.items():
        g = out[group_of(test)]
        g['tests'] += 1
        g['seconds'] += s
        g['durations'].append(s)
        for k, v in split(s, ledger.get(test)).items():
            g['kinds'][k] += v
    for test in ids:
        if test not in seconds:
            g = out[group_of(test)]
            g['tests'] += 1
            g['quick'] += 1
    for g in out.values():
        every = g['durations'] + [0.0] * g['quick']
        g['median'] = statistics.median(every) if every else 0.0
        g['slowest'] = max(g['durations'], default=0.0)
    return {k: v for k, v in out.items() if v['tests']}


def site(at):
    """a call site without its line: its file and function"""
    return re.sub(r':\d+', '', at)


def blocks(ledger):
    """{kind: [(block, seconds, tests)]}, most first: each kind's time by method and call site, and the page's work by name"""
    agg, tests = {}, {}
    for test, record in ledger.items():
        for key, ms in record.get('where', {}).items():
            reason, method, at, _driver = key.split('|')
            if '>work:' in reason:
                what = reason.split('>', 1)[1]
                where_, name = what.split('#', 1) if '#' in what else (what, '')
                k = ('page work by name', f'{where_[5:]} · {name}')
            else:
                k = (kind_of(reason.split('>', 1)[0]) if '>' not in reason else
                     ('frames' if reason.endswith('>frames') else kind_of(reason.split('>', 1)[1])), f'{method} · {site(at)}')
            agg[k] = agg.get(k, 0) + ms / 1000
            tests.setdefault(k, set()).add(test)
    out = {}
    for (kind, block), s in agg.items():
        out.setdefault(kind, []).append((block, round(s, 3), len(tests[(kind, block)])))
    return {k: sorted(v, key=lambda b: -b[1]) for k, v in out.items()}


def record(trend, seconds, ledger, ids, wall, what, commit):
    """the run's row appended to the trend file, the rows before it kept"""
    try:
        with open(trend, encoding='utf-8') as f:
            data = json.load(f)
    except FileNotFoundError:
        data = {'about': 'Indicative only: one machine\'s run of the whole suite per row (dev/tools/test-image/waits.py record); '
                         'summed seconds move with the machine\'s load, so compare rows of one machine.', 'rows': []}
    g = groups(seconds, ledger, ids)
    kinds = {k: round(sum(v['kinds'][k] for v in g.values()), 1) for k in [*KINDS, 'python']}
    data['rows'].append({'date': datetime.date.today().isoformat(), 'commit': commit, 'what': what, 'wall': wall,
                         'tests': sum(v['tests'] for v in g.values()), 'seconds': round(sum(v['seconds'] for v in g.values()), 1),
                         'groups': {k: {'tests': v['tests'], 'quick': v['quick'], 'seconds': round(v['seconds'], 1),
                                        'median': round(v['median'], 2), 'slowest': round(v['slowest'], 1)} for k, v in g.items()},
                         'kinds': kinds})
    with open(trend, 'w', encoding='utf-8') as f:
        json.dump(data, f, indent=1)
        f.write('\n')


def option(argv, name, default=None):
    return argv[argv.index(name) + 1] if name in argv else default


def main(argv):
    if not argv or argv[0] not in ('report', 'check', 'compare', 'groups', 'blocks', 'record'):
        sys.exit(__doc__)
    read = lambda p: parse(open(p, encoding='utf-8')) if p != '-' else parse(sys.stdin)
    if argv[0] in ('groups', 'blocks', 'record'):
        seconds, ledger = read(argv[1])
        ids_file = option(argv, '--ids')
        ids = [line.strip() for line in open(ids_file, encoding='utf-8') if '::' in line] if ids_file else []
        figure = option(argv, '--figure')
        if argv[0] == 'record':
            record(TREND, seconds, ledger, ids, float(option(argv, '--wall')), option(argv, '--what', ''), option(argv, '--commit', ''))
            return 0
        if argv[0] == 'groups':
            g = groups(seconds, ledger, ids)
            for name, v in sorted(g.items(), key=lambda kv: -kv[1]['seconds']):
                print(f"{name:20} {v['tests']:5} tests ({v['quick']} under 5 ms) {v['seconds']:8.0f} s  median {v['median']:6.2f} s  slowest {v['slowest']:6.0f} s")
            if figure:
                import waits_figures
                waits_figures.groups_figure(g, option(argv, '--title', 'Test durations by group'), figure)
            return 0
        b = blocks(ledger)
        if not b:
            sys.exit('no call sites in this run: run it with WAIT_LEDGER_WHERE=1')
        for kind, rows in sorted(b.items(), key=lambda kv: -sum(s for _, s, _ in kv[1])):
            print(f'== {kind}: {sum(s for _, s, _ in rows):.0f} s')
            for block, s, n in rows[:12]:
                print(f'  {s:8.1f} s {n:4} tests  {block}')
        if figure:
            import waits_figures
            waits_figures.blocks_figure(b, option(argv, '--title', 'Where each kind of time goes'), figure)
        return 0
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
