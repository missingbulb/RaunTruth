# Tagging exact per-cell microglia borders: what the literature does, and a minimal toolset for our page

Scope: 2D widefield, one focal plane, 20x/0.7, 0.338 um/px, DAPI / Iba1 / CD68, in-browser (numpy+scipy in Pyodide, JS canvas).
Conventions: every factual claim carries a URL. `[suggestion]` marks my own proposal, not something a source states.
`[unverified]` marks a claim I could only get from a search snippet or could not open (source blocked).
Pixel conversions use our 0.338 um/px: 1 um = 2.96 px; 10 um = 29.6 px; 100 um^2 = 875 px^2.

Access notes: the 3DMorph and MotiQ papers on PMC returned a browser-check page and eneuro.org / docs.opencv.org / europepmc
returned 403. For 3DMorph I read the published source code instead; for MotiQ the project wiki. The MotiQ paper text,
OpenCV intelligent-scissors page, GrowCut paper and the protocols.io counting protocol are therefore `[unverified]` where cited.

---

## 1. How published microglia studies get per-cell masks

### 1.1 Summary table

| Tool / protocol | Data it was built on | Preprocessing | Threshold | How one cell is isolated | Touching cells / crossing processes | Manual step |
|---|---|---|---|---|---|---|
| Young & Morrison 2018 (ImageJ, AnalyzeSkeleton + FracLac) | fluorescence or DAB photomicrographs, 50-200 um sections | (DAB: FFT bandpass 3..40 px), B/C, Unsharp Mask r=3 w=0.6, Despeckle (3x3 median) | global manual Threshold (Huang suggested as less variable); then Close, Remove Outliers r=2 thr=50 | rectangle ROI of fixed size around a randomly picked cell | **by hand**: paintbrush removes adjacent cells' processes, reconnects fragmented processes, original image as reference | the whole isolation |
| Green, ... Rowe 2022 (5 ImageJ methods compared) | DAB Iba1, 40x z-stacked, 40 um sections | as above; rolling ball 50 px for % coverage | as above | same paintbrush isolation, 3 cells/image | by hand | whole isolation; "time consuming and labor intensive" |
| MicrogliaMorphology (ImageJ macro + R) | slide scanner 20x EDF (max projection) | B/C, Unsharp Mask, Despeckle; after threshold: Despeckle, dilate/close, Remove Outliers | user picks one of 16 global / 9 local methods with BioVoxxel ThresholdCheck; local radius ~100 px suggested | Analyze Particles + **area window** [min,max] picked by clicking example particles | **excluded**, not split: max area = "two obviously overlapping cells" | choosing threshold + area window only; no mask correction |
| MorphoGlia (Fiji prep + Python/Tkinter) | bright-field 40x/0.65, 2D | 8-bit, auto B/C, Unsharp Mask sigma=3 px, Despeckle | Fiji Threshold (value not reported) | every connected object in the cleaned binary | by hand | **each cell manually reconstructed** with Pencil (size 2), then Despeckle, Close, Remove Outliers |
| Kozlowski & Weimer 2012 (MATLAB) | CX3CR1-EGFP, 10 um mean projection | none stated | per-cell **iterative local threshold**, Otsu start, driven to target area 500+-100 um^2 in a 120x120 um window | connected pixels above threshold around a regional-max seed | **excluded**: mask touching window edge, or containing >1 soma | none |
| Clarke ... 2021 "Inflammation Index" (Fiji + R) | in vivo 2-photon, 10 um mean projections | frame cleaning / registration | same iterative threshold, target 200-800 um^2 (300-400 used) | seed = Find Maxima point, user approves/edits | excluded on visual inspection | user approves every seed and **every mask**; draws soma if auto-soma fails |
| Heindl et al. 2018 MMQT (MATLAB, 3D) | confocal 40x/1.3 oil, 0.2 um px, 0.4 um z, Iba1 + DAPI | Gaussian SD 0.3 um | per image/channel from edge intensities | one soma per cell; skeleton node -> nearest soma | **split** by shortest skeleton path to a soma; excluded if connected and soma centroids < 15 um apart | none |
| 3DMorph (MATLAB, 3D) | confocal / 2-photon stacks | none | Otsu per slice x user "adjust" factor (GUI) | connected components (26-conn) after `bwareaopen(noise)` | **split** components larger than a user cell-size cutoff by Gaussian mixture; k = number of blobs surviving a strong erosion | user sets threshold, noise, max/min cell size in GUIs |
| MotiQ (ImageJ plugins) | 2D/3D/time-lapse | optional 0.5x downscale, 8-bit, Gaussian 2 px | global auto-threshold; Huang recommended in the wiki example; Li/Otsu lost processes | user crops each cell with MotiQ Cropper; analyzer drops small particles | by cropping; wiki has a page on manually editing the segmented image | crop every cell; optional manual edit |
| SNT (Fiji) | any | optional Tubeness | none (path search) | user traces each process: click-click A* | by construction | every path; "Fill Out" grows a mask from the paths |
| Imaris Surfaces / Filament Tracer | confocal stacks | - | interactive surface threshold; seed thresholds from soma and distal-process diameters | surface object per cell | manual surface cut/merge | surface threshold + per-cell curation |
| CellProfiler IdentifySecondaryObjects | generic 2D | - | global/adaptive threshold of the cell stain | nucleus = seed, cell = propagation | boundary by distance + intensity (lambda = 0.05) | none |
| micro-SAM / Cellpose / StarDist | generic | - | learned | learned / click prompts | learned | click prompts; weak on filaments |

### 1.2 Per-tool detail

**Young & Morrison 2018 (JoVE 57648)** - the protocol most 2D papers cite.
Binary conversion: brightness/contrast pushed "up to the edges of the histogram but no further"; Unsharp Mask radius 3 px, mask weight
0.6; Despeckle (3x3 median); Threshold; Close ("connects two dark pixels if they are separated by up to 2 pixels"); Remove Outliers
radius 2, threshold 50; Skeletonize. Single-cell (FracLac) branch: a fixed-size rectangle ROI ("large enough to capture the entire
cell", same for the whole dataset), then on the binary image the **paintbrush** is used to remove adjacent processes, connect
fragmented processes and isolate the target cell, "using the matching photomicrograph as a reference"; then Binary > Outline.
They note that converting to 8-bit "may distort the data collection", that inter-user variability is significant, and that one
trained user per dataset is advisable. Sections should be 50-200 um.
https://pmc.ncbi.nlm.nih.gov/articles/PMC6103256

**Green, Murphy, Rowe et al. 2022** compared five ImageJ methods on identical photomicrographs (669 microglia, 225 images).
Single-cell methods use the same paintbrush isolation ("The paintbrush tool was used to remove any fragments that were not attached
to the cell", reconnect branches against the original). Findings that matter to us: (a) whole-image averages lost 67-93 % of the
effect size versus single-cell measures ("averaging/aggregating causes a substantial loss of information"); (b) single-cell skeleton
analysis was the most sensitive but "time consuming and labor intensive"; (c) thresholding to remove background can trim branches,
so preprocessing choices change results; (d) % coverage used rolling-ball background subtraction radius 50 px.
https://pmc.ncbi.nlm.nih.gov/articles/PMC9616881

**MicrogliaMorphology / MicrogliaMorphologyR (Kim, Pavlidis, Vogel Ciernia 2024)**. Input: 2D only (EDF or single plane; FracLac
is 2D). Step 1: BioVoxxel ThresholdCheck over 16 auto and 9 auto-local methods; "A radius of 100 will typically work well for auto
local thresholding microglia images"; goal stated as "as many branches as possible that are connected to cell bodies, while
minimizing overlap between cells". Single-cell area window is chosen by example: min = a particle "almost as big as a single-cell,
but not a single cell", max = a particle that is two obviously overlapping cells. Step 2 follows the JoVE recipe (B/C, unsharp,
despeckle, threshold, despeckle, dilate/connect, remove outliers). Overlapping cells are dropped by the area filter, never split;
there is no mask correction step and no use of DAPI in segmentation. They report raw skeleton values drop substantially from 3D to
2D while relative group differences are largely preserved. 27 features per cell.
https://pmc.ncbi.nlm.nih.gov/articles/PMC11289588 , https://github.com/ciernialab/MicrogliaMorphology

**MorphoGlia (Maya-Arteaga et al. 2024)**. Despite the "interactive" label, the per-cell mask is manual: after unsharp
(sigma 3 px), despeckle and threshold, each Iba1+ cell is "manually reconstruct[ed]" with the Pencil tool (size 2.0), then
despeckle / close / remove outliers. Limitation stated: requires "manually connecting certain branches for optimal segmentation";
2D "may hide some microglial processes". 32 features incl. Sholl.
https://www.ncbi.nlm.nih.gov/pmc/articles/PMC11653188/

**Kozlowski & Weimer 2012** - the canonical *per-cell local threshold*. (1) Seeds: regional maxima objects > 50 um^2.
(2) In a 120x120 um window around each seed: start at Otsu of the window; mask = connected pixels above threshold; if area is
outside 500+-100 um^2 the threshold moves in proportion to the area error; stop when in range or when the area has not changed
for > 2 iterations. Starting at Otsu/2 or Otsux2 changed final size by 8.1 % on average. (3) Reject if the mask touches the window
edge; reject if it contains more than one soma (soma = contiguous area > 16.7 um^2 with values 50 % above the final threshold);
**reject if it contains no soma** ("likely belongs to a microglia above or below the imaged volume"). Too large a target merges
touching neighbours; ramified cells touch more and are therefore lost more often. 70-100 % of manually identified cells recovered.
https://pmc.ncbi.nlm.nih.gov/articles/PMC3294422
In our pixels: window 355 px, target 4380 px^2, soma > 146 px^2.

**Clarke et al. 2021 (Inflammation Index, Fiji)** - the semi-automatic version of the above and the closest published analogue
of a "tagging UI": Find Maxima proposes seeds -> **user approves/edits each seed** -> iterative threshold to a target mask size
(200-800 um^2 tried, 300-400 chosen) in a 120x120 um ROI -> mask rejected if within 5 um of the ROI edge -> **user visually approves
every mask**, masks containing neighbours' processes are excluded -> auto soma (Otsu, > 20 um^2, circularity > 0.6) or user draws
it. They state results depend on the chosen mask size, which "is likely to differ across set-ups and experiments".
https://pmc.ncbi.nlm.nih.gov/articles/PMC8354754

**Heindl et al. 2018 (MMQT)** - the best published rule for *splitting* touching cells. Iba1 and DAPI are thresholded
separately (per image, from edge intensities); small clusters removed, holes filled; a distance map of the mask is watershedded
into segments whose centroids become skeleton nodes; one soma per cell; **each node is assigned to the soma with the shortest
skeleton path**. Cells are excluded if they touch the stack border with soma < 15 um (XY) from it, or if two connected cells
have soma centroids < 15 um apart. About 1 % of detected "cells" (4/417) were bare nuclei of other cell types. Manual analysis
cost 4-5 min hands-on per cell.
https://pmc.ncbi.nlm.nih.gov/articles/PMC5917008 , code https://github.com/isdneuroimaging/mmqt

**3DMorph (York et al. 2018)** - from the published script: threshold = `graythresh` (Otsu) per slice multiplied by a user
`adjust` factor chosen in a GUI (the code comment says an adaptive threshold was tried and "did not produce better images");
`bwareaopen` removes objects below a user noise size; any connected component larger than the user's `CellSizeCutoff` is split:
erode with `strel('diamond',6)`, drop residues smaller than `CellSizeCutoff/50`, count the surviving blobs as "nuclei" (forced to
>= 2), and cluster the component's voxel coordinates with `fitgmdist(points, nuc, 'replicates', 3)`. Options remove cells below a
small-cell cutoff and cells touching the XY border (`bwclearborder`). Note the "nuclei" are erosion residues of the *Iba1* mask,
not a DAPI channel, and the split is purely geometric (coordinates only, no intensity), so the cut between two cells is a
Gaussian-cluster boundary, not a process boundary.
https://raw.githubusercontent.com/ElisaYork/3DMorph/master/Script_3DMorph.m , https://github.com/ElisaYork/3DMorph
(paper: https://pmc.ncbi.nlm.nih.gov/articles/PMC6325541 - text not retrievable here, `[unverified]` beyond the code.)

**MotiQ (Hansen et al. 2022)**. Three plugins: Cropper (user selects single cells), Thresholder, 2D/3D Analyzer `[unverified:
paper text blocked; from search summary of https://pmc.ncbi.nlm.nih.gov/articles/PMC9582802]`. From the wiki: try Huang first
on the full-size image ("seems to detect all processes"); Li and Otsu "missed parts of the processes"; MinError detected too
much; if that fails downscale 0.5x, then 8-bit with min/max display range, then Gaussian blur 2 px. Small false-positive islands
(1-10 px) are tolerated because the analyzer has a minimum particle area; extra foreground next to cells is tolerated because it
connects thin processes. One setting for the whole dataset. A wiki page covers manually editing the segmented image.
https://github.com/hansenjn/MotiQ/wiki/Find-MotiQ-Thresholder-Settings , https://github.com/hansenjn/MotiQ/wiki

**SNT (Fiji)**. Semi-automatic tracing: click a start point, click a later point on the same process, an A* search proposes
the path (cyan), confirm with Y / reject with N, F finishes the path, Z undoes the last segment; cursor auto-snapping (S) snaps
to the brightest pixel in a configurable neighbourhood; Alt+Shift-click forks a branch. "Fill Out" then grows a region from the
traced paths up to a user distance threshold in "likelihood distance", exportable as binary mask / grayscale / labels / annotated
distance map. Gives Sholl-ready trees directly, but costs many clicks per cell.
https://imagej.net/plugins/snt/walkthroughs , https://imagej.net/imagej-wiki-static/SNT:_Step-By-Step_Instructions

**Imaris**. Surfaces are thresholded interactively per channel; the mask function removes fluorescence outside the microglia
surface and the remaining (engulfed / CD68) signal is rendered as its own surface and divided by microglial volume; Filament
Tracer seeds are set from soma diameter and distal process diameter. All 3D confocal, commercial.
https://imaris.oxinst.com/learning/view/article/researchers-take-a-3d-look-at-how-neuronal-debris-is-cleared-after-cns-injury ,
https://pmc.ncbi.nlm.nih.gov/articles/PMC8692908/figure/F5 , https://pmc.ncbi.nlm.nih.gov/articles/PMC10497209/figure/F7

**CellProfiler IdentifySecondaryObjects** (nucleus-seeded cell masks). Default "Propagation": each primary object (nucleus) is
the seed of exactly one secondary object, limited to the thresholded foreground of the cell stain; labels propagate "by the
shortest path to an adjacent primary object", where the step cost is the sum of absolute differences in a 3x3 neighbourhood
combined with lambda as `sqrt(differences^2 + lambda^2)`; lambda default 0.05; lambda = 0 ignores distance, lambda >> 1 ignores
intensity. Alternatives: Watershed-Gradient (Sobel image), Watershed-Image (inverted intensity; "works best when there is a
saddle of relatively low intensity at the cell-cell boundary"), Distance-N/B (plain expansion). Options: fill holes (default on),
discard objects touching the border. A workshop note adds that watershed "can expand into neighboring cells" and that the method
assumes one nucleus per cell in the same plane.
https://raw.githubusercontent.com/CellProfiler/CellProfiler/v4.2.6/cellprofiler/modules/identifysecondaryobjects.py ,
https://dbi-infra.github.io/2026-02-05-DCI-CellProfiler/detecting-cells.html

**QuPath**. Built-in cell detection finds nuclei and can expand them by a distance to approximate the cell
(https://qupath.readthedocs.io/en/0.5/docs/deep/stardist.html); a Bio-protocol microglia/pericyte counting pipeline uses DAPI
nuclei as the anchor and classifies by fluorescence threshold, with manual counts on sample regions to tune it
(https://bio-protocol.org/e4459?source=PMC). I found no QuPath pipeline that outlines ramified processes per cell; expansion by
a fixed distance cannot follow them. Its manual tools (wand, brush) are covered in section 2.

**ilastik / Labkit pixel classification**. Random-forest pixel classifiers trained from a few scribbles per class
(Labkit: https://www.doi.org/10.3389/fcomp.2022.777728; ACCT uses Trainable Weka for Iba1 counting and morphology:
https://pmc.ncbi.nlm.nih.gov/articles/PMC10202925). They give a *semantic* Iba1 mask; they do not say which cell a pixel belongs
to, so the per-cell problem (touching cells, crossing processes) is unchanged.

**Cellpose / StarDist / SAM**. StarDist represents objects as star-convex polygons
(https://pmc.ncbi.nlm.nih.gov/articles/PMC10280360/table/nlad040-T2), which cannot represent a ramified outline `[suggestion:
that inference is mine]`. micro-SAM's own FAQ says its models "do not work well for very small or fine-grained objects (e.g.
filaments)" (https://computational-cell-analytics.github.io/micro-sam/micro_sam.html). A 2025 preprint on microglia states
existing models "frequently fail to accurately capture both soma and intricate branches" and needed ~41k annotated cells and a
two-stage soma-then-branches design (https://arxiv.org/html/2507.22635v1). All need model weights and a runtime we do not have
in Pyodide.

### 1.3 What the literature converges on

1. Per-cell masks of ramified microglia in 2D are, in practice, **threshold + human clean-up** (Young & Morrison; Green 2022;
   MorphoGlia; Clarke 2021). No widely used 2D tool splits touching cells automatically; they *exclude* them (MicrogliaMorphology
   area window; Kozlowski; Clarke).
2. The two manual operations everybody performs are **remove a neighbour's process** and **reconnect a fragmented process**
   (Young & Morrison; Green 2022; MorphoGlia).
3. The two automatic ideas worth borrowing are the **per-cell local threshold** in a ~120 um window (Kozlowski; Clarke) and
   **assign every piece to the soma with the shortest path** (Heindl; CellProfiler propagation).
4. Thresholds that keep fine processes are the permissive ones (Huang in MotiQ; Otsu x adjust in 3DMorph), and every pipeline
   that uses them needs a small-particle filter afterwards.
5. A cell without a soma in the imaged volume is discarded for morphology (Kozlowski), as are border-touching cells (Kozlowski,
   Clarke, Heindl, 3DMorph).

---

## 2. Interactive techniques that fit a per-cell exact-border task

| Technique | Where it exists | What makes it fast | Fit for thin processes on haze |
|---|---|---|---|
| Magic wand, fixed tolerance | ImageJ Wand: contiguous pixels within clicked value +- tolerance; 4-/8-connected modes; Shift-click adds, Alt-click subtracts; "may not reliably trace ... one pixel wide lines, unless they are thresholded" (https://imagej.net/ij/docs/guide/146-19.html) | one click | poor as-is: tolerance is relative to the *clicked* pixel, so soma click and process click behave differently |
| Wand as a growing brush | QuPath Wand: spreads into a larger circle "only for so long as the pixels have intensities similar to the one that was clicked on"; size adapts to zoom; with low contrast it can "appear to go out of control" and the docs say to fall back to the Brush; sensitivity and a Gaussian sigma are preferences (https://qupath.readthedocs.io/en/0.6/docs/starting/annotating.html , https://qupath.github.io/javadoc/docs/qupath/process/gui/WandToolEventHandler.html) | drag along a structure; radius = zoom | medium; leak is bounded by the brush radius |
| Brush / eraser | QuPath: Alt = subtract, brush size follows magnification, refines ROIs made by other tools (same page). napari labels: brush 1-40 px, `[` `]` resize, fill bucket with "contiguous", "preserve labels" (`b`) protects other labels, `m` = new label, picker, undo up to 100 steps (https://napari.org/stable/howtos/layers/labels.html). ImageJ brush: Shift adds, Alt subtracts | zoom-scaled size; one modifier key for erase; other cells locked | exact but slow alone (1.9 um processes = ~6 px wide) |
| Seeded watershed with object / background scribbles | ilastik Carving: brush object and background seeds on a boundary map, "Segment"; background seeds have priority (BG priority ~0.95; "no bias below" 64 on 0-255); saving an object clears the markers for the next one; a precomputed supervoxel graph makes each re-segmentation fast (https://www.ilastik.org/documentation/carving/carving) | heavy work is precomputed once; each correction is a scribble | good idea; built for boundary-defined (EM) objects rather than bright-on-dark filaments |
| Nucleus-seeded propagation / marker watershed | CellProfiler propagation (section 1.2); scikit-image `watershed(image, markers, mask, compactness)` uses a priority queue, ties broken toward the closest marker (https://scikit-image.org/docs/stable/api/skimage.segmentation.html) | zero clicks when seeds are right | good for *partitioning* a foreground among cells |
| Random walker | scikit-image `random_walker`: unlabeled pixels take the label of the marker most likely to diffuse to them first; `beta` penalises crossing gradients (same page; Grady 2006) | few scribbles | needs a sparse linear solve per update; too slow/heavy for live use on 4 MP in Pyodide `[suggestion]` |
| GrowCut (cellular automaton from seeds) | Vezhnevets & Konouchine 2005 (https://www.graphicon.ru/html/2005/proceedings/papers/VezhntvetsKonushin.pdf `[unverified: snippet only]`) | trivial to code | many iterations; same answer as a seeded flood for our purpose `[suggestion]` |
| Livewire / intelligent scissors | CVAT OpenCV tool: click a point on the boundary, a line tracing the boundary is created between points; runs in the browser (https://docs.cvat.ai/docs/manual/advanced/ai-tools) | boundary snaps between clicks | poor for *outlines* of ramified cells (the outline is 10x longer than the skeleton); good for tracing a process *centre line* (SNT does exactly that) |
| Click prompts (SAM) | micro-SAM: green = positive, red = negative points, `T` toggles, `S` segments, `C` commits; boxes, scribbles; embeddings precomputed once (https://computational-cell-analytics.github.io/micro-sam/micro_sam.html). CVAT: left click positive, right click negative (docs above) | precomputed embedding -> each click is instant | UI pattern is excellent; the model is unavailable to us and weak on filaments |
| Split line | used as "background seed" in Carving; as paintbrush stroke in Young & Morrison | one stroke | essential |
| Lasso add / subtract | ImageJ freehand + Shift/Alt; napari polygon tool | - | useful only gated by a threshold |

UI patterns worth copying `[suggestion, each pattern taken from the cited tool]`:

- **Precompute once, then every interaction is a lookup** (Carving supervoxel graph; micro-SAM embeddings). For us: per cell,
  one flood produces a map from which any slider position is a single comparison (section 4, tool 1).
- **Positive / negative clicks with left / right button and an immediate result** (CVAT, micro-SAM).
- **Commit and lock**: committing a cell clears the working prompts and protects it from later edits (Carving "Save As" clears
  markers; napari "preserve labels"; QuPath lock).
- **One modifier flips add to subtract** (Alt in QuPath and ImageJ).
- **Tool size follows zoom** (QuPath brush and wand), so no size control is needed.
- **Approve-or-fix queue**: propose, user approves each seed and each mask (Clarke 2021).

---

## 3. DAPI: defining and seeding a cell

What sources state:

- Heindl segments Iba1 and DAPI separately and defines one soma per cell; bare nuclei of other populations still slipped through
  as "cells" in ~1 % of detections (https://pmc.ncbi.nlm.nih.gov/articles/PMC5917008).
- Kozlowski (no DAPI) uses an *Iba1-side* soma test instead: a contiguous area > 16.7 um^2 that is 50 % brighter than the cell's
  threshold; zero somas -> discard as a fragment of a cell above/below; more than one -> discard as unresolved pair
  (https://pmc.ncbi.nlm.nih.gov/articles/PMC3294422).
- Clarke's auto-soma: Otsu inside the cell, > 20 um^2, circularity > 0.6, else drawn by hand
  (https://pmc.ncbi.nlm.nih.gov/articles/PMC8354754).
- CellProfiler/QuPath-style pipelines assume one nucleus per cell in the same plane and grow the cell from it
  (https://dbi-infra.github.io/2026-02-05-DCI-CellProfiler/detecting-cells.html , https://bio-protocol.org/e4459?source=PMC).
- Sholl protocols centre the shells on the soma centroid and avoid incomplete cells or cells with processes on the field margin
  (https://protocolexchange.researchsquare.com/article/nprot-3377/v1 `[unverified: snippet]`).
- I found **no source that states an explicit "DAPI nucleus must be in the focal plane" inclusion rule** for Iba1 morphology; the
  rule our study uses ("an Iba1 region with a DAPI nucleus at its centre") is therefore our definition, and its numeric criteria
  below are proposals.

Proposed criteria `[suggestion]`:

1. Candidate nuclei: threshold DAPI after local background subtraction; split clumps by distance-transform watershed (the
   hippocampal pyramidal and granule layers are wall-to-wall neuronal nuclei, so most DAPI objects are *not* microglia).
2. A nucleus seeds a microglia only if it sits in an Iba1 soma: (a) the Iba1 contrast averaged over the nucleus dilated by ~1 um
   (3 px) is above the soma level - reuse Kozlowski's idea, i.e. clearly above the process threshold, not merely above
   background; (b) that Iba1-high region is a compact blob of soma size (> ~17-20 um^2 = 150-175 px^2) overlapping most of the
   nucleus, not a process merely crossing over a neuronal nucleus. Rule (b) is what guards against the Heindl "bare nucleus"
   error and against a process passing over the pyramidal layer.
3. In-focus test for the nucleus: DAPI edge sharpness (e.g. gradient magnitude at the nucleus rim relative to its mean) - an
   out-of-focus nucleus is a broad dim disc. Keep this as a displayed number the tagger can overrule, not a hard gate, until it
   has been checked against the owner's tags.
4. Always show the proposed seeds and let the tagger add (click) or remove (right-click) one; Clarke's approve/edit step.

Iba1 fragments with no nucleus in plane `[suggestion]`:

- For **morphology**: do not make them cells (Kozlowski's no-soma rule). They are parts of cells whose soma is above/below the
  plane; any Sholl or branch count on them is meaningless.
- For **CD68 inside vs outside microglia**: they *are* microglia. If only nucleated cells form the "inside" mask, CD68 in orphan
  processes is booked as "outside microglia" and inflates it. Keep a second label class, "Iba1 without nucleus", produced by the
  same threshold, tagged in bulk (not outlined one by one), and report CD68 in three bins: in tagged cells / in orphan Iba1 /
  outside Iba1.
- Give each tagged cell status flags instead of deleting it: `touches-border`, `merged-unresolved`, `out-of-focus`. These are the
  exclusion classes the literature uses (border: Kozlowski, Clarke, Heindl, 3DMorph; unresolved pairs: Kozlowski, Heindl), and
  flags let the morphology analysis and the CD68 analysis choose different subsets.

---

## 4. Recommended minimal toolset `[suggestion - all of section 4]`

Ranking is by how much tagging time each removes. Tools 1-3 are the core; 4-5 are additions if 1-3 prove insufficient.

### 4.0 Shared precomputation (once per image, Pyodide)

```
s   = gaussian_filter(iba1.astype(float32), 1.0)              # ~0.34 um; process FWHM is ~5.6 px, so this costs no detail
bg  = local background: grey_opening (or minimum_filter then maximum_filter) with a footprint wider than a soma
      (>= 61 px = ~20 um), computed on a 4x-downsampled copy, Gaussian-smoothed, upsampled
c   = s - bg                                                    # contrast in counts
sn  = noise SD: 1.4826 * MAD of (iba1 - gaussian_filter(iba1, 1)) over the image, rescaled for the s smoothing
z   = c / sn                                                    # contrast in noise units; the slider works in z
```

Why: our pedestal (800-1000) is as large as the process signal (~1000), so any rule on raw counts is a rule about haze. All
published 2D recipes remove low-frequency background first (rolling ball 50 px in Green 2022; unsharp mask in Young & Morrison,
MicrogliaMorphology, MorphoGlia), and local thresholds are computed in ~100 px neighbourhoods (MicrogliaMorphology) or 120 um
windows (Kozlowski). Scale-dependent constants here: the 61 px footprint and the 1 px sigma - both tied to 0.338 um/px and to be
derived from um in code.

### 4.1 Tool 1 - "Grow from nucleus" with a live threshold slider (ranked 1)

Interaction: the DAPI seeds are proposed; selecting a seed (or clicking a soma) grows the cell instantly; a slider (or mouse
wheel) moves the threshold and the outline follows with no recomputation; Enter commits and locks the cell.

Algorithm - *bottleneck (widest-path) flood*, competitive among all seeds:

```
For every seed k (nucleus mask pixels), push its pixels on a max-heap with key z[p]; conn[p] = z[p]; owner[p] = k; glen[p] = 0.
Pop the pixel p with the largest conn; for each 8-neighbour q not yet finalised:
    cand = min(conn[p], z[q])
    if cand > conn[q]  (tie: smaller glen wins):  conn[q] = cand; owner[q] = owner[p]; glen[q] = glen[p] + step; push q
Stop expanding below a floor (e.g. z < 2) or outside the work window.
```

Result: `conn[q]` = the highest threshold at which q is still connected to its seed; `owner[q]` = which nucleus reaches it
first. The mask of cell k at slider value t is simply `(owner == k) & (conn >= t)` - a single comparison per pixel, hence live.
This is a marker-controlled watershed on `-z` with the flood level recorded, i.e. the scikit-image priority-queue watershed
(https://scikit-image.org/docs/stable/api/skimage.segmentation.html) plus one extra array; it reproduces Kozlowski's "connected
pixels above a per-cell threshold" for every threshold at once, and Heindl's / CellProfiler's "piece goes to the nearest soma"
through the competition and the `glen` tie-break. Cost: one heap flood over the image (4 MP: implement in JS with a typed-array
binary heap or bucket queue on quantised z; a pure-numpy version is too slow - do it per 355 px window if it must run in Pyodide).

Hysteresis is built in: the seed is the high-confidence core and the slider is the low threshold; nothing above the low
threshold is included unless it is connected to the core.

Keeping it from leaking:

1. **Competition**: all seeds flood together, so cell A cannot take pixels that B reaches at a higher level. Crucially, include
   seeds for nuclei the tagger has not selected, so untagged neighbours still defend their territory.
2. **Per-cell threshold, never global**: each cell keeps its own t (Kozlowski). Store t with the mask - it is part of the label.
3. **Leak detector from the area curve**: `A_k(t) = count(owner == k & conn >= t)` is a histogram of `conn`, free to compute.
   A leak into haze or into a seedless Iba1 fragment shows as a step in A_k as t decreases. Default t = just above the largest
   relative step; draw the curve next to the slider with steps marked. This replaces Kozlowski's fixed target area, which must
   not be copied: a target size bakes a prior about cell area into masks whose area and ramification are what we measure, and
   both Kozlowski and Clarke report results depend on it.
4. **Geodesic reach limit**: discard pixels with `glen` beyond a generous cap (the 120 um window of Kozlowski/Clarke corresponds
   to ~60 um reach = 178 px; set the cap above that and label it scale-dependent). This only stops runaway floods along haze.
5. **Floor on z**: never grow below ~3 noise SD of contrast (with noise SD 54 that is ~160 counts above local background);
   below that the outline traces noise. A process at half maximum of a ~1000-count peak sits near z ~ 9, so the useful slider
   range is roughly 3-12.

### 4.2 Tool 2 - "Cut" stroke (ranked 2)

Interaction: drag a short line across a process where two cells touch or cross; the far side leaves the current cell.

Algorithm: rasterise the stroke 2 px thick (a 1 px line leaks through 8-connectivity diagonals); set `z = -inf` on it (a
barrier); re-run the flood for the affected cells only (work window = union of their bounding boxes). The detached part is then
reached by another seed (it changes owner automatically) or by none (it becomes orphan Iba1). Barriers are stored per image and
are the equivalent of Carving's background seeds and of the paintbrush cut in Young & Morrison. Variant for a *crossing* (two
processes at different depths): two cuts, one each side of the crossing; the crossing pixels stay with whichever cell is still
connected - accept that a single 2D plane cannot represent both.

### 4.3 Tool 3 - Threshold-gated brush / eraser (ranked 3)

Interaction: paint to add, Alt-paint to remove; the brush radius is fixed on screen, so zoom sets its size in image pixels
(QuPath). "Gated" toggle: when on, the brush adds only pixels with `z >= t_brush` under it, so a sloppy stroke along a faint
process yields an exact edge; when off it is a plain brush for the cases where the signal is not there but the tagger knows the
process continues. After every stroke: keep only the connected component containing the nucleus (erased-off islands drop out
automatically - this is the "remove fragments not attached to the cell" step of Green 2022), fill holes smaller than a few
pixels, and never overwrite a committed neighbour (napari "preserve labels").

### 4.4 Tool 4 - "Bridge": click a detached process to attach it (ranked 4)

Reconnecting fragmented processes is the other universal manual step (Young & Morrison, MorphoGlia). Interaction: click on a
process fragment or tip that should belong to the current cell. Algorithm: Dijkstra from the click to the nearest pixel of the
current mask with step cost `1 / (eps + max(z, 0))` (bright path = cheap; this is the SNT click-to-click path search), limited
to a reach of ~15 um; add the path dilated to the local process half-width (~3 px), then add the clicked fragment
(`conn`-connected set at the cell's t, flooded from the click). If the gap along the path has z below the floor for more than a
few um, show the bridge dashed and require a second click to confirm - a long dark bridge is usually two different cells.

### 4.5 Tool 5 - Seed editing and cell flags (ranked 5; cheap, needed for correctness)

Left-click on a soma adds a seed (a disc of ~2 um radius if DAPI gave nothing), right-click on a seed removes it; either re-runs
the flood locally. Per-cell flags as in section 3. A "mark remaining Iba1" action labels everything above a user threshold that
no cell owns as orphan Iba1 for the CD68 analysis.

### 4.6 Not recommended

- Livewire on the *outline*: the outline of a ramified cell is far longer than its skeleton; region tools are faster.
- Random walker / graph cut: need sparse solvers or max-flow per interaction; the flood gives the same kind of answer live.
- Fixed-tolerance magic wand: relative to the clicked pixel, so behaviour changes with where on the cell the user clicks.
- Automatic splitting by geometry alone (3DMorph GMM): boundaries do not follow processes.
- Area-window exclusion of merged cells (MicrogliaMorphology): throws away exactly the dense, ramified cells; biases the sample
  (Kozlowski notes ramified cells are lost more often for this reason).

---

## 5. Pitfalls specific to widefield, single-plane, out-of-focus data

1. **Pedestal comparable to signal.** A global threshold (Otsu/Huang on the whole image) follows the haze, not the cells; haze is
   highest over dense cell layers. Work on local contrast (4.0). Sources using global thresholds worked on confocal, 2-photon,
   projections or DAB (Kozlowski, 3DMorph, MotiQ, Heindl) - not on our regime.
2. **Thresholding trims branches** (Green 2022), and a fixed absolute threshold makes bright processes wide and dim ones narrow
   or absent. The "exact border" is therefore a convention: state it (e.g. contour of local contrast at threshold t, per cell)
   and store t. Report process *width* and *area* as threshold-dependent; skeleton length and branch counts depend on it less
   `[suggestion]`.
3. **Out-of-focus cells look like broad, dim, smooth blobs** with z above the floor. Intensity alone will grow them. Options:
   show a sharpness map (e.g. Laplacian-of-Gaussian energy, which Clarke uses to rank frame blur) and flag cells whose soma is
   blurred; do not auto-reject `[suggestion]`. https://pmc.ncbi.nlm.nih.gov/articles/PMC8354754
4. **Processes leave the focal plane**: a process fades gradually rather than ending. The mask ends where z crosses t, which is a
   focus boundary, not the anatomical tip. 2D values are systematically lower than 3D ones though group differences are largely
   preserved (MicrogliaMorphology, https://pmc.ncbi.nlm.nih.gov/articles/PMC11289588); a widefield-derived optical-section
   method gave smaller area-type measures than confocal on the same kind of cells (Godeanu 2024,
   https://www.frontiersin.org/articles/10.3389/fnana.2024.1507140/full). Sholl radii beyond the in-focus reach are
   indicative only.
5. **Crossings are not resolvable in one plane.** Two processes at different depths superimpose; no intensity rule separates
   them. This is what the cut tool is for; expect it on most ramified cells in dense fields.
6. **Fragments**: in-plane pieces of cells whose soma is out of plane are numerous in a section much thicker than the depth of
   field. They must not become cells (Kozlowski) but must stay in the Iba1 mask for CD68 (section 3).
7. **CD68 inside/outside is sensitive to the mask edge.** CD68 puncta are blurred by the same PSF, so signal from a punctum
   inside a 1.9 um-wide process spills outside the mask, and haze from out-of-plane CD68 lands inside masks. Subtract the CD68
   local background before integrating; report the inside/outside ratio for the mask as tagged and for the mask dilated by ~1 um
   to show the sensitivity; never dilate the stored tag itself `[suggestion]`.
8. **Do not reduce to 8-bit or stretch contrast before tagging**: Young & Morrison warn 8-bit conversion may distort data, and
   MotiQ warns intensities are unusable afterwards. Keep uint16 -> float; apply display stretch only on the canvas.
9. **Display contrast changes what the tagger outlines.** QuPath's wand even depends on the display transform. Fix the display
   mapping per image from z (e.g. 0..15 noise SD) so two taggers see the same picture `[suggestion]`.
10. **Unsharp mask and despeckle before threshold** (the JoVE recipe) create halos and remove 1-2 px structures; at 0.338 um/px a
    1.9 um process survives a 3x3 median, but the unsharp halo shifts the half-max contour. Prefer background subtraction to
    unsharp masking when the border position matters `[suggestion]`.
11. **Scale constants**: every pixel number above (footprint 61 px, soma 150-175 px^2, reach 178 px, bridge 15 um, brush 3 px
    half-width) is derived from um at 0.338 um/px and from published values tuned on confocal / 2-photon / DAB data; treat them
    as starting points to be checked on our images, and keep them in one place expressed in um.

---

## 6. Gaps - what I looked for and did not find

- No published tool that produces exact per-cell outlines of ramified microglia from **single-plane widefield** fluorescence;
  all cited pipelines use confocal / 2-photon stacks, projections, EDF or DAB bright-field.
- No explicit published DAPI-in-plane inclusion criterion for Iba1 morphology (section 3).
- No measurement of how much a single widefield plane underestimates Sholl intersections or process length versus a z-stack of
  the same cells.
- "Glia Analysis Tool" as a named tool: not found under that name.
- Not opened (blocked): 3DMorph and MotiQ paper texts, OpenCV intelligent-scissors tutorial, GrowCut paper, the protocols.io
  microglia counting and CD68 protocols (https://www.protocols.io/view/automated-counting-of-microglia-in-mouse-brain-sli-jybncpsmf.html ,
  https://www.protocols.io/view/semi-automated-quantification-of-microglial-cd68-a-jybqcpsmx.html). These need a human or an
  unblocked environment, not a retry.
- A MATLAB method defines activated microglia as Iba1+CD68+ pixels / Iba1+ pixels with thresholds from Gaussian fits to the
  intensity histograms (https://pmc.ncbi.nlm.nih.gov/articles/PMC12017866) `[unverified: snippet]` - relevant to goal (b), not
  examined in depth here.
