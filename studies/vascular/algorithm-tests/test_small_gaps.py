"""req/vascular/model/small-gaps: an open end is joined to what lies a small gap ahead of it, the straightest first."""
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'algorithm'))
import v6_close_small_gaps as v6
from test_extraction_score import UM, drawn

R = 2   # px: every vessel here is 4 px across


def model(lines):
    """A vessel model of straight vessels, each (x0, y0, x1, y1) in px, ends with ids 2k and 2k + 1."""
    nodes, edges = [], []
    for k, (x0, y0, x1, y1) in enumerate(lines):
        nodes += [{'id': 2 * k + i, 'x': (x + .5) * UM, 'y': (y + .5) * UM, 'z': 0, 'r': R * UM} for i, (x, y) in enumerate(((x0, y0), (x1, y1)))]
        edges.append({'id': k + 1, 'a': 2 * k, 'b': 2 * k + 1, 'state': 'vessel', 'vessel': k + 1, 'via': []})
    return {'um_per_px': UM, 'nodes': nodes, 'edges': edges, 'repairs': {}}


def close(lines, H=120, L=240):
    m = model(lines)
    flat = drawn([(x0, y0, x1, y1, lambda t: R) for x0, y0, x1, y1 in lines], L=L, H=H)
    made = v6.close_small_gaps(m, flat, np.zeros_like(flat))
    return made, m


def degree(m):
    d = {}
    for e in m['edges']:
        for n in (e['a'], e['b']):
            d[n] = d.get(n, 0) + 1
    return d


def test_a_dropout_one_width_long_in_a_straight_vessel_is_closed_into_one_vessel():
    made, m = close([(30, 60, 110, 60), (114, 60, 200, 60)])
    assert made == 1 and len(m['edges']) == 1, m['edges']


def test_a_gap_of_several_widths_stays_open():
    made, m = close([(30, 60, 110, 60), (126, 60, 200, 60)])
    assert made == 0 and len(m['edges']) == 2


def test_an_end_stopping_short_of_a_vessel_s_side_joins_it_at_a_junction():
    made, m = close([(40, 100, 200, 100), (120, 30, 120, 95)])
    assert made == 1 and sorted(degree(m).values()).count(3) == 1, m['edges']


def test_an_end_facing_away_from_a_vessel_is_not_joined_to_it():
    # the end at (120, 95) runs down, past a vessel 1.5 widths to its side
    made, m = close([(126, 20, 126, 220), (120, 30, 120, 95)], H=240)
    assert made == 0


def test_of_two_targets_as_near_the_straight_continuation_wins():
    # ahead of the end at (110, 60): a vessel running on in line 5.5 px away, and one 4.5 px away but 50° off
    side = (110 + 4.5 * np.cos(np.radians(50)), 60 - 4.5 * np.sin(np.radians(50)))
    lines = [(30, 60, 110, 60), (115.5, 60, 200, 60), (side[0], side[1], side[0] + 40, side[1] - 48)]
    m = model(lines)
    flat = drawn([(x0, y0, x1, y1, lambda t: R) for x0, y0, x1, y1 in lines], L=240, H=120)
    (_, _, e, _), = [p for p in v6.plans(m, flat) if p[1] == 1]
    assert e['a'] == 2, e
