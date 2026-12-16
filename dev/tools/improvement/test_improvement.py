"""The live list of things tried and to try keeps its shape, and the census of what the improvement
process has built counts the same things every run."""
import os, sys

import yaml

HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import census as C

ROOT = os.path.join(HERE, '..', '..', '..')
FRONTIER = C.frontier()
RUNS = yaml.safe_load(open(os.path.join(HERE, 'runs.yaml')))
POOL_IDS = {e['id'] for e in yaml.safe_load(open(os.path.join(ROOT, 'dev', 'tools', 'trick_pool', 'pool.yaml')))}
KINDS = {'tool', 'trick', 'use', 'verify', 'process', 'data'}
STATES = {'to-try', 'trying', 'tried', 'dropped'}


def test_every_item_is_complete_and_unique():
    ids = [i['id'] for i in FRONTIER]
    assert len(ids) == len(set(ids)), [i for i in ids if ids.count(i) > 1]
    for i in FRONTIER:
        assert {'id', 'kind', 'state', 'added', 'why'} <= set(i), i['id']
        assert i['kind'] in KINDS and i['state'] in STATES, i['id']
        assert i['state'] in ('tried', 'dropped') or i.get('next'), (i['id'], 'an open item says its next step')
        assert i['state'] not in ('tried', 'dropped') or i.get('outcome'), (i['id'], 'a closed item says how it ended')
        assert 'studies' not in i, (i['id'], "a study's item lives in its own lab/frontier.yaml")
        assert set(i.get('pool', [])) <= POOL_IDS, i['id']


def test_the_live_list_is_the_shared_one_and_each_study_s():
    shared = yaml.safe_load(open(os.path.join(HERE, 'frontier.yaml')))
    assert len(shared) < len(FRONTIER), 'no study keeps a part of the live list'


def test_the_census_counts_what_it_says():
    c = C.census()
    assert c['pool_entries'] == len(POOL_IDS)
    assert sum(v for k, v in c.items() if k.startswith('frontier_')) == len(FRONTIER)


def test_every_logged_run_counts_what_the_census_counts_now():
    # a metric renamed or redefined is a decision: the log is re-measured, never mixed
    keys = set(C.census())
    for r in RUNS:
        assert {'date', 'census', 'process_change', 'gain'} <= set(r), r.get('date')
        assert set(r['census']) == keys, (r['date'], keys ^ set(r['census']))
