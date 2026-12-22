"""What each test costs the machine: the CPU seconds of the pytest worker running it and of every process under it
(a Node driver, its browser, a Python it starts), sampled from /proc every fifth of a second, a process that ends
between two samples losing what it spent since the last. A run's tests share the cores, so a test's time on the
clock says how long it waited as much as what it did; its CPU seconds say what it cost, and the runners are split by
them (shard.py). Loaded with pytest -p cpu_cost while CPU_COSTS names a file, to which each test adds a line
{"id", "cpu", "wall"}; cpu_costs.py folds the lines into the record. Linux alone (it reads /proc).
"""
import json
import os
import threading
import time

import pytest

OUT = os.environ.get('CPU_COSTS')
TICK = os.sysconf('SC_CLK_TCK') if hasattr(os, 'sysconf') else 100
EVERY = 0.2
_seen = {}
_lock = threading.Lock()


def _stat(pid):
    try:
        with open(f'/proc/{pid}/stat') as f:
            s = f.read()
    except OSError:
        return None
    rest = s[s.rindex(')') + 2:].split()
    return int(rest[1]), int(rest[19]), (int(rest[11]) + int(rest[12])) / TICK


def _sample():
    procs = {}
    for d in os.listdir('/proc'):
        if d.isdigit():
            st = _stat(int(d))
            if st:
                procs[int(d)] = st
    kids = {}
    for pid, (parent, _, _) in procs.items():
        kids.setdefault(parent, []).append(pid)
    todo, tree = [os.getpid()], []
    while todo:
        pid = todo.pop()
        tree.append(pid)
        todo += kids.get(pid, [])
    with _lock:
        for pid in tree:
            if pid in procs:
                # a pid is reused, so a process is known by its pid and its start
                _seen[(pid, procs[pid][1])] = procs[pid][2]


def _spent():
    _sample()
    with _lock:
        return sum(_seen.values())


def _watch():
    while True:
        _sample()
        time.sleep(EVERY)


if OUT and os.path.isdir('/proc'):
    threading.Thread(target=_watch, daemon=True).start()

    @pytest.hookimpl(hookwrapper=True)
    def pytest_runtest_protocol(item, nextitem):
        cpu, wall = _spent(), time.monotonic()
        yield
        line = {'id': item.nodeid, 'cpu': round(_spent() - cpu, 2), 'wall': round(time.monotonic() - wall, 2)}
        with open(OUT, 'a', encoding='utf-8') as f:
            f.write(json.dumps(line) + '\n')
