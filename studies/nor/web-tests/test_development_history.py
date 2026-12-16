"""req/setup/algorithm/history, as this study fills it: its lab grades are the ledger's section 5 F1 at each finder's
own filter values, judged as the ledger's metric notes say."""
import json
import os

HERE = os.path.dirname(os.path.abspath(__file__))


def test_the_history_carries_the_ledgers_lab_grades():
    got = {v['key']: v.get('lab_grade') for v in json.load(open(os.path.join(HERE, '..', 'web', 'development_history.json')))['versions']}
    want = {'tl': 0.746, 'rf': 0.744, 'fill': 0.717, 'walk': 0.643, 'blobs': 0.615}
    assert {k: g and g['f1'] for k, g in got.items()} == want, got
    assert all(g['judged_by'] == "Claude's eye" for g in got.values()), got
