# Microglia study — state (read this first)

**Goal (the owner's, 2026-11-15):** algorithmically find every microglia cell in an image, then
compute per-cell geometry: number of extensions (processes), branching, volume and similar.
**Phase:** a quick first version on the site (the owner, 2026-12-08: "add the 2d microglia study now, do the basic
work for GT tagging controls, and the initial algorithm for detection"), after exploration. The study is 2D: a cell
is its soma (`../model.schema.json`); processes and volume wait for z-stacks. The data was replaced the same day with
17 sections (`../data/README.md`). There is no ground truth yet, so no detector is scored.

## Where things are

| what | where |
|---|---|
| the data: Drive root, files, checksums | [`../data/README.md`](../data/README.md) |
| the reader (slideio + a numpy ETS parser, cross-checked) | [`../py/read_vsi.py`](../py/read_vsi.py) |
| what the first image is and what it supports | [`DATA-REVIEW.md`](DATA-REVIEW.md) |
| the six papers, digested | [`literature/README.md`](literature/README.md) |
| what the papers mean for us | [`literature/SYNTHESIS.md`](literature/SYNTHESIS.md) |

## What we know

- The data is Olympus cellSens `.vsi` + `.ets`, read reliably. The first file is **one widefield
  focal plane** at 20×/0.7, 0.338 µm/px, with DAPI / Iba1 / CD68. It is not 3D.
- A single plane supports cell count and per-cell CD68. Soma size and coarse state hold only for
  in-focus cells. Process counts, branching and volume need a z-stack.
- No published pipeline in the set separates touching cells, so finding *every* cell is new work.

## Open questions for the owner

1. Is a z-stack (or an extended-focus image) available for these sections, or was this file one
   plane on purpose? The answer decides whether processes and volume are in scope.
2. Section thickness, the hippocampal subfield of this field, and the animal model and conditions.
3. ~~Are the CD68-bright, Iba1-low objects in the top band real (macrophages) or background?~~ Answered by the owner
   on 2026-12-08: they do not count as microglia, and neither does the ~20 µm bright Iba1 blob in section 118-6
   (the detector marks it twice; reviewers reject both marks).

## Next

The page, its ground-truth tagging and a first soma detector land together (PR #1330). Then: tag ground truth on
a few sections, and score and tune the detector against it.
