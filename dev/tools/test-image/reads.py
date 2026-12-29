"""The files of the repo each test of the quick loop reads (req/checks/quick-loop/reads), which quick.py picks the tests a
change reaches by. Recorded while TEST_READS names a folder: by this pytest plugin (-p reads), which then runs the quick
loop's tests alone, for what a test's own Python opens and lists, by sitecustomize (reads_child/, put on PYTHONPATH here)
for a Python it starts, and by reads_recorder.mjs for a Node it starts (NODE_OPTIONS, set here too; run_driver, where a
test gives it an environment). fold() turns a recording into the map, which is kept out of the repo (read_map.py). Run
from the repo root:

  python3 dev/tools/test-image/reads.py record MAP      write to MAP the map from a run of the loop's tests here
  python3 dev/tools/test-image/reads.py fold DIR MAP    write to MAP the map from the recording a run left in DIR

What a recording cannot see: a module a test imports that an earlier test of its worker already imported opens nothing,
so each test also takes its file's static imports, by module name, wherever in the repo a file of that name is; and a
Python, or a Node past run_driver, started with an environment of the test's own making records nothing.
"""
import ast
import datetime
import json
import os
import pathlib
import re
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, '..', '..', '..'))
CHILD = os.path.join(HERE, 'reads_child')
NODE_RECORDER = pathlib.Path(HERE, 'reads_recorder.mjs').as_uri()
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
    reach_children()
    return recorder


def reach_children():
    """Has every Python and Node a test starts record too, unless in an environment of the test's own making."""
    if CHILD not in os.environ.get('PYTHONPATH', '').split(os.pathsep):
        os.environ['PYTHONPATH'] = os.pathsep.join(p for p in (CHILD, os.environ.get('PYTHONPATH')) if p)
    preload = f'--import={NODE_RECORDER}'
    if preload not in os.environ.get('NODE_OPTIONS', '').split():
        os.environ['NODE_OPTIONS'] = ' '.join(o for o in (os.environ.get('NODE_OPTIONS'), preload) if o)


def pytest_load_initial_conftests(early_config):
    _recorder()


def pytest_collection_modifyitems(config, items):
    if os.environ.get('TEST_READS'):
        import quick
        quick.keep(config, items, quick.of_the_loop())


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
    fixtures it may share. What was read under no test goes to all of them, but for a Node's: the session starts one
    only to prepare for the browser tests' drivers, which the loop holds none of."""
    records = [r for r in records if r['test'] is not None or r['by'] != 'node']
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


def write(found, recorded, path):
    folder = os.path.dirname(os.path.abspath(path))
    os.makedirs(folder, exist_ok=True)
    with open(path, 'w', encoding='utf-8') as f:
        json.dump({**found, 'recorded': recorded}, f)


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


def fold_here(folder, path):
    files, recording = tracked(), records(folder)
    for by in ('pytest', 'node'):
        if not any(r['by'] == by and r['events'] for r in recording):
            sys.exit(f'{folder} holds nothing recorded by {by}: the recorder never ran there')
    found = fold(recording, files, graph(files, text))
    write(found, {'commit': git('rev-parse', 'HEAD').strip(), 'at': datetime.datetime.now(datetime.timezone.utc).date().isoformat()}, path)
    print(f'{len(found["tests"])} tests read {sum(map(len, found["sets"]))} files in {len(found["sets"])} sets, {len(found["all"])} more read by all')


def record(path):
    """The map from a run of the loop's tests here, recording."""
    import shard
    with tempfile.TemporaryDirectory() as out:
        env = {**os.environ, 'TEST_READS': out, 'PYTHONPATH': os.pathsep.join(p for p in (HERE, os.environ.get('PYTHONPATH')) if p)}
        if subprocess.run([sys.executable, '-m', 'pytest', '-p', 'shard', '-p', 'reads', *shard.SET, '-q', '-n', str(shard.workers()), '--dist', 'worksteal'], env=env, cwd=ROOT).returncode:
            sys.exit('the run failed: a map of it would hold the reads of tests that stopped early')
        fold_here(out, path)


if __name__ == '__main__':
    if sys.argv[1:2] == ['record'] and len(sys.argv) == 3:
        record(sys.argv[2])
    elif sys.argv[1:2] == ['fold'] and len(sys.argv) == 4:
        fold_here(*sys.argv[2:])
    else:
        sys.exit(__doc__)
