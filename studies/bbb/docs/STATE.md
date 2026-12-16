# BBB Leakage study — state (read this first)

**Goal (the owner's brief, [`BRIEF.md`](BRIEF.md)):** reconstruct the vascular compartment of CD31 + IgG + DAPI
z-stacks in 3D and measure the IgG-positive volume fraction and mean IgG intensity inside and outside it, *Gtf2i*
Het vs WT, the animal as the replicate.
**Phase:** first working versions (`v1` 3D, `v2` 3D with IgG bleed removed, `mip` the lab's Fiji protocol in 2D)
on the one stack in Drive; a fragment-review tagging task on the page; no ground truth, nothing scored.

## Where things are

| what | where |
|---|---|
| the brief and the lab's Fiji protocol | [`BRIEF.md`](BRIEF.md), [`IMAGEJ-PROTOCOL.md`](IMAGEJ-PROTOCOL.md) |
| the data: Drive root, files, checksums | [`../data/README.md`](../data/README.md) |
| the six papers and what they mean for us | [`literature/README.md`](literature/README.md), [`literature/SYNTHESIS.md`](literature/SYNTHESIS.md) |
| the algorithm, iteration by iteration | [`ALGORITHM.md`](ALGORITHM.md) |
| the first stack's numbers | [`results/first-stack.md`](results/first-stack.md) |
| the render | `python3 studies/bbb/lab/render.py STACK [VERSION] [OUT] [--plane Z]` |

## The deduction card

| Row | Value | From |
|---|---|---|
| Output | intensity and positive fraction inside a 3D geometry (V) and outside it (X) | brief |
| Numbers reported | IgG⁺ volume % and mean IgG in V and in X; secondary volumes, ratio, burden, bands | brief |
| One object | a vessel fragment: one 3D connected part of the CD31 mask; IgG is measured per voxel, not per object | by eye |
| Excluded | planes past the section's faces (DAPI); damaged areas; no size cutoff | brief, file |
| Unit of analysis | stack → animal (pooled numerators and denominators) | brief |
| Channels | 0 DAPI (tissue reference), 1 CD31 (defines V), 2 IgG (only measured) | by eye: nuclei, tubes, sparse IgG |
| Data supports it | 3D yes: 32 planes, 1200² at 0.1746 µm/px, 12-bit; IgG saturates in ~8.6 k voxels | file |
| Missing facts | region; animal and genotype key (z-step 1 µm and perfusion: the owner) | file, owner |
| Tolerance | a missed capillary is worse than an extra (it inflates outside IgG) | brief |

## The owner's answers (2026-12-14)

1. **z-step: 1 µm** between planes (not in the TIF). It reaches a run through the study file's `spacing`, set in
   Study Setup; the owner set it there on 2026-12-15 (`spacing: {um: 1}`), so a run gives volumes. Voxel
   0.1746 × 0.1746 × 1 µm.
2. **The mice were perfused.** Yet IgG fills about half of V on the first stack, so the IgG left in the vessels is
   not plain blood IgG: an incomplete wash, or IgG held by the endothelium (`literature/SYNTHESIS.md`). The inside
   metrics are read as such.
3. **`v1` (as imaged) stays the default**: the CD31 under the bright IgG objects is trusted. `v2` (bleed removed)
   stays as an alternative.
4. **The extravascular IgG-positive profiles are real**: the per-plane rule (median + 4 robust sigmas) is kept
   until a batch threshold is approved.

## Open

1. A first round of fragment review on the page, the study's first ground truth.
2. Lumen fill adds almost nothing (`ALGORITHM.md`, open items).
