"""req/checks/render-cost: a study's page held to the counts of what its actions redraw. The driver
(render_cost_driver.mjs) plays the study's scenarios (its render_cost.mjs) on a model of the usual size and on one ten
times larger; holds(study, tmp) compares what each counted with the study's baseline file and fails on any count above
it (but for a kind of count the baseline names unsteady, which differed between plays of the same page and is only
recorded), on a count it does not hold, on a scenario recorded as scaling whose counts differ between the sizes, on standing
idle that counts anything, and on an edit and its undo that leave nodes or listeners behind, unless the baseline says
why beside it. A study that fails is played once more under Chromium's timeline trace, and a scenario of which a window
counts more layouts, recalcs or nodes than the baseline holds in that play leaves its trace in TRACES, named in the
failure, which CI keeps from a failed run.

Recording a baseline is asked for, never done by a run on its own:

  RENDER_COUNTS=update python3 -m pytest -q <the study's test_<study>_render_cost_page.py>

rewrites the file from the run and fails, so it is read before it passes. The timing trend, which fails nothing:

  python3 web-tests/render_cost.py record [STUDY ...]

appends a row per study to dev/tools/perf/render_timings.json, named by RENDER_WHAT."""
import copy
import datetime
import json
import os
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor

import pytest

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(HERE)
sys.path.insert(0, os.path.join(REPO, 'dev', 'tools', 'build'))
sys.path.insert(0, os.path.join(REPO, 'dev', 'tools', 'test-image'))
import by_study
from drivers import run_driver

DRIVER = os.path.join(HERE, 'render_cost_driver.mjs')
TIMINGS = os.path.join(REPO, 'dev', 'tools', 'perf', 'render_timings.json')
SIZES = (1, 10)
# what must come out the same at both sizes in a scenario recorded as scaling; a canvas repaints whole, so its calls
# and the 3D view's draw calls grow with the model and are held per size alone
COUNTS = ('draws', 'items', 'loops', 'mutations', 'canvas2d', 'webgl', 'layouts', 'recalcs', 'nodes', 'listeners')
SCALING = ('draws', 'items', 'mutations', 'layouts', 'recalcs', 'canvas2d.frames', 'webgl.frames', 'webgl.uploads')
# counts held to each size's own record alone: the Summary's shares of the whole round to other digits on a model ten
# times larger, so the text an edit changes there differs between sizes without the page doing more (owner, 2026-12-20)
PER_SIZE = ('mutations.summary',)
ABOUT = ('Indicative only: each row is one machine\'s medians, a scenario\'s ms its script, layout and style time and its ratio '
         'that over a fixed loop\'s time in the same page; never a gate (req/checks/render-cost).')
# how many plays a recorded baseline is taken over, so that a kind of count that differs between plays is found unsteady
RECORD_PLAYS = 3
# where the trace of a scenario counting above its baseline is kept, which tests.yml uploads from a failed run
TRACES = os.path.join(REPO, '.pytest_cache', 'render-traces')
# how long one size's scenarios may take to play
PLAY = 900
# and to play fifteen times over, timed
TIME = 3600


def module_of(study):
    if study == 'teststudy':
        return os.path.join(HERE, 'teststudy_render_cost.mjs')
    return os.path.join(REPO, 'studies', study, 'web-tests', 'render_cost.mjs')


def baseline_of(study):
    if study == 'teststudy':
        return os.path.join(HERE, 'teststudy_render_counts.json')
    return os.path.join(REPO, 'studies', study, 'web-tests', 'render_counts.json')


def studies_list(folder):
    """The build's list of studies, which the page's switcher reads, made in folder."""
    import build
    path = os.path.join(str(folder), 'studies.json')
    with open(path, 'w', encoding='utf-8') as f:
        json.dump(build.studies(REPO), f)
    return path


def play(study, times, folder, mode='count', traced=False):
    env = {**os.environ, 'RENDER_BASELINE': baseline_of(study), 'RENDER_TRACES': TRACES} if traced else None
    r = run_driver(DRIVER, module_of(study), times, mode, studies_list(folder), timeout=PLAY if mode == 'count' else TIME, env=env)
    line = next((l for l in r.stdout.splitlines() if l.startswith('render-cost: ')), None)
    assert line, f'the driver printed no counts:\n{r.stdout}{r.stderr}'
    return json.loads(line[len('render-cost: '):])


def at_once(fn, items):
    """fn over items side by side, its results in items' order."""
    with ThreadPoolExecutor(len(items)) as pool:
        return list(pool.map(fn, items))


def flat(d, at=''):
    """Every number of a scenario's counts by its dotted path."""
    out = {}
    for k, v in d.items():
        p = f'{at}.{k}' if at else k
        if isinstance(v, dict):
            out.update(flat(v, p))
        else:
            out[p] = v
    return out


def kind(path):
    """A count's kind (layouts, mutations, ...), from its dotted path, a phase's name before it or not."""
    head, _, rest = path.partition('.')
    return (head if head in COUNTS else rest.partition('.')[0])


def scaled(path):
    """Whether a count's dotted path, a phase's name before it or not, is one SCALING holds equal."""
    head, _, rest = path.partition('.')
    if head not in COUNTS:
        path = rest
    return path not in PER_SIZE and any(path == k or path.startswith(k + '.') for k in SCALING)


def judged(now, base):
    """What fails, and what came out lower than recorded, for now's counts against the baseline; a kind of count the
    baseline finds unsteady is recorded and never compared."""
    fails, lower = [], []
    unsteady = set(base.get('unsteady', []))
    for name, s in now['scenarios'].items():
        b = base['scenarios'].get(name)
        if b is None:
            fails.append(f'{name}: a scenario the baseline does not hold')
            continue
        for size in ('1x', '10x'):
            got, had = flat(s[size]), flat(b.get(size, {}))
            for p, v in got.items():
                if kind(p) in unsteady:
                    continue
                if p not in had:
                    fails.append(f'{name} {size} {p}: {v}, a count the baseline does not hold')
                elif v is None or had[p] is None:
                    if v != had[p]:
                        fails.append(f'{name} {size} {p}: {v}, recorded {had[p]}')
                elif v > had[p]:
                    fails.append(f'{name} {size} {p}: {v}, above the {had[p]} recorded')
                elif v < had[p]:
                    lower.append(f'{name} {size} {p} {had[p]} -> {v}')
            fails += [f'{name} {size} {p}: recorded {had[p]}, no longer counted' for p in had if p not in got and kind(p) not in unsteady]
        why = b.get('why')
        if b.get('scales'):
            for p in flat(s['1x']):
                if not scaled(p):
                    continue
                one, ten = flat(s['1x']).get(p), flat(s['10x']).get(p)
                if one != ten:
                    fails.append(f'{name} {p}: {one} at 1x but {ten} at 10x, in a scenario recorded as scaling')
            for size in ('1x', '10x'):
                moving = s[size].get('moving')
                if moving:
                    loud = {k: v for k, v in moving['mutations'].items() if k in ('summary', 'tasks') and v}
                    if loud:
                        fails.append(f'{name} {size}: the {", ".join(loud)} changed during the drag: {loud}')
        for size in ('1x', '10x'):
            counted = flat(s[size])
            if any(p.endswith('loops') and v for p, v in counted.items()):
                fails.append(f'{name} {size}: a watch drew again in its own flush')
            if why:
                continue
            if name == 'idle':
                busy = {p: v for p, v in counted.items() if v}
                if busy:
                    fails.append(f'idle {size}: standing idle counted {busy}')
            if name == 'leak':
                left = {p: v for p, v in counted.items() if p in ('nodes', 'listeners') and v}
                if left:
                    fails.append(f'leak {size}: edits undone left {left}')
    return fails, lower


def git(*args):
    return subprocess.run(['git', *args], cwd=REPO, capture_output=True, text=True).stdout.strip()


def recorded_at():
    return f'{git("rev-parse", "--abbrev-ref", "HEAD")} {git("rev-parse", "--short", "HEAD")}'


def with_counts(shape, counts):
    """shape, its numbers replaced by counts' by their dotted paths."""
    out = copy.deepcopy(shape)
    for p, v in counts.items():
        *heads, last = p.split('.')
        at = out
        for h in heads:
            at = at[h]
        at[last] = v
    return out


def merged(plays):
    """Several plays of one study's scenarios as one, each count its highest; and the kinds of count that differ between
    the plays."""
    out, unsteady = {}, set()
    for name in plays[0]:
        sizes = {}
        for size in plays[0][name]:
            seen = [flat(p[name][size]) for p in plays]
            top = {}
            for path in seen[0]:
                vals = [s[path] for s in seen]
                if None in vals:
                    top[path] = vals[0]
                    continue
                top[path] = max(vals)
                if max(vals) != min(vals):
                    unsteady.add(kind(path))
            sizes[size] = with_counts(plays[0][name][size], top)
        out[name] = sizes
    return out, unsteady


def counted(study, folder, n=1, traced=False):
    """The study's scenarios played n times at each size, the sizes side by side, as one; and, traced, the traces kept of
    those above the baseline."""
    plays = [dict(zip((f'{t}x' for t in SIZES), at_once(lambda t: play(study, t, folder, traced=traced), SIZES))) for _ in range(n)]
    scenarios, unsteady = merged([{name: {size: r['scenarios'][name] for size, r in p.items()} for name in p['1x']['scenarios']} for p in plays])
    traces = [t for p in plays for r in p.values() for t in r.get('traces', [])]
    return {k: r['items'] for k, r in plays[0].items()}, scenarios, unsteady, traces


def baseline(study, items, scenarios, unsteady, old):
    """A baseline from counts, each scenario keeping what a person set on it before, its scales and its why, and every
    kind of count found unsteady before staying so until a person takes it out."""
    out = {'study': study, 'items': items, 'scenarios': {}}
    kinds = sorted(set(unsteady) | set((old or {}).get('unsteady', [])))
    if kinds:
        out['unsteady'] = kinds
    for name, s in scenarios.items():
        o = (old or {}).get('scenarios', {}).get(name, {})
        out['scenarios'][name] = {'scales': o.get('scales', False), **({'why': o['why']} if 'why' in o else {}), **s}
    return out


def holds(study, folder):
    """The study's page held to its baseline; with RENDER_COUNTS=update, the baseline written from RECORD_PLAYS plays, and
    a failure."""
    path = baseline_of(study)
    base = None
    if os.path.exists(path):
        with open(path, encoding='utf-8') as f:
            base = json.load(f)
    update = os.environ.get('RENDER_COUNTS') == 'update'
    items, scenarios, unsteady, _ = counted(study, folder, RECORD_PLAYS if update else 1)
    now = baseline(study, items, scenarios, unsteady, base)
    if update:
        now['recorded'] = recorded_at()
        with open(path, 'w', encoding='utf-8') as f:
            json.dump(now, f, indent=1, sort_keys=True)
            f.write('\n')
        pytest.fail(f'render counts recorded in {os.path.relpath(path, REPO)}; review the diff and run again')
    if base is None:
        pytest.fail(f'{os.path.relpath(path, REPO)} holds no baseline: record one with RENDER_COUNTS=update')
    fails, lower = judged(now, base)
    for line in lower:
        print(f'render cost improved: {study} {line}; record it')
    if fails:
        traces = counted(study, folder, traced=True)[3]
        traced = [f'{t["scenario"]} {t["times"]}x ({", ".join(t["over"])}): trace in {os.path.relpath(t["file"], REPO)}' for t in traces]
        fails += traced or ['played again under a trace, no window counted more layouts, recalcs or nodes than the baseline: no trace kept']
    assert not fails, '\n'.join(fails)


def record(studies):
    """One timing row per study, at ten times the usual size, appended to its trend file: a study's own in its folder
    (req/checks/study-records), the test study's here."""
    import tempfile
    bench = bench_times()
    for study in studies:
        with tempfile.TemporaryDirectory() as d:
            got = play(study, 10, d, mode='record')
        path = by_study.home(TIMINGS, study)
        rows = []
        if os.path.exists(path):
            with open(path, encoding='utf-8') as f:
                rows = json.load(f)['rows']
        rows.append({'when': datetime.date.today().isoformat(), 'at': git('rev-parse', '--short', 'HEAD'), 'what': os.environ.get('RENDER_WHAT', ''),
                     'study': study, 'size': '10x', 'loopMs': got['loopMs'], 'scenarios': got['scenarios'], 'bench': bench.get(study, {})})
        dump_rows(rows, path)


def dump_rows(rows, path):
    """The rows kept, a measure to a line, so the file only grows by the row a run adds."""
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'w', encoding='utf-8') as f:
        f.write('{"about": ' + json.dumps(ABOUT) + ',\n "rows": [\n' + ',\n'.join(json.dumps(r, sort_keys=True, indent=1) for r in rows) + '\n]}\n')


def played():
    """The test study and every study with scenarios of its own."""
    import glob
    return ['teststudy'] + sorted(p.split(os.sep)[-3] for p in glob.glob(os.path.join(REPO, 'studies', '*', 'web-tests', 'render_cost.mjs')))


def bench_times():
    """The model bench's median time per action and size, by study, or nothing where the bench is not there."""
    bench = os.path.join(HERE, 'model_edit_bench.mjs')
    if not os.path.exists(bench):
        return {}
    r = run_driver(bench, 'time', timeout=PLAY, cwd=REPO)
    line = next((l for l in r.stdout.splitlines() if l.startswith('model-edit: ')), None)
    if not line:
        return {}
    return {study: {a: v['ms'] for a, v in acts.items()} for study, acts in json.loads(line[len('model-edit: '):]).items()}


if __name__ == '__main__':
    if len(sys.argv) < 2 or sys.argv[1] != 'record':
        print(__doc__)
        sys.exit(2)
    record(sys.argv[2:] or played())
