"""v6, small gaps closed: v5, then an open end with another vessel, an open end or a junction just ahead of it is
joined to it, whatever the gap shows.

The owner's rule (2026-12-08, req/vascular/model/small-gaps): small gaps between vessels, and between an open end
and a junction, are connections, the more surely the more the join runs straight on from the end. v2 and v3 join an
open end only where the gap carries signal, which a stain dropout does not. On the owner's corrected stack every gap
within 1.5 of the vessel's widths ahead was a real connection, and at 2 to 3 widths joins began where the vessel
truly ends (lab/LEDGER.md, L28), so the reach is short and no signal is asked of it.
"""
import numpy as np

import evidence as ev
import v2_scored_repair as v2
import v5_no_short_islands as v5
import vessel_model as vm

NAME = 'v6-close-small-gaps'
TITLE, ICON = 'gap-free', '🔗'
STEPS = """\
- Run the island-free algorithm
- Join each open end away from the frame to the nearest vessel, open end or junction ahead of it
  - within one and a half of its vessel's widths, and 60° of the way the vessel ran
  - the straightest first: a join's cost grows by its length for every 30° off straight
  - whatever signal the gap carries
  - unless the join closes a short loop"""

GAP_WIDTHS = 1.5      # a gap up to this many of the open end's own vessel widths is a dropout, not an end (L28)
GAP_DEG = 60.0        # ... when what it joins lies within this angle of the way the vessel ran
STRAIGHT_DEG = 30.0   # a join's cost grows by its own length for every this many degrees off straight


def extract(vol, um, source, z_step):
    m = v5.extract(vol, um, source, z_step)
    flat, depth, _ = vm.flatten(vol, um)
    m['repairs']['small_gaps_closed'] = close_small_gaps(m, flat, depth)
    v2.renumber(m)
    m['algorithm'] = NAME
    return m


def plans(m, flat):
    """(cost, open end, edge, curve sample) for each open end with something to join ahead of it."""
    um = m['um_per_px']
    H, W = flat.shape
    E, adj = ev.graph(m)
    nodes = v2.nodes_of(m)
    S, O, K = [], [], []
    for i, e in enumerate(E):
        xy, _ = ev.sample_edge(e, nodes, um)
        S.append(xy[:, :2]); O.append(np.full(len(xy), i)); K.append(np.arange(len(xy)))
    if not S:
        return []
    S, O, K = np.vstack(S), np.concatenate(O), np.concatenate(K)
    out = []
    for n, d in adj.items():
        if len(d) != 1:
            continue
        p = nodes[n]
        P0 = np.array([p['x'], p['y']]) / um - .5
        (j, u), = ev.leave_dirs(E, nodes, n, adj)
        xy, rad = ev.sample_edge(E[j], nodes, um)
        # the vessel's own width as the card reads it: the end's point carries no measured width yet
        meas = ev.profile_radius(flat, xy[:, :2], rad)
        w = max(2 * float(np.nanmedian(meas) if np.isfinite(meas).any() else np.median(rad)), 2.0)
        if min(P0[0], P0[1], W - 1 - P0[0], H - 1 - P0[1]) < 2 * w:
            continue   # an end at the frame is a vessel cut off by it
        v = S - P0
        dist = np.linalg.norm(v, axis=1)
        ang = np.degrees(np.arccos(np.clip((v @ -u) / np.maximum(dist, 1e-9), -1, 1)))
        ok = (O != j) & (dist > 1e-6) & (dist <= GAP_WIDTHS * w) & (ang <= GAP_DEG)
        if not ok.any():
            continue
        cost = np.where(ok, dist / w * (1 + ang / STRAIGHT_DEG), np.inf)
        k = int(np.argmin(cost))
        out.append((float(cost[k]), n, E[O[k]], int(K[k])))
    return out


def close_small_gaps(m, flat, depth):
    um = m['um_per_px']
    made, used = 0, set()
    for _, n, e, k in sorted(plans(m, flat), key=lambda x: x[0]):
        if n in used or e not in m['edges']:
            continue
        xy, _ = ev.sample_edge(e, v2.nodes_of(m), um)
        if k <= 1 or k >= len(xy) - 2:   # at an end: join that end, an open end or a junction
            target = e['a'] if k <= 1 else e['b']
        else:
            target = v2.split_edge(m, e, k, depth)
        if target is None or target == n:
            continue
        new = {'id': 0, 'a': n, 'b': target, 'vessel': None, 'state': 'vessel', 'via': [], 'bridged': True}
        m['edges'].append(new)
        E, adj = ev.graph(m)
        nodes = v2.nodes_of(m)
        # a join that closes a short loop runs beside the end's own network (one vessel traced twice, or a spur
        # past its own junction), not across a gap
        if any(E[q] is new for q, _, _ in ev.short_loops(E, adj, [ev.edge_length_um(x, nodes) for x in E])):
            m['edges'].remove(new)
            v2.join_pass_through(m)
            continue
        used.update((n, target))
        made += 1
    for e in m['edges']:
        if e.get('vessel') is None:
            e['vessel'] = max((x.get('vessel') or 0) for x in m['edges']) + 1
    v2.join_pass_through(m)
    return made
