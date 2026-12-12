# Microglia study — state (read this first)

**Goal (the owner's, reset 2026-12-12):** outline every microglia cell exactly, soma and processes, around a DAPI
nucleus at its centre; measure each cell's morphology (processes counted and measured, by the classic concentric
circles and by a better measure); and give the share of CD68 inside the cells against outside them. Exact outlines
are what both results stand on, so the page gives simple tools to correct them.
**Phase:** outlines, morphology and CD68 built (`ALGORITHM.md` M2) with Grow / Brush / Erase on the page; no ground
truth yet, so nothing is scored. The study is one widefield plane per section (`../data/README.md`, 17 sections).

## Where things are

| what | where |
|---|---|
| the data: Drive root, files, checksums | [`../data/README.md`](../data/README.md) |
| the reader (slideio + a numpy ETS parser, cross-checked) | [`../py/read_vsi.py`](../py/read_vsi.py) |
| what the first image is and what it supports | [`DATA-REVIEW.md`](DATA-REVIEW.md) |
| the six papers, digested | [`literature/README.md`](literature/README.md) |
| what the papers mean for us | [`literature/SYNTHESIS.md`](literature/SYNTHESIS.md) |
| the algorithm, iteration by iteration | [`ALGORITHM.md`](ALGORITHM.md) |
| tagging outlines, morphology, CD68: research | [`research/`](research/) |

## What we know

- The data is Olympus cellSens `.vsi` + `.ets`, read reliably. The first file is **one widefield
  focal plane** at 20×/0.7, 0.338 µm/px, with DAPI / Iba1 / CD68. It is not 3D.
- A single plane supports cell count and per-cell CD68. Soma size and coarse state hold only for
  in-focus cells. Process counts and branching are measured in the plane, so a process leaving it is cut short:
  they are the plane's, not the cell's (`research/morphology.md` §4.3). Volume needs a z-stack.
- How the field tags outlines, measures processes and sets CD68 against Iba1: `research/tagging.md`,
  `research/morphology.md`, `research/cd68.md` (literature passes of 2026-12-12, each with its sources and gaps).
- No published pipeline in the set separates touching cells, so finding *every* cell is new work.

## Open questions for the owner

1. Is a z-stack (or an extended-focus image) available for these sections, or was this file one
   plane on purpose? The answer decides whether processes and volume are in scope.
2. Section thickness, the hippocampal subfield of this field, and the animal model and conditions.
3. ~~Are the CD68-bright, Iba1-low objects in the top band real (macrophages) or background?~~ Answered by the owner
   on 2026-12-08: they do not count as microglia, and neither does the ~20 µm bright Iba1 blob in section 118-6
   (the detector marks it twice; reviewers reject both marks).
4. Is lipofuscin (age autofluorescence) expected in these animals? It would show in CD68's channel as puncta in
   and out of cells and inflate both sides of the ratio (`research/cd68.md` §5).

## Next

Tag outlined ground truth on a few sections with the page's tools, then score the outlines (`scorer.py`'s IoU) and
tune the foreground levels against it. Known weakness to measure first: outlines run fat by the blur halo and can
take in a neighbour's crossing process (M2).
