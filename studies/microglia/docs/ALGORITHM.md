# The Microglia Finder's algorithm — iteration notes

One numbered note per accepted change (tag `M`), each with what was wrong, what changed, the metric delta and what
was tried and set aside. The code: [`../algorithm/`](../algorithm/); the scorer: [`../scorer.py`](../scorer.py).

## M1 — the first version: soma blobs on Iba1 (2026-12-08)

**Why.** The owner asked for "the initial algorithm for detection" on the page, a quick first version. There is no
ground truth yet, so nothing below is scored: every count is a proxy, and precision and recall stay unknown (null in
[`../web/algorithm_metrics.json`](../web/algorithm_metrics.json)).

**What it does** ([`../algorithm/somata.py`](../algorithm/somata.py)), on the Iba1 channel (the file's second, by
place) of one plane, every size in µm from the `.vsi`'s own pixel size:

1. A difference of Gaussians at a soma's scale, σ 2.0 µm minus σ 4.7 µm: a round blob a few µm across stays, thin
   processes (≈ 2 µm wide) and the haze cancel. Start: the detector of [`DATA-REVIEW.md`](DATA-REVIEW.md) §4.
2. Its local maxima standing `level` robust sigmas (1.4826 × MAD) above the response's median, each one cell; two
   peaks nearer than 4 µm (about a soma radius) are one.
3. Each cell's radius: the area around its peak above half its height over a 12 µm background, smoothed at 0.7 µm,
   as a disc; left unmeasured (no `r`) where that area runs out of an 8 µm window, so a process or a haze patch is
   not given a radius.
4. Cells inside the image's damaged areas are left out (since M3, no pixel of them is read).

The two versions differ only in `level`: `blobs` at 6σ, `bright` at 8σ, the default (the owner chose 8σ on 2026-12-08: fewer candidates, mostly sharp somata). DATA-REVIEW found ≥ 8σ marks
almost all on somata and about half of the 6–8σ marks too, by eye, on one image; 6σ was chosen as the default to
favour recall while a person reviews every cell.

**Constants and what they rest on.** The σ pair, the 4 µm separation, the 8 µm window and 12 µm background are
[scale]: priors of microglia somata at 20×/0.7 widefield (a 6.8 µm median half-maximum soma diameter, DATA-REVIEW),
not of the pixels. They are the first thing to revisit on a z-projection, another objective or another species. The
6σ and 8σ levels are relative to each image's own spread of the response, which mixes noise with process texture.

**Runs** (plain Python, this container, 17 sections of `Data/Folder_20250728/`; seconds for the finder alone, reading
the pair takes 0.03 s): `blobs` 202–271 cells per section (median 235), 1.7–2.2 s; `bright` 139–213 (median 178),
1.7–2.2 s; in the page's Pyodide under Node, one section, 4–6 s, the same cells. A median measured soma diameter of
6.2–6.9 µm per section agrees with DATA-REVIEW's 6.8 µm. ~15% of cells carry no radius.

**Where it fails, by eye** on renders of three sections (not committed; they show the owner's data):

- A large bright Iba1 blob (≈ 20 µm, 118-6) is marked twice: its plateau holds two peaks further apart than the
  4 µm separation. Touching cells in a clump are the opposite case; one rule cannot tell them apart without ground
  truth.
- Dim, out-of-focus somata and elongated cells along tracts are missed, more of them by `bright`; CD68-bright
  objects with little Iba1 are not marked (by design: the finder reads Iba1 alone).
- Where the image's texture is sparse and clean, a noise-relative level lets process ends through: the synthetic
  test images showed it with processes that ended abruptly; real processes fade, and the drawn ones now do too.
- Tissue tears (116-1) and the tissue edge (118-6) raised no false marks in the renders looked at.

**Tried and set aside.**

- A plain local-maximum finder on the smoothed Iba1: not built. The difference of Gaussians is the naive baseline
  here, since the haze varies across the field (DATA-REVIEW: corners at 0.86 of the centre) and a plain maximum
  would follow it.
- A DAPI-nucleus gate (68% of ≥8σ peaks have one, against 15% at random, DATA-REVIEW): not added. Out-of-focus
  somata may lack an in-plane nucleus, and without ground truth its gain cannot be measured.
- A compactness filter (drop cells with no measured radius): not added, for the same reason; the 15% includes real
  cells (the large blob, cells beside a bright neighbour).
- Merging peaks that share one half-height region: not added; it would fix the large blob and merge touching cells.

**Next, once there is ground truth:** score both versions (`python3 lab/run.py microglia`), then the three set-aside
ideas above each as a switch, and a level sweep around 6σ.

## M2 — cells as outlines: DAPI-gated somata, per-cell outlines, morphology and CD68 (2026-12-12)

**Why.** The owner reset the study's goals: a cell is its whole outline around a DAPI nucleus, its morphology
(processes, concentric circles and a better measure) and the CD68 inside the cells against outside are the results.
M1 found somata only. Still no ground truth: nothing below is scored, every number is a proxy.

**What changed** ([`../algorithm/outlines.py`](../algorithm/outlines.py), [`morphology.py`](../algorithm/morphology.py),
[`cd68.py`](../algorithm/cd68.py)), every size in µm:

1. Somata as M1, then the **DAPI gate** M1 set aside, now the owner's requirement: a soma keeps its cell only with a
   DAPI peak 4 robust σ over its 15 µm background within 3 µm of its centre (3σ passed 32% of random spots on 112-3;
   4σ passes 84% of somata against 23% of random spots).
2. **Iba1 foreground**: a 0.5 µm blur over a 15 µm background, in robust σ of its lower half; hysteresis 2σ / 5σ,
   joined by a Hessian ridge term (scales 0.6 and 1.0 µm, 2.5σ) so a thin dim process stays joined; 8-connected.
3. **Split between cells**: a grow from each cell's soma disc down the foreground in levels (8, 5, 3, 1.5, 0 σ), a
   component touching one cell taken whole, a contested one shared by dilation; each cell kept within 40 µm of its
   soma, the piece joined to it, holes filled.
4. **Morphology** of each outline: the soma at half the Iba1 maximum; the body as the outline opened by a 1.6 µm
   disc with the soma; a Zhang–Suen skeleton, its tips and junctions by crossing number and its length; the classic
   Sholl round the nucleus (1 µm circles from 1 µm past the body, each crossing run counted once, Fiji's rule); and
   **path-distance shells**: the branches met at each 1 µm of path from the body's edge (Dijkstra on the outline),
   the measure proposed in [`research/morphology.md`](research/morphology.md) §3.3 [hypothesis]; hull, solidity, span.
5. **CD68 puncta**: CD68 over a 10 µm median background by 5 robust σ, components of 0.3 µm² or more. The finder
   hands the page the puncta and the Iba1 foreground; the page tallies them over the region (`web/model/cd68.js`).

**Runs** (`bright`, plain Python, this container, 17 sections; outlines and measures included):
80–188 cells per section (median 137; M1's `bright` had 139–213, the DAPI gate dropping the rest), 7.9–10.7 s
per section. Per-section medians of the per-cell measures, range over the sections (median): cell area 200–326 µm²
(245), soma 30–37 µm² (32), primary processes 4–5 (5), tips 3–7 (6), skeleton length 21–58 µm (41), Sholl maximum
5–6 (6), path-shell maximum 4–6 (5), CD68 over 5–14% of a cell's area (11%). Pyodide timing not yet measured on a
section; the outline stage is most of the time.

On 112-3 the page shows 46% of the CD68 area inside the cells. **Indicative only**: the outlines run fat by the blur
halo (see below), which puts CD68 at a cell's rim inside it; the median cell holds CD68 over 10% of its area.

**Where it fails, by eye** (renders of 112-3, not committed):

- Outlines run 1–2 px fat on the soma and thick processes (the 0.5 µm blur's halo at the 2σ low level).
- A neighbour's process crossing a cell can be taken in when it touches the cell first (c24 on 112-3, an arch).
- A process leaving the plane ends there; its tips and the Sholl reach are the plane's, not the cell's.
- Large CD68-bright, Iba1-dim objects (macrophage-like) have no nucleus-gated soma and fall in U or O.

**Tried and set aside.**

- `scipy.ndimage.watershed_ift` for the split: it floods past barrier pixels (a 65535 wall did not stop label 2 in
  a 1-D test), so cells leaked across the background; replaced by the level-ordered grow.
- 4-connectivity: broke diagonal process links into separate pieces.
- The DoG soma's half-height disc as the soma: inflated by the blur halo (median 140 µm²); the Iba1 half maximum
  gives 34 µm², and rooting the processes at the opened body (not the soma alone) moved the median primary count
  from 1 to 5.
- Thresholding the foreground on raw Iba1: the haze varies across the field; the background-subtracted level does not.

**Next, once outlines are tagged:** the outline IoU per version (`scorer.py`), then the low level and the blur
against it; the Sholl and shell profiles against the tagged outlines' own.

## M3 — no pixel of a damaged area is read (2026-12-24)

**What was wrong.** Cells inside a damaged area were left out, but its pixels still set the plane's noise and haze, so
what a fold or a tear held changed the cells found elsewhere (missingbulb/RaunTruth#1773, decided by the owner on
2026-12-22).

**What changed** ([`../algorithm/undamaged.py`](../algorithm/undamaged.py)). The damaged pixels of every plane are put
at the median of the others before any step, and every median and spread of a whole plane is taken of the others alone:
the blob response, the haze and ridge noise, the DAPI gate and the CD68 noise.

**Delta** (`bright`, section 112-3, no truth, so counts only; an area over about a quarter of it marked, 95 of its 123 cells
outside). With a bright fold drawn in the area: 74 found before, 92 now. With the area's own tissue in it: 95 before,
92 now, the same 92 whatever it holds. The three let go stand far from the area: the DAPI gate's sigma is now the
remaining tissue's, and their nuclei were just over it. With nothing marked, every answer is bit-identical.
