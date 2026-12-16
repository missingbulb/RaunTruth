"""The files of the repo each test reads (req/checks/quick-loop/reads), which quick.py picks the tests a change reaches
by. Recorded while TEST_READS names a folder: by this pytest plugin (-p reads) for what a test's own Python opens and
lists, by sitecustomize (reads_child/, put on PYTHONPATH here) for a Python it starts, and by reads_recorder.mjs for a
Node run_driver starts. fold() turns a recording into the map, test_reads.GENERATED.json. Run from the repo root:

  python3 dev/tools/test-image/reads.py record             the map from a run of every test here, recording
  python3 dev/tools/test-image/reads.py fold DIR [RUN]     the map from the recording a run left in DIR
  python3 dev/tools/test-image/reads.py measure OWNER/REPO the map from main's last recorded nightly Tests run (through gh)
  python3 dev/tools/test-image/reads.py prune              the map without the files and tests the tree no longer holds

What a recording cannot see: a module a test imports that an earlier test of its worker already imported opens nothing,
so each test also takes its file's static imports, by module name, wherever in the repo a file of that name is; and a
Python started with an environment of the test's own making records nothing.
"""
import ast
import io
import json
import os
import re
import subprocess
import sys
import tempfile
import zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, '..', '..', '..'))
MAP = os.path.join(HERE, 'test_reads.GENERATED.json')
CHILD = os.path.join(HERE, 'reads_child')
# the artifact the nightly Tests run uploads the map as
ARTIFACT = 'test-reads'
# a listing of every file there is, by git: a test that asks for one reads the whole repo
EVERYWHERE = '**'
NOT_THE_REPOS = ('.git', 'node_modules', '.pytest_cache')
PYC = re.compile(r'^(.*?)__pycache__/([^/.]+)\.[^/]+\.pyc$')
JS_IMPORT = re.compile(r'''(?:import\s+(?:[^'"()]*?\sfrom\s+)?|export\s+[^'"]*?\sfrom\s+|import\s*\(\s*)["'](\.{1,2}/[^"']+)["']''')
LISTS = ('ls-files', 'ls-tree', 'grep')


def within(path, root=ROOT):
    """path as the repo names it, a compiled module as its source; None for what is not the repo's."""
    try:
        full = os.path.abspath(os.fsdecode(path))
    except TypeError:
        return None
    if full == root:
        return '.'
    if not full.startswith(root + os.sep):
        return None
    rel = full[len(root) + 1:].replace(os.sep, '/')
    if any(part in NOT_THE_REPOS for part in rel.split('/')):
        return None
    compiled = PYC.match(rel)
    return f'{compiled.group(1)}{compiled.group(2)}.py' if compiled else rel


def _by_import(depth):
    """Whether the frame that many calls up is the import system's; the interpreter's own opens have none."""
    try:
        return sys._getframe(depth).f_code.co_filename.startswith('<frozen importlib')
    except ValueError:
        return False


class Recorder:
    """What this Python opens, writes and lists of the repo, in order, under the test running then."""

    def __init__(self, out, test=None, own=False):
        self.out, self.test, self.own = out, test, own
        # a child's test is the one that started it, whatever it runs itself
        self.collecting = False
        self.events = {}
        self.skip = os.path.abspath(out) + os.sep

    def label(self):
        if not self.own:
            return self.test
        return 'collect' if self.collecting else os.environ.get('PYTEST_CURRENT_TEST')

    def note(self, kind, path):
        label = self.label()
        # pytest lists folders to find its tests and their conftests: no test's reads
        if kind == 'l' and self.own and label is None:
            return
        if path != EVERYWHERE:
            try:
                if (os.path.abspath(os.fsdecode(path)) + os.sep).startswith(self.skip):
                    return
            except TypeError:
                return
            path = within(path)
        if path:
            events = self.events.setdefault(label, [])
            if not events or events[-1] != [kind, path]:
                events.append([kind, path])

    def moved(self, src, dst):
        """A file written under one name and moved to another was written as the other."""
        src, dst = within(src), within(dst)
        for event in self.events.get(self.label(), ()):
            if event == ['w', src] and dst:
                event[1] = dst

    def audit(self, event, args):
        if event == 'open':
            if isinstance(args[0], (str, bytes, os.PathLike)):
                # 'i': a module this Python imports, its own code rather than what it works on
                imported = _by_import(2)
                self.note('w' if (args[2] or 0) & (os.O_WRONLY | os.O_RDWR) else 'i' if imported else 'r', args[0])
        elif event in ('os.listdir', 'os.scandir'):
            # the import system lists every folder it looks for a module in
            if not _by_import(2):
                self.note('l', args[0] if args[0] is not None else '.')
        elif event == 'os.rename':
            if all(isinstance(a, (str, bytes, os.PathLike)) for a in args[:2]):
                self.moved(args[0], args[1])
        elif event == 'subprocess.Popen':
            command = args[1]
            if isinstance(command, (list, tuple)) and command and os.path.basename(str(command[0])) == 'git' and any(a in LISTS for a in command[1:]):
                self.note('l', EVERYWHERE)

    def flush(self):
        events, self.events = self.events, {}
        events.pop('collect', None)
        if not events:
            return
        with open(os.path.join(self.out, f'python-{os.getpid()}.jsonl'), 'a', encoding='utf-8') as f:
            for test, es in events.items():
                f.write(json.dumps({'test': test, 'by': 'pytest' if self.own else 'python', 'events': es}) + '\n')


def child():
    """Records this Python, one a test started, until it ends."""
    import atexit
    out = os.environ.get('TEST_READS')
    if not out or not os.path.isdir(out) or hasattr(sys, '_test_reads'):
        return
    sys._test_reads = recorder = Recorder(out, test=os.environ.get('PYTEST_CURRENT_TEST'))
    sys.addaudithook(recorder.audit)
    atexit.register(recorder.flush)


def _recorder():
    """This Python recorded as pytest's own, or one of its workers': its reads are those of the tests it runs, and
    until its tests are collected, of none: a test file's imports are found in its text instead."""
    out = os.environ.get('TEST_READS')
    if not out:
        return None
    os.environ['TEST_READS'] = out = os.path.abspath(out)
    os.makedirs(out, exist_ok=True)
    recorder = getattr(sys, '_test_reads', None)
    if recorder is None:
        sys._test_reads = recorder = Recorder(out)
        sys.addaudithook(recorder.audit)
    if not recorder.own:
        recorder.own = recorder.collecting = True
        recorder.events = {}
    if CHILD not in os.environ.get('PYTHONPATH', '').split(os.pathsep):
        os.environ['PYTHONPATH'] = os.pathsep.join(p for p in (CHILD, os.environ.get('PYTHONPATH')) if p)
    return recorder


def pytest_load_initial_conftests(early_config):
    _recorder()


def pytest_collection_finish(session):
    recorder = getattr(sys, '_test_reads', None)
    if recorder:
        recorder.collecting = False


def pytest_runtest_logfinish(nodeid, location):
    recorder = getattr(sys, '_test_reads', None)
    if recorder and recorder.own:
        # a test that read nothing is still one the recording ran
        recorder.events.setdefault(f'{nodeid} (call)', [])
        recorder.flush()


def pytest_sessionfinish(session):
    recorder = getattr(sys, '_test_reads', None)
    if recorder and recorder.own:
        recorder.flush()


# ---- the static imports

def imports(path, text, by_name):
    """The repo's files the Python or JavaScript in text, at path, names as imports: a relative one by its place, a
    Python module by its name, wherever a file of that name is (by_name: each file name's paths)."""
    out = set()
    if path.endswith(('.js', '.mjs')):
        for m in JS_IMPORT.finditer(text):
            target = os.path.normpath(os.path.join(os.path.dirname(path), m.group(1).split('?')[0])).replace(os.sep, '/')
            if target in by_name.get(os.path.basename(target), ()):
                out.add(target)
    elif path.endswith('.py'):
        try:
            tree = ast.parse(text)
        except SyntaxError:
            return out
        for node in ast.walk(tree):
            names = []
            if isinstance(node, ast.Import):
                names = [a.name for a in node.names]
            elif isinstance(node, ast.ImportFrom) and node.module:
                names = [node.module] + [a.name for a in node.names]
            for name in names:
                for part in {name.split('.')[0], name.split('.')[-1]}:
                    out.update(by_name.get(part + '.py', ()))
    return out - {path}


def graph(files, read):
    """Each file's imports among files (read(path): its text)."""
    by_name = {}
    for f in files:
        by_name.setdefault(os.path.basename(f), []).append(f)
    return {f: imports(f, read(f), by_name) for f in files if f.endswith(('.py', '.js', '.mjs'))}


def closure(starts, edges):
    seen, todo = set(), list(starts)
    while todo:
        f = todo.pop()
        if f not in seen:
            seen.add(f)
            todo.extend(edges.get(f, ()))
    return seen


def conftests(path, files):
    """The conftest.py of each folder above the test file at path."""
    parts = path.split('/')[:-1]
    return {c for c in ('/'.join(parts[:n] + ['conftest.py']) for n in range(len(parts) + 1)) if c in files}


# ---- a recording, folded into the map

def _label(test):
    m = re.match(r'^(.*) \((setup|call|teardown)\)$', test or '')
    return (m.group(1), m.group(2)) if m else (None, None)


def fold(records, files, edges):
    """The map of a recording: records as the recorders wrote them, files the repo's tracked ones, edges their imports
    (graph). A test takes what was read while it ran, what its file's static imports reach, and, of a file the run
    built, what the build read to write it; what its setup or teardown read goes to every test of its file, whose
    fixtures it may share. What was read under no test goes to all of them."""
    files = set(files)
    dirs = {'/'.join(f.split('/')[:n]) for f in files for n in range(1, f.count('/') + 1)} | {'.'}
    made, everyone, own, shared, written = {}, set(), {}, {}, {}

    def named(kind, path):
        if kind == 'l':
            return path if path == EVERYWHERE else path + '/' if path in dirs else None
        return path if kind in 'ri' and path in files else None

    # what each file a Python built was made from: the files it read since the one it wrote before
    for r in records:
        since, last = set(), set()
        for kind, path in r.get('events', ()):
            if kind == 'w':
                if path not in files:
                    last = since or last
                    made.setdefault(path, set()).update(last)
                    written.setdefault(_label(r['test'])[0], set()).add(path)
                    since = set()
            elif named(kind, path):
                since.add(named(kind, path))
            elif kind == 'r' and path in made:
                since |= made[path]
    for r in records:
        test, phase = _label(r['test'])
        builds = r['test'] is None and any(kind == 'w' and path not in files for kind, path in r.get('events', ()))
        into = everyone if test is None else own.setdefault(test, set()) if phase == 'call' else shared.setdefault(test.split('::')[0], set())
        if test is not None:
            own.setdefault(test, set())
        for kind, path in r.get('events', ()):
            if kind == 'w':
                continue
            if named(kind, path):
                # the session's build copies the site: what it read is its outputs' readers', its own code everyone's
                if not builds or kind == 'i':
                    into.add(named(kind, path))
            elif kind == 'r' and path in made and path not in written.get(test, ()):
                into.update(made[path])
    reads = {}
    for test, read in own.items():
        path = test.split('::')[0]
        reads[test] = (read | shared.get(path, set()) | closure({path} | conftests(path, files), edges) & files) - everyone
    return _sets(reads, everyone)


def _sets(reads, everyone):
    """The map's shape: the files the same tests read as one set, and each test the sets it read."""
    by_file = {}
    for test, read in reads.items():
        for f in read:
            by_file.setdefault(f, set()).add(test)
    sets = {}
    for f, tests in by_file.items():
        sets.setdefault(frozenset(tests), []).append(f)
    ordered = sorted(sorted(fs) for fs in sets.values())
    index = {f: n for n, fs in enumerate(ordered) for f in fs}
    return {'sets': ordered, 'tests': {t: sorted({index[f] for f in reads[t]}) for t in sorted(reads)}, 'all': sorted(everyone)}


def only(found, tests):
    """The map of those tests alone: the rest run whatever changes, so what they read is not kept."""
    return _sets({t: {f for n in ns for f in found['sets'][n]} for t, ns in found['tests'].items() if t in tests}, found['all'])


# heads the map, for whoever a check sends there over a file a change deleted or moved
MADE = ('made by reads.py record or measure; a change that deletes or moves a file runs '
        'python3 dev/tools/test-image/reads.py prune')


def pruned(found, files):
    """The map with what the tree no longer holds taken out: a file, a folder nothing in it is tracked, a test whose
    file went."""
    have = set(files)
    kept = lambda f: f == EVERYWHERE or (any(t.startswith(f) for t in have) if f.endswith('/') else f in have)
    reads = {t: {f for n in ns for f in found['sets'][n] if kept(f)} for t, ns in found['tests'].items() if t.split('::')[0] in have}
    return _sets(reads, [f for f in found['all'] if kept(f)])


def prune():
    found = load()
    write(pruned(found, tracked()), found['recorded'])


def _expand(found):
    return {t: {f for n in ns for f in found['sets'][n]} for t, ns in found['tests'].items()}


def _dump(found, recorded, path):
    """One part of the map as a file, a set and a test to a line, so a refresh changes the lines whose reads moved."""
    lines = ['{', f'"made": {json.dumps(MADE)},', f'"recorded": {json.dumps(recorded, sort_keys=True)},', f'"all": {json.dumps(found["all"])},', '"sets": [']
    lines += [json.dumps(s) + ',' for s in found['sets'][:-1]] + [json.dumps(s) for s in found['sets'][-1:]] + ['],', '"tests": {']
    tests = [f'{json.dumps(t)}: {json.dumps(ns, separators=(",", ":"))}' for t, ns in found['tests'].items()]
    lines += [t + ',' for t in tests[:-1]] + tests[-1:] + ['}', '}']
    with open(path, 'w', encoding='utf-8') as f:
        f.write('\n'.join(lines) + '\n')


def write(found, recorded):
    """The map, each read a study's where its test or its file lies in that study (req/checks/study-records)."""
    import by_study
    parts = {None: {}}
    for test, read in _expand(found).items():
        for f in read:
            mine, theirs = by_study.owner(test), by_study.owner(f)
            # one study's test reading another's file is kept by neither: it matters only while both are here
            if mine and theirs and mine != theirs:
                continue
            parts.setdefault(mine or theirs, {}).setdefault(test, set()).add(f)
    by_owner = {study: _sets(part, found['all'] if study is None else []) for study, part in parts.items()}
    by_study.write(MAP, by_owner, lambda part, path: _dump(part, recorded, path))


def load():
    """The map, every part as one."""
    import by_study
    parts = by_study.read(MAP)
    shared = parts[None]
    reads = {}
    for part in parts.values():
        for test, read in _expand(part).items():
            reads.setdefault(test, set()).update(read)
    return {**_sets(reads, shared['all']), 'recorded': shared['recorded']}


def records(folder):
    out = []
    for name in sorted(os.listdir(folder)):
        with open(os.path.join(folder, name), encoding='utf-8') as f:
            for line in f:
                r = json.loads(line)
                # a Node writes what it read and listed as two lists
                out.append(r if 'events' in r else {**r, 'events': [['r', p] for p in r['read']] + [['l', p] for p in r['listed']]})
    return out


def git(*args, root=ROOT):
    return subprocess.run(['git', '-C', root, *args], capture_output=True, text=True, check=True).stdout


def tracked(root=ROOT):
    return [f for f in git('ls-files', '-z', root=root).split('\0') if f and os.path.isfile(os.path.join(root, f))]


def text(path, root=ROOT):
    with open(os.path.join(root, path), encoding='utf-8', errors='replace') as f:
        return f.read()


def fold_here(folder, run=None):
    files, recording = tracked(), records(folder)
    for by in ('pytest', 'node'):
        if not any(r['by'] == by and r['events'] for r in recording):
            sys.exit(f'{folder} holds nothing recorded by {by}: the recorder never ran there')
    found = fold(recording, files, graph(files, text))
    # the newest commit of main's the run held: a later checkout has it, whatever became of the branch
    on_main = subprocess.run(['git', '-C', ROOT, 'merge-base', 'HEAD', 'origin/main'], capture_output=True, text=True)
    commit = on_main.stdout.strip() if on_main.returncode == 0 else git('rev-parse', 'HEAD').strip()
    write(found, {'commit': commit, 'at': git('log', '-1', '--format=%cs', commit).strip(), 'run': run})
    print(f'{len(found["tests"])} tests read {sum(map(len, found["sets"]))} files in {len(found["sets"])} sets, {len(found["all"])} more read by all')


def long_only():
    """The map in the repo cut to the long tests, the ones a change picks among (quick.py): the rest always run."""
    import quick
    found = load()
    longs = quick.long_tests(quick.took_here())
    write(only(found, longs), found['recorded'])
    print(f'{len(set(found["tests"]) & set(longs))} of them long, and kept')


def record():
    """The map from a run of every test here, recording."""
    import shard
    with tempfile.TemporaryDirectory() as out:
        env = {**os.environ, 'TEST_READS': out, 'PYTHONPATH': os.pathsep.join(p for p in (HERE, os.environ.get('PYTHONPATH')) if p)}
        if shard.run([sys.executable, '-m', 'pytest', '-p', 'shard', '-p', 'reads', *shard.SET, '-q', '-n', str(shard.workers()), '--dist', 'worksteal'], env, cwd=ROOT):
            sys.exit('the run failed: a map of it would hold the reads of tests that stopped early')
        fold_here(out)
    long_only()


def measure(repo):
    """The map the newest recorded nightly Tests run on main uploaded."""
    import shard
    found = json.loads(shard.gh(f'repos/{repo}/actions/artifacts?name={ARTIFACT}&per_page=20'))['artifacts']
    mains = [a for a in found if not a['expired'] and a['workflow_run']['head_branch'] == 'main']
    if not mains:
        # nothing to take in, and nothing wrong: the map stays as it is until a run records one
        print(f'no run on main has uploaded {ARTIFACT} yet; the map is left as it is')
        return
    got = subprocess.run(['gh', 'api', f'repos/{repo}/actions/artifacts/{mains[0]["id"]}/zip'], capture_output=True)
    if got.returncode:
        sys.exit(f'gh api artifacts/{mains[0]["id"]}/zip: {got.stderr.decode().strip()}')
    import by_study
    name = os.path.basename(MAP)
    with zipfile.ZipFile(io.BytesIO(got.stdout)) as z:
        held = {by_study.owner(m): z.read(m) for m in z.namelist() if os.path.basename(m) == name}
    by_study.write(MAP, held, lambda part, path: open(path, 'wb').write(part))
    recorded = load()['recorded']
    print(f'the map recorded at {recorded["commit"][:8]} on {recorded["at"]}, from {recorded["run"]}')
    long_only()


if __name__ == '__main__':
    if sys.argv[1:] == ['record']:
        record()
    elif sys.argv[1:2] == ['fold'] and len(sys.argv) in (3, 4):
        fold_here(sys.argv[2], *sys.argv[3:])
    elif sys.argv[1:2] == ['measure'] and len(sys.argv) == 3:
        measure(sys.argv[2])
    elif sys.argv[1:] == ['prune']:
        prune()
    else:
        sys.exit(__doc__)
