"""req/shell/drive/outcomes, req/checks/store-matrix: every operation of the storage layer, asked under Node after every
change of the store matrix made behind it on the Drive fake (store_contract_driver.mjs), each storage system on a fake of its own, answers the outcome Table 1
(store_matrix.json) names for what the operation holds; and the tests' two readings of the table agree."""
import json
import os
import sys

import pytest
from drivers import run_driver

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'dev', 'tools', 'build'))
import store_census  # noqa: E402 - found in its folder, once that is on the path

pytestmark = pytest.mark.full

# fewer pairs than this actually asked of the layer, and the driver has lost operations or changes (215 on 2026-12-16)
ASKED = 150


# every storage system the site has, each played on its own fake
SYSTEMS = ['drive', 'dropbox', 'onedrive']


@pytest.fixture(scope='module', params=SYSTEMS)
def contract(request):
    r = run_driver(os.path.join(HERE, 'store_contract_driver.mjs'), request.param, cwd=os.path.dirname(HERE))
    line = next(l for l in r.stdout.splitlines() if l.startswith('store-contract: '))
    return json.loads(line[len('store-contract: '):])


@pytest.fixture(scope='module')
def matrix():
    with open(os.path.join(HERE, 'store_matrix.json'), encoding='utf-8') as f:
        return json.load(f)


def test_every_operation_answers_each_change_as_table_1_names(contract, matrix):
    played = contract['played']
    assert {(p['op'], p['change']) for p in played} == {(o, c) for o in matrix['operations'] for c in matrix['changes']}
    asked = [p for p in played if p['as'] in ('met', 'not met')]
    assert len(asked) >= ASKED, f'{len(asked)} pairs asked of the layer'
    unmet = [f"{p['op']} x {p['change']} (holding {p['held']}): Table 1 says {p['expected']}, the layer answered {p['got']}" for p in asked if p['as'] != 'met']
    assert not unmet, f'{len(unmet)} of {len(asked)} pairs:\n' + '\n'.join(unmet)


def test_every_storage_system_of_the_site_is_played(contract):
    assert contract['systems'] == SYSTEMS


def test_the_driver_and_the_census_read_table_1_alike(contract, matrix):
    doors = {'read': {'door': 'read'}, 'download': {'door': 'read', 'downloads': True}, 'write': {'door': 'write'}, 'each': {'door': 'read', 'each': True},
             'gates': {'door': 'read', 'gates': True}, 'made': {'door': 'write', 'made': True}, 'bare': {'door': 'write', 'bare': True}, 'past': {'door': 'read', 'past': True},
             **{p: {'door': 'write', 'policy': p} for p in store_census.POLICIES}}
    ours = {f'{h}/{c}/{d}': store_census.met(matrix, h, c, op) for h in matrix['held'] for c in matrix['changes'] for d, op in doors.items()}
    assert len(ours) >= 100, len(ours)
    assert contract['table'] == ours
