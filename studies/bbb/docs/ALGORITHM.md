# The algorithm, iteration by iteration

Notes `B1, B2, …` (research-project §5). The code is [`../algorithm/`](../algorithm/); the render is
[`../lab/render.py`](../lab/render.py); the numbers per version are in [`results/first-stack.md`](results/first-stack.md).

## B1 — `v1`, 3D compartments (2026-12-14)

Built from the brief's workflow (`BRIEF.md` §4) and the published recipes (`literature/SYNTHESIS.md`), on the one
stack there is; no ground truth yet, so nothing is scored.

- **T**: planes whose DAPI 99.5th percentile over its median reaches 0.25 of the brightest plane's. On the first
  stack DAPI fades smoothly with depth (1.0 → 0.35 by plane 29) and collapses in the last two (0.23, 0.09): 30 of
  32 planes kept. A first try at 0.5 threw away ten planes of good tissue (rejected).
- **E**: CD31 smoothed 0.4 µm in xy and ~1 plane in z, minus an 8 µm per-plane background, divided by each
  plane's robust noise; 3D hysteresis at 3 and 6 robust sigmas (26-connected). No size cutoff.
- **V**: each plane of E closed by 0.5 µm, its holes up to a 10 µm disc filled. Adds only 0.7% to E on the first
  stack: open item.
- **G**: IgG smoothed 0.3 µm, over its plane's median + 4 robust sigmas.
- **Fragments**: E's 3D connected parts, 237 on the first stack, 193 flagged uncertain (< 5 µm³, a volume that
  assumes a z-step equal to the pixel size while the real one is unknown). All kept for review.
- **Metrics** (`metrics.py`): the four primary endpoints, the secondary ones, every compartment's voxels,
  positive voxels, mean, positive-only mean, integrated IgG and saturated voxels; volumes None while the z-step is
  unknown; an empty compartment None with a QC flag.

**Seen on the render**: E follows the vessels well, thin capillaries included. Per plane, G marks real IgG
structures (branched IgG-bearing profiles in the parenchyma, IgG filling vessel cross-sections). A *projection*
of G is a carpet: sparse voxels summed over 30 planes. The render therefore draws one plane, never a projection.

## B2 — `v2`, IgG bleed-through removed from CD31 (2026-12-14)

**What was wrong**: CD31 rises with IgG everywhere (median CD31 128 at background IgG, 189 at saturated IgG).
The brightest IgG cells (saturated, ~10 µm) show as a CD31 spot of exactly their outline, so v1 put them inside V,
inflating inside IgG.
**What changed**: CD31 − α·(IgG − plane median) before segmenting, α the 25th percentile of the CD31/IgG excess
ratio over voxels where IgG stands 800 counts over its median (a low percentile because many bright-IgG voxels are
real vessel holding intravascular IgG). α = 0.0084 on the first stack. IgG still defines nothing of V; it only
removes its own leak into the CD31 channel.
**Delta (first stack, no truth)**: inside mean IgG 286.1 → 264.5, saturated IgG voxels in V 8559 → 5969 and in X
32 → 2622 (the bright cells moved out); positive fractions barely moved (49.4 → 48.2% inside, 3.86 → 3.94%
outside).
**Open**: whether those bright cells are bleed or IgG-laden cells on a vessel is the owner's call (STATE.md).
**Rejected**: the median ratio (0.017) as α, since it would subtract true vessel signal wherever vessels hold
intravascular IgG.

## B3 — no pixel of a damaged area is read (2026-12-24)

**What was wrong**: fragments and metrics left the damaged areas out, but their pixels still set each plane's noise,
the IgG levels, the bleed's α and which planes are valid (missingbulb/RaunTruth#1773, decided by the owner on 2026-12-22).
**What changed**, in every version: the damaged columns are put at each plane's median of the others before any step, and
every statistic of a plane is taken of the others alone.
**Delta** (`v1`, a 900 px, 12-plane crop of the first stack, no truth; an area over about a quarter of it marked): with a bright
fold drawn in the area, 17 fragments before and 35 now, IgG-positive outside 0.11% before and 1.18% now; with the area's own
tissue in it, 34 before and 35 now, 1.55% before and 1.18% now. With nothing marked, every answer is bit-identical.

## `mip` — the lab's Fiji protocol as a 2D baseline

`IMAGEJ-PROTOCOL.md` automated: max projections of the valid planes, CD31 over 4 robust sigmas of its own
background, particles < 2 µm² removed, lumen-sized holes filled, IgG over 4 robust sigmas, areas and means per
projected pixel. Kept to compare with the 3D route on the same stack; its "inside" is vessel-associated only.

## Open items

1. Ground truth: none. The page's fragment review (vessel / not a vessel, area by area) is the first task.
2. z-step: not in the TIF; 1 µm, from the study file's `spacing`, set by the owner in Study Setup on 2026-12-15.
3. Lumen fill adds almost nothing: inspect orthogonal views; may need a 3D or tube-model fill.
4. IgG threshold: a per-plane noise rule, not an approved batch threshold.
5. Distance bands, boundary band, IgG clusters, vessel morphology: not built.
