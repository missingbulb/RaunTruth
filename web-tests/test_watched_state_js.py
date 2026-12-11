"""req/shell/study/watched: the shell's watched state (web/study/watched_state.js) in its own JavaScript, run under Node
(test_watched_state.mjs); and what it costs at rest and per edit on lists up to 27,200 items, counted
(watched_state_bench.mjs)."""
import json
import os

from drivers import run_driver

HERE = os.path.dirname(os.path.abspath(__file__))


def test_watched_state():
    r = run_driver(os.path.join(HERE, 'test_watched_state.mjs'), timeout=120, check=False)
    assert r.returncode == 0, r.stdout + r.stderr


def test_watched_state_costs_one_item_per_edit_at_every_size():
    r = run_driver(os.path.join(HERE, 'watched_state_bench.mjs'), 'count', timeout=120, check=False)
    assert r.returncode == 0, r.stdout + r.stderr
    line = next(l for l in r.stdout.splitlines() if l.startswith('watched-state: '))
    got = json.loads(line[len('watched-state: '):])
    for size, c in got.items():
        assert c['rest'] == {'flushes': 0, 'selects': 0, 'draws': 0}, (size, c)
        assert c['edit']['items'] == {'enter': 0, 'update': 1, 'exit': 0}, (size, c)
        assert c['edit']['flushes'] == 1, (size, c)
        assert c['delete']['items'] == {'enter': 0, 'update': 0, 'exit': 1}, (size, c)
    assert len({json.dumps(c, sort_keys=True) for c in got.values()}) == 1, got
