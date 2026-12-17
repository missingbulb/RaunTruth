"""The run's wait ledger (req/checks/test-waits): each page test's driver tells where its time went
(web-tests/wait_ledger.mjs) into a folder this plugin names for the whole run; at the run's end, where it prints every
test's time (--durations=0, as the full run does), it prints one line per test beside it,
  WAITS <test> {"took": <the test's seconds>, "ms": {<reason>: <ms>, ...}, "n": {...}}
and, in a run with WAIT_LEDGER_WHERE set, "where": {<reason>|<method>|<call site>|<driver>: <ms>, ...};
which dev/tools/test-image/waits.py reads."""
import json
import os
import tempfile

LINE = 'WAITS'


class WaitLedger:
    def __init__(self, config):
        self.config = config
        self.took = {}
        # set before the workers start, so every worker and the drivers it runs write here
        self.dir = os.environ.get('WAIT_LEDGER_DIR') or tempfile.mkdtemp(prefix='wait-ledger-')
        os.environ['WAIT_LEDGER_DIR'] = self.dir

    def pytest_runtest_logreport(self, report):
        if report.when == 'call' and report.passed:
            self.took[report.nodeid] = report.duration

    def records(self):
        by = {}
        for name in sorted(os.listdir(self.dir)):
            with open(os.path.join(self.dir, name), encoding='utf-8') as f:
                for line in f:
                    try:
                        r = json.loads(line)
                    except ValueError:
                        continue
                    t = by.setdefault(r['test'], {'ms': {}, 'n': {}})
                    if 'where' in r:
                        t.setdefault('where', {})
                    for k in ('ms', 'n', 'where'):
                        for why, v in r.get(k, {}).items():
                            t[k][why] = t[k].get(why, 0) + v
        return by

    def pytest_terminal_summary(self, terminalreporter):
        if self.config.option.durations != 0:
            return
        by = self.records()
        # only a test that passed: a failed one's record stops where it failed
        told = [(test, by[test]) for test in sorted(by) if test in self.took]
        if not told:
            return
        terminalreporter.write_sep('=', f'where {len(told)} page tests spent their time')
        for test, r in told:
            terminalreporter.write_line(f'{LINE} {test} ' + json.dumps({'took': round(self.took[test], 3), **r}, sort_keys=True))


def register(config):
    """On the run that hands the tests out, never in an xdist worker, which reports to it."""
    if hasattr(config, 'workerinput') or config.pluginmanager.has_plugin('wait-ledger'):
        return
    config.pluginmanager.register(WaitLedger(config), 'wait-ledger')
