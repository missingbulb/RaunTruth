"""req/shell/drive/traffic: the same visit made on a study in each storage system (store_traffic_driver.mjs), what each step of it asks
of the study's system held to store_traffic.json: no more requests than it says, and nothing asked twice with nothing written
between but what it gives a reason for."""
import json
import os

import pytest

from test_study_runs import answers, png, run  # noqa: F401  (fixtures)

pytestmark = pytest.mark.full
TABLE = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'store_traffic.json'), encoding='utf-8'))
MOST = TABLE['requests at most']


# long: a whole visit, from opening the study to its Study Setup, each step standing on the ones before it
@pytest.mark.parametrize('kind', sorted({kind for step in MOST.values() for kind in step}))
def test_a_visit_asks_its_storage_system_no_more_than_the_table_says(kind, answers, png):
    line = next(l for l in run('store_traffic_driver.mjs', answers[0], answers[1], png, kind).stdout.splitlines() if l.startswith('store-traffic: '))
    steps = json.loads(line[len('store-traffic: '):])
    assert list(steps) == list(MOST), 'the table names each step of the visit'
    more = {name: f'{s["requests"]} requests, at most {MOST[name][kind]}: {s["kinds"]}' for name, s in steps.items() if s['requests'] > MOST[name][kind]}
    assert not more, more
    again = {f'{name}, {kind}, {read}' for name, s in steps.items() for read in s['again']}
    given = {k for k in TABLE['asked again'] if f', {kind}, ' in k}
    assert again == given, 'what is asked twice, and what the table gives a reason for'
