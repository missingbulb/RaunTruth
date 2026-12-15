"""v7, the vessel slab: v6 run on the slices that carry the vessels, the stack's empty depths left out.

The owner's rule (2026-12-15): the depths the owner once cut away from each stack, keeping the slices that carry
vessels, should give the model nothing, unless a vessel lies very close to the cut. Below and above the vessels a
slice holds only noise and the blur of the vessels beside it; v2's tracer puts each slice in its own noise units, so
that blur reads as signal and pulls the vessels' depths and widths towards it (lab/LEDGER.md, L33).

The slab is measured on the stack itself: each slice's share of pixels above the tracer's confident seed level, and
the run of slices around the peak that keep at least half the peak's share, the profile's width at half its maximum.
On the owner's four stacks it gives the slices the owner chose by eye, or one to three more beyond the cut.
"""
import numpy as np

import v2_scored_repair as v2
import v6_close_small_gaps as v6
import vessel_model as vm

NAME = 'v7-vessel-slab'
TITLE, ICON = 'slab', '🥪'
STEPS = """\
- Find the slices that carry the vessels
  - each slice's share of pixels as bright as a confident vessel
  - the slices around the brightest that keep at least half its share
- Run the gap-free algorithm on those slices alone"""

SLAB_SHARE = 0.5   # half the peak share: the depth profile's full width at half maximum, measured on the stack (L33)


def slab(vol, um):
    """(first, last) slice of the run around the slice richest in confident signal that keeps at least SLAB_SHARE of
    its share; the whole stack when no slice holds any."""
    def make():
        share = np.array([np.mean(vm.noise_slice(s, um)[0] > vm.SEED_SIGMA) for s in vol])
        if not share.max() > 0:
            return 0, len(vol) - 1
        on = share >= SLAB_SHARE * share.max()
        lo = hi = int(np.argmax(share))
        while lo > 0 and on[lo - 1]:
            lo -= 1
        while hi < len(vol) - 1 and on[hi + 1]:
            hi += 1
        return lo, hi
    return vm.once(vol, ('slab', um), make)


def extract(vol, um, source, z_step):
    lo, hi = slab(vol, um)
    sub = vol[lo:hi + 1]
    with vm.shared(sub):
        m = v6.extract(sub, um, source, z_step)
        flat, depth, keep = vm.flatten(sub, um)
    # what is drawn from the whole stack afterwards (the plausibility card) reads the signal the model was drawn from
    vm.once(vol, ('flatten', um), lambda: (flat, None if depth is None else depth + lo, np.isin(np.arange(len(vol)), np.flatnonzero(keep) + lo)))
    for p in m['nodes'] + [q for e in m['edges'] for q in e['via']]:
        p['z'] = round(p['z'] + lo, 2)
    m['slices'] = int(len(vol))
    m['repairs']['slab'] = [lo, hi]
    v2.renumber(m)
    m['algorithm'] = NAME
    return m
