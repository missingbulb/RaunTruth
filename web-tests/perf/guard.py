"""The guard on what a study's page costs: samples made into measures, a run's measures into printed lines, runs' lines into
the before-numbers, and a run judged against those. It measures nothing itself (study_cost.py does).

A sample's cost is the processor time of the act over that of a fixed job run just before it, so it has no unit and a
slower or a busier machine changes it little; a measure's is the middle one of its samples'."""
import glob
import json
import os
import re
import statistics

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
BEFORE = os.path.join(HERE, 'before.json')
# what each study measured is measured on, by its id: a file in its own folder, the tests' own study's here
INPUTS = {'teststudy': os.path.join(HERE, 'teststudy_input.mjs'),
          **{p.split(os.sep)[-3]: p for p in glob.glob(os.path.join(REPO, 'studies', '*', 'web-tests', 'perf_input.mjs'))}}
STUDIES = sorted(INPUTS)
# how much more than before a measure may cost
ALLOWED = 1.2
# the widest band, in percent, runs of one commit may leave a measure that is gated: past it the measure is only told
STEADY = 10
# the measures never gated, and why
TOLD = {
    'pan': 'a step costs so little that the frames drawn meanwhile show: up to a third more on a machine with nothing '
           'else to do than on a busy one',
}
# how often a measure is taken before it counts as over
TAKEN = 3
LINE = 'study-cost: '


def rounded(x):
    return float(f'{x:.3g}')


def measures(samples):
    """{measure: its cost, how far its samples lie apart, what a person waits or sees} of a run's samples."""
    out = {}
    for name, taken in samples.items():
        if 'rate' in taken[0]:
            out[name] = {'fps': round(statistics.median(s['rate'] for s in taken))}
            continue
        ms = [sum(s['cost'].values()) / s['steps'] for s in taken]
        jobs = [sum(s['job'].values()) for s in taken]
        low, cost, high = statistics.quantiles((a / b for a, b in zip(ms, jobs)), n=4)
        out[name] = {'cost': rounded(cost), 'spread': round(100 * (high - low) / cost),
                     'samples': len(taken), 'ms': rounded(statistics.median(ms)), 'job': rounded(statistics.median(jobs))}
        if taken[0]['steps'] == 1:
            out[name]['wait'] = round(statistics.median(s['wait'] for s in taken))
    return out


def lines(study, runs):
    return [LINE + json.dumps({'study': study, 'run': k, 'measure': name, **m})
            for k, got in enumerate(runs, 1) for name, m in got.items()]


def before():
    """The before-numbers, or None while none are recorded."""
    if not os.path.exists(BEFORE):
        return None
    with open(BEFORE, encoding='utf-8') as f:
        return json.load(f)


def over(study, got, kept):
    """[(measure, how many times its before-number it costs)] of the gated measures past the line."""
    out = []
    lost = [k for k in kept if k.startswith(f'{study} ') and k.endswith(' cost') and k.split(' ')[1] not in got]
    if lost:
        raise KeyError(f'{lost}: before-numbers of a measure no longer taken')
    for name, m in got.items():
        if 'cost' not in m:
            continue
        if f'{study} {name} cost' not in kept:
            raise KeyError(f'{study} {name}: a measure the before-numbers do not hold')
        times = m['cost'] / kept[f'{study} {name} cost']
        if f'{study} {name} only told' not in kept and times > ALLOWED:
            out.append((name, times))
    return out


def held(study, take, kept):
    """(each run's measures, what fails): the page measured with take(), and, where a measure is over the line, twice
    more at most, each measure's lowest counting: a slower page is over it every time, a busy moment of the machine is
    not. With no before-numbers nothing fails, and two runs are taken, for the before-numbers to be made from."""
    runs = [take()]
    if kept is None:
        return [*runs, take()], []
    while over(study, lowest(runs), kept) and len(runs) < TAKEN:
        runs.append(take())
    return runs, [f'{study} {name}: {times:.2f} times what it cost before (against {kept[f"{study} {name} cost"]}), '
                  f'over {ALLOWED} in each of {TAKEN} runs' for name, times in over(study, lowest(runs), kept)]


def lowest(runs):
    return {name: {'cost': min(r[name]['cost'] for r in runs)} for name, m in runs[0].items() if 'cost' in m}


def recorded(runs, at):
    """The before-numbers of {study: [a run's measures, ...]}: each measure's middle cost, and its band, the percent of
    it by which the runs disagree, or by which one run's middle may be off, whichever is more."""
    out = {'recorded': at}
    for study, taken in runs.items():
        for name, m in taken[0].items():
            of = [t[name] for t in taken]
            if 'fps' in m:
                out[f'{study} {name} fps'] = round(statistics.median(x['fps'] for x in of))
                continue
            costs = [x['cost'] for x in of]
            mid = statistics.median(costs)
            # the middle one of n samples lies within 0.93 of their middle half's width over the root of n of the true
            # one, two times in three
            off = statistics.median(0.93 * x['spread'] / x['samples'] ** 0.5 for x in of)
            out[f'{study} {name} cost'] = rounded(mid)
            out[f'{study} {name} band'] = round(max(100 * (max(costs) - min(costs)) / mid, off))
            if name in TOLD:
                out[f'{study} {name} only told'] = TOLD[name]
            elif out[f'{study} {name} band'] > STEADY:
                out[f'{study} {name} only told'] = f'its runs disagree by more than {STEADY}%'
            if 'wait' in m:
                out[f'{study} {name} wait ms'] = round(statistics.median(x['wait'] for x in of))
    return out


def record(logs, path=BEFORE):
    """before.json written from the logs of one commit's CI, which hold two runs of each page or more."""
    runs = {s: {} for s in STUDIES}
    for log in logs:
        with open(log, encoding='utf-8') as f:
            for line in f:
                m = re.search(LINE + r'(\{.*\})', line)
                if m:
                    said = json.loads(m.group(1))
                    runs[said.pop('study')].setdefault((log, said.pop('run')), {})[said.pop('measure')] = said
    for study, taken in runs.items():
        if len(taken) < 2:
            raise SystemExit(f'the logs hold {len(taken)} runs of {study}: two or more are needed, '
                             'for a measure is gated only where they agree')
    if len(logs) == 1:
        print('one log: its runs shared a machine and its load, so the bands are too narrow; add the logs of more attempts')
    with open(path, 'w', encoding='utf-8') as f:
        at = ', '.join(os.path.basename(p) for p in logs)
        json.dump(recorded({s: list(t.values()) for s, t in runs.items()}, at), f, indent=1)
        f.write('\n')
