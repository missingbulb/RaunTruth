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
| Missing facts | z-step; perfusion; region; animal and genotype key | file |
| Tolerance | a missed capillary is worse than an extra (it inflates outside IgG) | brief |

## Open questions for the owner

1. The z-step (µm between planes): not in the TIF.
2. Were the mice perfused? IgG fills about half of V, which looks unperfused.
3. The large saturated IgG objects (~10 µm): IgG-laden cells, or vessel segments? `v2` treats their CD31 as bleed.
4. Should 3.9% IgG-positive outside the vessels be expected here? The literature puts WT near zero.
