"""The plausibility card reads widths, loops and junction shapes the way the biology says they look.

Run: python3 tests/test_extraction_score.py
"""
import os
import sys

import numpy as np
import pytest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'algorithm'))
import evidence as sc

UM = 0.5


def tapered_line(r0, r1, L=200, H=60):
    """A horizontal vessel along y = H/2 whose radius (px) runs from r0 at x = 20 to r1 at x = L - 20."""
    yy, xx = np.mgrid[0:H, 0:L].astype(float)
    r = r0 + (r1 - r0) * np.clip((xx - 20) / (L - 40), 0, 1)
    return np.where(np.abs(yy - H / 2) <= r, 20.0, 0.0)


def model(nodes, edges):
    return {'um_per_px': UM, 'nodes': [{'id': i, 'x': x, 'y': y, 'z': 0, 'r': 1.0} for i, (x, y) in nodes.items()],
            'edges': [{'id': k + 1, 'a': a, 'b': b, 'state': 'vessel', 'via': []} for k, (a, b) in enumerate(edges)]}


def drawn(width, L=200, H=60):
    """Vessels with soft walls, so that half their height lies on their radius: each (x0, y0, x1, y1, r(t)) in px, t
    running 0 to 1 from the first end to the second."""
    yy, xx = np.mgrid[0:H, 0:L].astype(float)
    img = np.zeros((H, L))
    for x0, y0, x1, y1, r in width:
        d = np.array([x1 - x0, y1 - y0], float)
        n = np.linalg.norm(d)
        t = np.clip(((xx - x0) * d[0] + (yy - y0) * d[1]) / n ** 2, 0, 1)
        off = np.hypot(xx - x0 - t * d[0], yy - y0 - t * d[1])
        img = np.maximum(img, 20.0 * np.clip(r(t) - off + .5, 0, 1))
    return img


def width_at(m, x_um):
    """The width points of the first edge, (x µm, r µm) in order, and their radius run straight at x_um."""
    nodes = {n['id']: n for n in m['nodes']}
    e = m['edges'][0]
    pts = [(p['x'], p['r']) for p in [nodes[e['a']]] + e['via'] + [nodes[e['b']]]]
    return pts, float(np.interp(x_um, *zip(*sorted(pts))))


def test_the_widths_go_on_the_points_and_no_vessel_carries_a_start_and_end_width():
    flat = drawn([(20, 30, 180, 30, lambda t: 6 - 4 * t)])
    m = model({1: (20 * UM, 30 * UM), 2: (180 * UM, 30 * UM)}, [(1, 2)])
    sc.card(m, flat)
    assert not {'r_a', 'r_b', 'taper_known'} & set().union(*m['edges']), m['edges']
    # a straight taper needs no point between its tips: each tip carries its width
    pts, _ = width_at(m, 0)
    assert len(pts) == 2 and pts[0][1] == pytest.approx(6 * UM, abs=0.3 * UM) and pts[1][1] == pytest.approx(2 * UM, abs=0.3 * UM), pts


def test_a_point_goes_where_the_width_changes_its_rate_and_carries_the_width_measured_there():
    # narrowing from 6 px to 2 px over the first half, widening back over the second
    flat = drawn([(20, 30, 180, 30, lambda t: 2 + 8 * np.abs(t - .5))])
    m = model({1: (20 * UM, 30 * UM), 2: (180 * UM, 30 * UM)}, [(1, 2)])
    sc.card(m, flat)
    pts, _ = width_at(m, 0)
    assert any(abs(x - 100 * UM) < 10 * UM for x, _ in pts[1:-1]), pts
    for x in np.arange(30, 171, 10):
        assert width_at(m, x * UM)[1] == pytest.approx((2 + 8 * abs((x - 20) / 160 - .5)) * UM, abs=0.6 * UM), (x, pts)
    # a width that bends smoothly gets points enough for a straight run between them to keep near it
    flat = drawn([(20, 30, 180, 30, lambda t: 2 + 8 * t * t)])
    m = model({1: (20 * UM, 30 * UM), 2: (180 * UM, 30 * UM)}, [(1, 2)])
    sc.card(m, flat)
    pts, _ = width_at(m, 0)
    assert len(pts) >= 3, pts
    for x in np.arange(30, 171, 10):
        t = (x - 20) / 160
        assert width_at(m, x * UM)[1] == pytest.approx((2 + 8 * t * t) * UM, rel=0.2), (x, pts)


def test_a_vessel_between_two_junctions_has_a_point_of_its_own_and_the_junctions_keep_their_size():
    flat = drawn([(20, 30, 180, 30, lambda t: 3 + 0 * t), (20, 5, 20, 55, lambda t: 3 + 0 * t), (180, 5, 180, 55, lambda t: 3 + 0 * t)])
    m = model({1: (20 * UM, 30 * UM), 2: (180 * UM, 30 * UM), 3: (20 * UM, 5 * UM), 4: (20 * UM, 55 * UM),
               5: (180 * UM, 5 * UM), 6: (180 * UM, 55 * UM)}, [(1, 2), (1, 3), (1, 4), (2, 5), (2, 6)])
    for n in m['nodes'][:2]:
        n['r'] = 7.0
    sc.card(m, flat)
    e = m['edges'][0]
    assert len(e['via']) >= 1 and set(e['via'][0]) == {'x', 'y', 'z', 'r'}, e
    assert all(p['r'] == pytest.approx(3 * UM, abs=0.3 * UM) for p in e['via']), e
    assert [n['r'] for n in m['nodes'][:2]] == [7.0, 7.0]


def test_every_version_puts_its_widths_on_the_points_and_gives_each_vessel_between_junctions_one():
    import vascular
    rng = np.random.default_rng(1)
    Z, H, W = 8, 120, 120
    v = rng.normal(100, 10, (Z, H, W))
    yy, xx = np.mgrid[0:H, 0:W]
    for x0, y0, x1, y1, z in [(8, 60, 112, 60, 3), (60, 8, 60, 112, 5), (24, 16, 100, 104, 2)]:
        t = np.clip(((xx - x0) * (x1 - x0) + (yy - y0) * (y1 - y0)) / ((x1 - x0) ** 2 + (y1 - y0) ** 2), 0, 1)
        d = np.hypot(xx - (x0 + t * (x1 - x0)), yy - (y0 + t * (y1 - y0)))
        for k in range(Z):
            v[k] += 900 * np.exp(-(d / 3) ** 2) * np.exp(-((k - z) / 2) ** 2)
    image = dict(cd31=v.astype(np.uint16), um=UM, spacing=2.0, name='stack.tif')
    for key in vascular.VERSIONS:
        m = vascular.VERSIONS[key](image)
        E, adj = sc.graph(m)
        junction = {n for n, a in adj.items() if len(a) >= 3}
        assert junction and not {'r_a', 'r_b', 'taper_known'} & set().union(*m['edges']), key
        assert all(e['via'] for e in E if e['a'] in junction and e['b'] in junction), key
        assert all(p['r'] > 0 for e in m['edges'] for p in e['via']), key


def test_a_uniform_vessel_needs_no_point_between_its_tips():
    flat = tapered_line(4, 4)
    m = model({1: (20 * UM, 30 * UM), 2: (180 * UM, 30 * UM)}, [(1, 2)])
    card = sc.card(m, flat)
    assert card['taper_conflicts'] == 0 and m['edges'][0]['via'] == [], m['edges'][0]


def test_a_small_triangle_is_a_short_loop_and_a_large_ring_of_many_is_not():
    tri = model({1: (0, 0), 2: (10, 0), 3: (5, 8)}, [(1, 2), (2, 3), (3, 1)])
    E, adj = sc.graph(tri)
    nodes = {n['id']: n for n in tri['nodes']}
    assert len(sc.short_loops(E, adj, [sc.edge_length_um(e, nodes) for e in E])) == 3
    k = 10   # ten edges around a ring 600 µm round: the size of a real capillary loop
    ring = model({i: (100 * np.cos(2 * np.pi * i / k) + 200, 100 * np.sin(2 * np.pi * i / k) + 200) for i in range(k)},
                 [(i, (i + 1) % k) for i in range(k)])
    E, adj = sc.graph(ring)
    nodes = {n['id']: n for n in ring['nodes']}
    assert sc.short_loops(E, adj, [sc.edge_length_um(e, nodes) for e in E]) == []


def test_off_signal_edge_is_unsupported():
    flat = tapered_line(3, 3)
    m = model({1: (20 * UM, 30 * UM), 2: (180 * UM, 30 * UM), 3: (20 * UM, 5 * UM), 4: (180 * UM, 5 * UM)}, [(1, 2), (3, 4)])
    card = sc.card(m, flat, measure_widths=False)
    assert card['_flags']['unsupported'] == [2], card['_flags']


def test_branch_angles_are_read_in_3d_just_outside_the_junction():
    # a flat Y at the origin (z = 10 slices), and the same Y with one arm climbing steeply in depth
    def y(climb):
        m = model({1: (50, 50), 2: (80, 50), 3: (20, 70), 4: (20, 30)}, [(1, 2), (1, 3), (1, 4)])
        for n in m['nodes']:
            n['z'] = 10.0
        m['nodes'][1]['z'] = 10.0 + climb
        m['z_step_um'] = 1.0
        E, adj = sc.graph(m)
        nodes = {n['id']: n for n in m['nodes']}
        return sc.branch_tangents(E, nodes, 1, adj, UM, m['z_step_um'])
    flat = y(0)
    assert sc.out_of_plane_deg(flat) < 1
    angles = sorted(np.degrees(np.arccos(np.clip(u @ v, -1, 1))) for i, (_, u) in enumerate(flat) for _, v in flat[i + 1:])
    assert 60 < angles[0] < 75 and angles[-1] > 140, angles   # the two left arms are ~67° apart
    assert sc.out_of_plane_deg(y(40)) > 50   # an arm rising 40 µm over 30 µm across leaves the plane by ~53°


if __name__ == '__main__':
    for name, f in list(globals().items()):
        if name.startswith('test_'):
            f(); print('ok', name)


def test_a_width_grows_along_a_vessel_no_faster_than_the_limit_and_a_funnel_at_a_tip_is_cut():
    # req/vascular/model/width-growth: a capillary 2 px in radius that ends in a funnel, its radius rising 14 px over
    # its last 13 px
    funnel = lambda t: 2 + 14 * np.clip((t - .92) / .08, 0, 1)
    flat = drawn([(20, 40, 180, 40, funnel)], H=80)
    m = model({1: (20 * UM, 40 * UM), 2: (180 * UM, 40 * UM)}, [(1, 2)])
    sc.card(m, flat)
    pts, _ = width_at(m, 0)
    for (x0, r0), (x1, r1) in zip(pts, pts[1:]):
        assert abs(r1 - r0) <= sc.WIDTH_GROWTH * (x1 - x0) + 0.011, pts   # radii are kept to 0.01 µm
    assert pts[-1][1] < 10 * UM, pts
    # the capillary before the funnel keeps its width
    assert width_at(m, 60 * UM)[1] == pytest.approx(2 * UM, abs=0.4 * UM), pts
