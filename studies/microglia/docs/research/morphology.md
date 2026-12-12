# Microglia per-cell morphology: Sholl, skeleton, and better alternatives

Scope: 2D widefield, 20x/0.7, 0.338 um/px, one focal plane, mouse hippocampus, Iba1 + DAPI + CD68;
exact per-cell masks (soma + processes, nucleus at centre); numpy + scipy only (Pyodide).

Marking used below:
- (URL) = read from that page in this research pass (via a summarising fetch, not byte-exact; re-check
  a number against the source before it is published).
- [recalled] = from my own knowledge of the source; the page could not be read this pass.
- [hypothesis] = my proposal, not published.
- [not found] = looked for and not found; do not treat as "absent from the literature".

---------------------------------------------------------------------------------------------------

## 1. Classic concentric-circles (Sholl) analysis

### 1.1 Origin
- Sholl 1953 (J Anat 87:387-406), cat visual/motor cortex neurons: "concentric shell method" -
  concentric spherical shells centred on the cell body as coordinates of reference; count dendrite
  intersections per shell (he also recorded mean dendrite diameter per shell). He worked from 2D
  projections of 3D neurons. Shell spacing: [not found] in the sources read
  (https://en.wikipedia.org/wiki/Sholl_analysis). [recalled] the commonly quoted spacing is 20 um.
- Classic derived quantities (same page): linear profile N(r); semi-log log10(N/S) = -k*r + m
  (S = area of the circle/shell); log-log log10(N/S) = -k*log10(r) + m; critical radius = r of max N;
  dendrite maximum = max N; Schoenen ramification index = dendrite maximum / number of primary
  dendrites; "modified Sholl" = polynomial fit N(r) = a0 + a1 r + ... + at r^t whose maximum and mean
  replace the sampled ones.

### 1.2 Fiji "Sholl Analysis" (Ferreira et al. 2014, Nat Methods 11:982-984, doi 10.1038/nmeth.3125)
Runs directly on a segmented (thresholded) bitmap, no tracing; 7 headline metrics, 3 from sampled data
and 4 from fitted data (https://www.nature.com/articles/nmeth.3125.pdf via search summary). Current
documentation (https://imagej.net/plugins/snt/sholl):

| Item | As implemented |
|---|---|
| Input | Thresholded image; zero = background. The **binary arbor mask**, not necessarily a skeleton (skeletonising first is advised only for *length* profiles, because thickness inflates length) |
| 2D intersection | Number of **8-connected clusters of foreground pixels lying on the circle of radius r**. So one thick process = 1, regardless of width; one process crossing twice = 2; two touching processes = 1 |
| 3D intersection | 26-connected voxel clusters on the sphere surface |
| Samples per radius (2D) | Optional: measure at r-1, r, r+1 ... (max 10) and combine by mean (default) / median / mode - smooths pixel noise |
| Centre | User-set (point or start of a line ROI); plugin does not find the soma |
| Starting radius | Radius of smallest shell; user-set |
| Ending radius | Largest shell; empty/NaN = sample to image edge; must not reach other cells or the border |
| Step | User-set; 0 = continuous = 1 pixel |
| Primary branches | Either **inferred = intersections at the starting radius**, or user-specified (multipoint ROI); used only for ramification indices |

Metrics, exact definitions (same page):

| Metric | Definition |
|---|---|
| Max inters. (Nmax) | max sampled N |
| Max inters. radius | radius where the max **first** occurs |
| Sum inters. | sum of all sampled N (step-dependent!) |
| Intersecting radii | number of sampled radii with N >= 1 |
| Mean inters. | Sum inters. / Intersecting radii |
| Median inters. | median of sampled N |
| Enclosing radius | widest radius with N >= cutoff (default cutoff 1) ~ arbor Feret radius |
| Schoenen RI (sampled) | Max inters. / primary branches |
| Centroid radius / value | barycentre of the linear profile |
| Kurtosis, skewness | moments of the sampled profile |
| Polynomial fit | N = a + b r + c r^2 + ...; degree user-set or "best fitting" by R^2 |
| Critical value Nm | local maximum of the fitted polynomial |
| Critical radius rc | r at which Nm occurs |
| Mean value Nav | mean of fitted function over [first intersecting radius, enclosing radius] |
| Schoenen RI (fit) | Nm / primary branches |
| Sholl regression coefficient k | negated slope of ln(N/S) vs r (semi-log) or vs ln(r) (log-log); S = 2*pi*r (perimeter), pi*r^2 (area), or annulus r +- step/2; zero-count radii dropped; also reported over the 10th-90th percentile range. Note: plugin uses natural log, Wikipedia states log10 - k differs by ln(10) between conventions |
| Determination ratio | R^2(semi-log) / R^2(log-log); > 1 favours semi-log |
| Branching index (BI) | Garcia-Segura & Perez-Marquez; formula not given on the page; strongly step-dependent, report with step |
| AUC | not a named plugin output on that page. Common practice: trapezoid integral of N(r) dr (= step x Sum inters. approx.). [recalled] |

Cautions stated on the page: BI and Sum depend on step; inflection at start/end radius often reflects
fit artefacts; ending radius must not touch neighbours; inverted segmentation oversamples background.

### 1.3 Microglia protocols as actually practised

| Source | Imaging | Centre | Start radius | Step | End | On what | 2D/3D | Count |
|---|---|---|---|---|---|---|---|---|
| Morrison & Filosa 2013, J Neuroinflamm 10:4 (https://pmc.ncbi.nlm.nih.gov/articles/PMC3570327/) | live slice, 60x/1.0w, z 15-23 um @1 um, **max projection** | soma | **5.5 um** | **2 um** | to longest process | projected image, concentric-circles plugin | 2D | **manual** count per circle. Reported Nm, critical radius Cr, max branch length, primary branches Np, RI = Nm/Np, manual endpoints, soma area |
| Morrison 2017 Sci Rep (https://pmc.ncbi.nlm.nih.gov/articles/PMC5643511/) | DAB, 40x | - | - | - | - | - | - | **No Sholl**: skeleton (endpoints/cell, length/cell) + FracLac only |
| Young & Morrison 2018 JoVE (https://pmc.ncbi.nlm.nih.gov/articles/PMC6103256/) | >=20x (40-63x advised), z >= 30 um, <= 2 um steps, max projection | - | - | - | - | - | 2D | **No Sholl**: skeleton + FracLac protocol (section 2) |
| Fernandez-Arjona 2017 (https://pmc.ncbi.nlm.nih.gov/articles/PMC5550745/) | DAB, 60x oil, 20 x 1 um planes merged; rat incl. hippocampus CA3 | - | - | - | - | - | 2D | **No Sholl**: 15 FracLac parameters |
| Norden 2016 Glia "Sequential activation..." (https://pmc.ncbi.nlm.nih.gov/articles/PMC4707977/) | epifluorescence 20x, Iba1 | - | - | - | - | - | 2D | **No Sholl** in the methods as read: Iba1 percent-area threshold + qualitative "de-ramified". The brief's attribution of Sholl to this paper looks wrong (text truncated at the reference list, methods complete) |
| Heindl 2018 Front Cell Neurosci 12:106 (https://www.frontiersin.org/articles/10.3389/fncel.2018.00106/full) | confocal 40x/1.3, 0.2 um px, 0.4 um z | manual | - | "automatic" | enclosing cutoff 1 | max-projected, thresholded cell; Fiji Sholl, linear | 2D (as the *manual comparator* to their 3D tool) | plugin clusters; primary branches counted by hand; "Shoenen RI" stated as end branches / primary branches |
| Green, Murphy, Rowe 2022 Sci Rep 12:18196 (https://pmc.ncbi.nlm.nih.gov/articles/PMC9616881/) | 40x z-stacked photomicrographs, cortex | centre of cell body | **as close to the soma edge as possible without counting the soma** | **5 um** | end of longest branch | isolated binary cell | 2D | intersections per circle; analysed with a negative-binomial mixed model with spline on distance |
| Kongsui 2014 J Neuroinflamm 11:182, rat PFC (https://pmc.ncbi.nlm.nih.gov/articles/PMC4213482/) | 100x/1.3 oil, Neurolucida tracing through 30 um | soma | not stated | 5 um | - | **traced arbor** | 2D render of 3D trace | Sholl maxima ~10-20 um from soma |
| Hippocampal IL-33 study (https://pmc.ncbi.nlm.nih.gov/articles/PMC7488545/) | Apotome 20x, 18 slices; mouse CA1/CA3/DG | "centre of each cell" | not stated | 5 um | cumulative to 25 um | concentric-circles plugin | 2D | per-radius counts |
| Others seen in search snippets (unverified beyond snippet) | | | "first shell 10 um outside the cell body", "circle that just covers the soma" | 1 um, 2 um, 5 um | | | | |
| MorphoGlia 2024 (https://pmc.ncbi.nlm.nih.gov/articles/PMC11653188/) | brightfield 40x/0.65, 2D | soma centroid | not reported | not reported | centroid-to-corner | binary cell, OpenCV | 2D | circles + crossing counts as features |

Take-aways: (a) there is **no standard** - start 5.5 um to "just outside the soma", step 1-5 um; (b) all
microglia Sholl in these papers is **2D on a projection or a trace**, centre = soma centre; (c) "primary
branches" is either hand-counted or the first-circle count; (d) a "ramification index" has no consensus
definition - Schoenen Nm/Np, end/primary branches (Heindl), territory/cell volume (3DMorph,
https://pmc.ncbi.nlm.nih.gov/articles/PMC6325541/), a perimeter/area form [recalled, Madry 2018 Neuron:
RI = (perimeter/area) / (2*sqrt(pi/area)); **not verified this pass**] - the review by Reddaway 2023
explicitly asks the field to agree on one
(https://www.frontiersin.org/journals/neuroinformatics/articles/10.3389/fninf.2023.1211188/full).

### 1.4 Typical values

Numeric Sholl values for **mouse hippocampal** microglia were [not found] in article text - every paper
read gives them only in figures. What was found (species/region differ; treat as order-of-magnitude):

| Quantity | Ramified / control | Activated | Source |
|---|---|---|---|
| Sholl maximum radius | ~10-20 um (~15 um) from soma | - | rat PFC, traced, 5 um step (PMC4213482) |
| Primary processes | 4.4-5.2 | - | rat PFC, 100x trace (PMC4213482) |
| Total process length / cell | 244-275 um | - | rat PFC (PMC4213482) |
| Branch points / cell | 10.6-12.0 | - | rat PFC (PMC4213482) |
| Convex hull area | 1,577-1,819 um^2 (range 800-3,800) | - | rat PFC (PMC4213482) |
| Soma perimeter | 30.6-34.6 um | - | rat PFC (PMC4213482) |
| Sholl-derived change | - | endpoints -49%, max branch length -40%, RI (Nm/Np) -27%, soma larger | mouse peri-infarct vs contralateral (PMC3570327) |
| Intersections/circle | - | fewer (model delta 2.29) | mouse cortex (PMC9616881) |
| Branches, length, endpoints / cell (2D skeleton) | - | -52 branches, -315 um, -23 endpoints; soma +148 um^2 | mouse cortex (PMC9616881) - note these absolute skeleton counts are far higher than traced counts: bitmap skeletons over-fragment |
| Fractal dimension D (box, outline) | 1.40-1.45 hippocampus | lower | rat (PMC5550745); 1.37-1.46 rat cortex (PMC5643511) |
| Lacunarity | 0.41-0.44 | 0.31-0.37 | rat (PMC5550745) |
| Density = area / hull area | ~0.21 hippocampus | up to ~0.46 | rat (PMC5550745) |
| Review ranges (cell area / skeleton length / solidity) | 200-8,000 um^2 / 200-350 um / 0.25-0.3 | amoeboid 50-150 um^2 / 25-50 um / 0.4-0.5 | Reddaway 2023 |

Our own expectation from the brief (2-4 primary processes, traceable 10-25 um, 1-2 branch orders in a
single widefield plane) implies Nmax ~3-6 and enclosing radius ~15-30 um - **well below** the confocal
z-stack literature above. Published numbers are therefore not a validation target for this modality.

---------------------------------------------------------------------------------------------------

## 2. Skeleton and shape metrics

### 2.1 AnalyzeSkeleton (Arganda-Carreras et al. 2010) (https://imagej.net/plugins/analyze-skeleton/)
- Pixel classes by neighbour count on the skeleton (8-neighbours in 2D, 26 in 3D): **end-point** < 2
  neighbours, **slab** = exactly 2, **junction** > 2. Junction *pixels* outnumber true junctions
  (adjacent junction pixels form one junction).
- Branch = run of slab pixels between end-points/junctions. Outputs per skeleton: # branches,
  # junctions, # end-point voxels, # junction voxels, # slab voxels, average branch length, # triple
  points, # quadruple points, maximum branch length, optional **longest shortest path** (all-pairs
  shortest path, Floyd-Warshall). Branch table: length, endpoints V1/V2, **Euclidean distance V1-V2**
  (length / Euclidean = tortuosity). Loop pruning and end pruning options exist.
- Fiji's 2D Skeletonize is a lookup-table thinning; Skeletonize3D is Lee et al. 1994 [recalled; the
  page read does not name it].

Microglia practice (Young & Morrison 2018, PMC6103256): unsharp mask (radius 3, weight 0.6) ->
despeckle -> threshold -> despeckle -> close -> remove outliers (radius 2, threshold 50) -> skeletonize
-> AnalyzeSkeleton; drop fragments below a length cutoff (0.5, units unstated); report **endpoints/cell
and summed branch length/cell = image totals / soma count**. Green 2022 shows this image-level average
loses 67-93% of the effect size vs single-cell metrics (ecological fallacy) (PMC9616881). Somas should
collapse to a single origin point, not a ring (PMC6103256) - a ring/loop in the soma is the main
skeleton artefact.

MicrogliaMorphology (Kim 2024, eNeuro; 20x slide scanner, 2D EDF or single plane, incl. hippocampus)
uses 27 features: 9 AnalyzeSkeleton (max/avg branch length, endpoint voxels, junction voxels, triple
points, branches, junctions, slab voxels, quadruple points) + 18 FracLac hull/circle features; four
correlated families - branch length, branching complexity, territory span, circularity; k=4 clusters
ameboid / rod-like / hypertrophic / ramified (https://pmc.ncbi.nlm.nih.gov/articles/PMC11289588/).
This is the closest published precedent to our modality.

### 2.2 Shape / hull / fractal metrics (FracLac conventions; Fernandez-Arjona 2017, PMC5550745)

| Metric | Formula |
|---|---|
| Cell area A | filled-mask pixel count x px^2 |
| Cell perimeter P | outline length |
| Convex hull area CHA, hull perimeter CHP | smallest convex polygon enclosing the cell |
| Density (= solidity) | A / CHA |
| Roughness | P / CHP |
| Convex hull span ratio | major / minor axis of the hull |
| Circularity | 4*pi*A / P^2 |
| Hull circularity | 4*pi*CHA / CHP^2 |
| Bounding circle diameter | smallest enclosing circle of the hull |
| Max span across hull | largest distance between two hull points |
| Max/min radii, mean radius | from hull centre of mass to hull edge |
| Fractal dimension D | slope of ln N(eps) vs ln(1/eps), box counting, averaged over 12 grid positions (Young & Morrison use Num G = 4; on the **outline**, fixed-size ROI because FracLac is scale-dependent) |
| Lacunarity | per box size eps: lambda = (sigma/mu)^2 of pixels-per-box (FracLac also quotes 1 + (sigma/mu)^2), averaged over eps and grids (https://imagej.net/ij/plugins/fraclac/FLHelp/Lacunarity.htm) |
| Territory | convex hull area (2D) / "polygon around outer points" volume (3D, 3DMorph) |
| RI (3DMorph) | territorial volume / cell volume = 1/solidity in 2D |
| Soma area / perimeter | traced by hand in most protocols (Green 2022) |

Best discriminators in Fernandez-Arjona: hull span ratio, hull area, cell circularity (LDA 87.9%
cross-validated); cell area the least sensitive.

### 2.3 Implementing it in numpy/scipy (no scikit-image)

**Thinning - Zhang-Suen 1984** (Commun ACM 27:236-239; conditions as corroborated by search snippets of
the paper and derivatives; Rosetta Code page returned 403). Neighbours clockwise from north
P2=N, P3=NE, P4=E, P5=SE, P6=S, P7=SW, P8=W, P9=NW. B = number of non-zero neighbours; A = number of
0->1 transitions in the cyclic sequence P2..P9,P2. Repeat until no change:
- Sub-iteration 1: delete all pixels with 2 <= B <= 6, A == 1, P2*P4*P6 == 0, P4*P6*P8 == 0.
- Sub-iteration 2: same but P2*P4*P8 == 0, P2*P6*P8 == 0.
Vectorised: 8 shifted views of the padded array (`np.roll` or slicing); `A = sum((n[i]==0)&(n[i+1]==1))`;
build the delete mask for the whole array, apply, alternate. Cost per cell crop (<= ~200x200 px) is
tens of iterations of ~20 array ops - fine in Pyodide. Known defects: leaves 2-pixel-thick diagonal
staircases (so "exactly 2 neighbours = slab" breaks and spurious junctions appear) and can erase 2x2
blobs. Fixes: (i) a final pass deleting pixels whose removal keeps the 8-neighbourhood connected and
that are not end-points (a 256-entry lookup table indexed by the neighbour byte, built once with
`ndi.label` on 3x3 patches) - this is exactly how Fiji/skimage 2D thin work; (ii) or use Guo-Hall.
[recalled]

**Alternative that fits our data better - soma-rooted geodesic tree, no thinning** [hypothesis, see
3.3]: a shortest-path tree from the soma through the mask gives centrelines + topology directly and
cannot produce loops.

**Skeleton graph**:
1. `nb = ndi.convolve(skel.astype(np.uint8), np.ones((3,3)), mode='constant') - skel` restricted to
   skel (repo rule neighbor-count-convolution). endpoint: nb==1; junction pixel: nb>=3.
2. Junction *nodes* = `ndi.label(junction_pixels, structure=np.ones((3,3)))` components; the soma
   (skeleton pixels inside the soma mask) is one super-node = root.
3. Remove node pixels; label remaining slab runs (8-connectivity) = branches; each branch touches 1-2
   nodes (dilate the branch label by one pixel and read node labels).
4. Branch length = sum over consecutive pixels of 1 (orthogonal) or sqrt(2) (diagonal) x 0.338 um, plus
   half-steps to the node centroids. Tortuosity = length / Euclidean distance of its two ends.
5. Graph = `scipy.sparse.csr_matrix` of node-node edges; `scipy.sparse.csgraph.dijkstra` from the soma
   node gives path distance to every tip (longest path from soma, branch order = number of junction
   nodes on the path). Loops: `csgraph.minimum_spanning_tree` or break at the thinnest point.
6. Prune terminal branches shorter than ~ the local process width (2 x EDT at the junction) - spur
   removal; a fixed cutoff in um must be labelled scale-dependent.

**Shape metrics**: area = mask.sum(); perimeter = boundary pixel chain with sqrt(2) weights (or the
Crofton / 4-direction estimate) - pixel-count perimeters are biased ~+8% on smooth contours and blow up
on thin processes, so P-based metrics are resolution-bound; convex hull = `scipy.spatial.ConvexHull`
on boundary pixel **corner** coordinates (`.volume` is the area in 2D, `.area` the perimeter);
max span = max pairwise distance of hull vertices (`scipy.spatial.distance.pdist`); span ratio = via
PCA of hull vertices or min-area bounding rectangle (rotating calipers over hull edges); bounding
circle = Welzl or ~ max span/2 approximation; box-counting D = for eps in powers of 2 (2..64 px), count
boxes containing foreground via `mask.reshape(h//e, e, w//e, e).any(axis=(1,3)).sum()`, average over
several grid offsets, `np.polyfit(log(1/eps), log(N), 1)`; lacunarity = same reshape with `.sum`.
Soma: with exact soma masks given, area/perimeter/circularity directly; otherwise the standard proxy
is an opening of the mask with a disc of radius ~ process width, or EDT > threshold.

---------------------------------------------------------------------------------------------------

## 3. Weaknesses of Sholl for microglia, published alternatives, and proposals

### 3.1 Weaknesses (with sources)
1. **First-circle placement on a non-round soma.** Green 2022: the first ring around an irregular soma
   either misses primary branches or already counts secondaries; "a tradeoff between circle placement
   and accurate branch counting" (PMC9616881). Schoenen RI inherits the error through Np.
2. **Curved / tangential / re-crossing processes.** A process can cross the same shell several times,
   or run tangentially and not cross at all; individual process length cannot be recovered
   (https://en.wikipedia.org/wiki/Sholl_analysis). Microglial processes are short and tortuous
   relative to the ring spacing, so this is worse than for dendrites [hypothesis].
3. **Bitmap counting merges and splits.** The Fiji bitmap rule counts 8-connected clusters on the ring
   (imagej.net/plugins/snt/sholl): two processes touching where they cross the ring count once; a
   process with a 1-px gap or a ragged edge counts twice. Mask-thickness dependent.
4. **Step and start sensitivity.** Sum, BI and anything integrated depend on the step (same page);
   Colombo 2022: Sholl-curve clusters merged as the radius step increased
   (https://pmc.ncbi.nlm.nih.gov/articles/PMC9534764/).
5. **2D projection of a 3D arbor.** Projection "loses 3D information, leading to underestimation of
   process lengths or erroneous connection of processes"; z-projected tracing gave significantly
   shorter max/avg branch lengths than 3D (3DMorph, PMC6325541). Soma/thick processes hide processes
   behind them (Reddaway 2023). Heindl 2018: "substantial loss of information". 2D rings ignore z
   distance entirely.
6. **Overlap between neighbouring cells**: the ending radius must not reach other structures
   (plugin docs); dense/overlapping cells fail segmentation and are dropped (Reddaway 2023).
7. **Low discriminating power as a summary.** Bird & Cuntz 2019 (Cell Reports, doi
   10.1016/j.celrep.2019.04.097): a Sholl profile is largely reproduced from three quantities - arbor
   domain, total length, and angular (root-angle) distribution - i.e. it mostly restates size and
   length. Colombo 2022: Sholl curves, even bootstrapped, separated only 2 of 7 brain regions, as did
   process length / branch number / branch points / terminal points, and a 27-feature classifier.
8. **Aggregation**: per-image averages hide single-cell effects (Green 2022).

### 3.2 Published improvements / alternatives
- **Tracing-based Sholl (SNT, Neurolucida, Imaris)**: intersections counted on traced paths, so width
  and touching no longer matter; SNT also offers length-per-shell profiles and angular Sholl
  (imagej.net/plugins/snt/sholl). Cost: tracing; Imaris "automatic" tracing needs manual seed edits
  (Reddaway 2023).
- **Path-distance (geodesic) Sholl**: the navis library offers a geodesic option measuring
  along-arbor distance instead of Euclidean
  (https://navis.readthedocs.io/en/latest/source/generated/navis.sholl_analysis.html, via search
  summary). Removes tangential/re-crossing artefacts by construction.
- **Branch-order (centrifugal) analysis**: 3DMorph traces every endpoint back to the soma centroid and
  orders segments by how many endpoint-paths share them (primary >= 4, secondary 3, tertiary 2,
  terminal 1) (PMC6325541); Kongsui 2014 reports primary processes and "branched on average two times".
- **3D graph analysis (Heindl 2018)**: confocal 40x, 0.2 um px, 0.4 um z; distance-map watershed ->
  centroid graph; each node assigned to the soma with the **shortest graph path** (this is how touching
  cells are separated); 59 features = 12 shape + 29 skeleton + 18 graph-theory; PC1 separates
  peri-infarct from contralateral with AUC 0.92-0.93 (frontiersin 10.3389/fncel.2018.00106).
- **Topological Morphology Descriptor (Kanari et al. 2018, Neuroinformatics 16:3-13,
  https://arxiv.org/abs/1603.08432)**: barcode of the rooted tree under a spherical (radial-distance)
  filtration centred on the soma; linear cost. Algorithm [recalled, PDF not readable this pass]: give
  each tip v = f(tip); at each branch point, the child subtree with the largest v survives, every other
  child c emits a bar (v(c), f(branch point)); the last survivor emits (v, f(root)=0). f can be
  radial or path distance.
- **morphOMICs (Colombo et al. 2022, Nat Neurosci 25:1379)**: Imaris-traced 3D skeletons (40x/1.4
  confocal) -> TMD barcodes with radial distance -> persistence images (Gaussian-smoothed) ->
  **bootstrapped population averages** (ratio 0.3, 500 samples) -> PCA(7) -> UMAP. Individual
  microglia are too variable; only pooled barcodes separated regions/sexes; >40,000 cells
  (PMC9534764). Implication: TMD is a population-level readout, not a per-cell score.
- **MorphoGlia (Maya-Arteaga 2024)**: 2D brightfield, 32 OpenCV features (skeleton, soma, cell, hull,
  fractal, Sholl) -> RFE to 16 -> UMAP + HDBSCAN -> clusters mapped back onto hippocampal CA1/hilus
  tissue (PMC11653188).
- **MicrogliaMorphology (Kim 2024)**: section 2.1.
- **Deep learning**: CNN classifiers on single-cell Iba1 crops (ResNet18, 95.5-98.8% accuracy on 54,333
  curated crops, https://pmc.ncbi.nlm.nih.gov/articles/PMC9520629/); StainAI on 20x whole slides
  (search summary). Supervised classes, not morphometry; unsupervised/contrastive embeddings
  [not found] this pass. Out of scope for numpy-only Pyodide.

### 3.3 Proposed 2D measurement systems from mask + skeleton  [hypothesis - all three]

Shared precomputation per cell: soma mask S (given, or opening of the cell mask), cell mask M, pixel
size 0.338 um. **Geodesic distance from the soma boundary inside the mask**, g(p): multi-source
Dijkstra over the 8-connected pixel graph of M with S as source set (edge weights 1 / sqrt(2)), via
`scipy.sparse.csgraph.dijkstra(indices=soma_pixels, min_only=True)` on a sparse adjacency built from
shifted index arrays (a few thousand pixels per cell), which also returns predecessors.

**A. Geodesic-shell Sholl ("process count vs path distance from the soma edge").**
- Compute: for d = d0, d0+step, ...: band B_d = {p in M : d <= g(p) < d + w}, w ~ 1 um (3 px);
  N(d) = number of 8-connected components of B_d (`ndi.label`). Report N(d0) = primary processes,
  Nmax, d at Nmax, d_enclosing (= longest process path length), AUC = step * sum N.
- Why more accurate: (1) starts at the actual soma outline, so a non-round soma no longer shifts the
  first ring (weakness 1); (2) g is monotone along every process, so each process crosses each level
  exactly once - no double count for curving back, no missed tangential runs (weakness 2); (3) N(d)
  has a direct meaning: number of processes that are at least d long-ish, and its integral is total
  process length (sum of N(d)*step ~ total centreline length), which Euclidean Sholl cannot give.
- Failure modes: a wide process or sheet-like lamellipodium gives a band that is one component (fine)
  but two processes that touch side by side merge into one (same as bitmap Sholl); loops/fused
  processes in the mask shortcut g and merge counts; g through a blurred, fat widefield mask is
  shorter than the true centreline; needs a trustworthy soma mask - d0 must exceed the soma-mask
  error (default d0 = 1 um, step 1 um). Out-of-focus continuation of a process is simply absent, so
  d_enclosing is a lower bound.

**B. Rooted-tree (branch-order) counts on the shortest-path tree.**
- Compute: from the Dijkstra predecessor array, each mask pixel has a path to the soma. Tips = local
  maxima of g within the mask (`ndi.maximum_filter` over a radius ~ process width) with g above a
  minimum length (e.g. 3 um) - or the end-points of the thinned skeleton. Backtrack each tip to the
  soma; union of paths = a tree (no loops by construction). Per pixel, descendant-tip count c(p).
  Primary processes = number of distinct tree edges leaving the soma; branch points = pixels where
  paths merge; per-tip path length; branch order of a segment (centrifugal) or its Strahler order;
  **distinct tree edges crossing each geodesic level** = the skeleton-branch version of A, immune to
  mask width. Also: total tree length, longest path, mean tip path length, tortuosity = path length /
  Euclidean tip-to-soma-edge distance, terminal segment length.
- Why more accurate: counts are properties of processes (objects), not of ring crossings; touching
  processes that separate later are still two tips; a thick process is one edge regardless of width;
  nothing depends on a step or a centre. It is the 2D equivalent of 3DMorph's endpoint-to-soma tracing
  and of Heindl's shortest-path assignment, both published (3.2).
- Failure modes: shortest paths hug inner corners, so path lengths are biased short by up to ~ the
  process half-width per bend (fix: weight edges by 1/EDT so paths prefer the centreline; then
  re-measure Euclidean length along the path); tip detection needs a prominence threshold - mask edge
  roughness spawns false tips (the dominant error at 0.338 um/px where a fine process is 2-3 px wide);
  genuine crossings of two processes of the same cell in projection become a false branch point; when
  two cells' processes touch, the mask partition decides ownership, not the tree.

**C. Persistence barcode of the tree under path distance (per-cell TMD), summarised.**
- Compute: on tree B with f = g at each node, apply the TMD rule (3.2): each tip opens a bar at its
  path distance; at each branch point the longest-reaching subtree survives and the others close at
  the branch point's distance. Per cell: bars (birth = tip distance, death = branch-point distance,
  0 for bars reaching the soma). Scalars: number of bars (= tips), number of bars with death 0
  (= primary processes), total persistence sum(birth - death) (= total tree length when f is path
  distance), max persistence, **number of bars with persistence >= tau** for tau = 2, 5, 10 um (a
  threshold-explicit, noise-robust "process count"), persistence entropy -sum p_i ln p_i with
  p_i = l_i / sum l. Per image/group: pooled barcode -> persistence image, as morphOMICs does.
- Why more accurate: short spurs from mask noise appear as short bars and are discounted by tau
  instead of flipping endpoint/junction counts by +-1 each - the instability that makes raw
  endpoint/branch counts over-fragmented (cf. Green 2022's ~50 "branches" per cell). With path
  distance the filtration is immune to tortuosity. One object yields Sholl-like, branch-order-like and
  length-like summaries consistently.
- Failure modes: Colombo 2022 found single-cell barcodes too variable to separate conditions and
  needed bootstrapped pooling of hundreds of cells - per-cell scalars may be noisy; with only 2-4
  processes and 1-2 orders per in-focus cell a barcode has ~3-8 bars, so higher-order summaries are
  starved; inherits every tree error of B; tau is a scale-dependent constant.

Validation plan for A-C [hypothesis]: the owner's hand count of primary processes and tips on real
cells is the ground truth; compare classic Sholl N(first ring) vs A's N(d0) vs B's root-edge count
against it; test invariance to mask dilation/erosion by 1 px and to rotation by 90 deg/flip (a correct
measure must not change; classic bitmap Sholl will).

---------------------------------------------------------------------------------------------------

## 4. Recommended first-version metric set

### 4.1 Per cell

| # | Metric | Definition / default | Trust in one widefield plane |
|---|---|---|---|
| 1 | Soma area, soma circularity | soma mask; 4*pi*A/P^2 | **Good** - soma is thick, in focus by selection |
| 2 | Cell area | mask pixels x 0.338^2 | Fair - depends on segmentation threshold on blurred processes |
| 3 | Soma/cell area ratio | 1 / 2 | Fair-good; classic activation index |
| 4 | Convex hull area (territory), max span | scipy ConvexHull | Fair - lower bound (out-of-plane processes missing) |
| 5 | Solidity (density) | cell area / hull area | Fair; published discriminator; ramified ~0.2-0.3, amoeboid 0.4-0.5 at high resolution |
| 6 | Hull span ratio | major/minor | Fair; rod-like detector; top LDA feature in Fernandez-Arjona |
| 7 | Circularity | 4*pi*A/P^2 on the cell | **Weak** - P is resolution- and blur-bound; report but flag |
| 8 | Primary processes | geodesic N(d0 = 1 um) (A), cross-checked with tree root edges (B) | Fair; lower bound |
| 9 | Tips (endpoints) | tree tips with path length >= 3 um | Fair-weak; lower bound; spur-sensitive |
| 10 | Branch points | tree merge points | Weak (projection crossings + missing orders) |
| 11 | Total process length | tree length, um | Fair; **lower bound** |
| 12 | Longest process (path) | max tip path distance | Fair; lower bound; = geodesic enclosing radius |
| 13 | Classic Sholl profile | centre = nucleus/soma centroid; start = soma equivalent radius + 1 um (per cell: sqrt(A_soma/pi) + 1); step 1 um, 3 samples per radius averaged; end = cell max radius; 8-connected clusters on the ring of the mask (Fiji rule) | For comparability with the literature only |
| 14 | From 13: Nmax, radius of Nmax, enclosing radius, sum (as AUC = step x sum, um), Schoenen RI = Nmax / N(start) | sampled, no polynomial fit (too few radii per cell to fit) | Nmax, enclosing: fair, lower bounds. Schoenen RI: **weak** (ratio of two small integers, 3/3, 4/3 ...). Regression k, critical radius from fits: **do not report** |
| 15 | Geodesic Sholl profile N(d) | A; d0 1 um, step 1 um, band 1 um | Preferred over 13; same lower-bound caveat |
| 16 | Persistence count n(tau >= 5 um) | C | Fair; candidate robust process count |
| 17 | CD68 load per cell | CD68 area or integrated intensity inside the cell mask / cell area (not morphology, but the per-cell mask makes it free) | Good for area fraction; intensity is plane-dependent |

Fixed absolute defaults above (1 um, 3 um, 5 um) are **scale-dependent constants** tuned to
0.338 um/px and must be isolated and labelled as such in code (research-project rule
prefer-scale-free); where possible express them in units of the cell's own median process width (2 x
EDT along the tree) instead.

### 4.2 Per image / per animal
- Cell count and density (cells per mm^2 of analysed area); nearest-neighbour distance.
- Distributions (median, IQR) of each per-cell metric - **never only the image mean**: Green 2022
  shows averaging per image/animal shrank effect sizes 67-93%; analyse with cell-level hierarchical
  models (cell within image within animal).
- Pooled barcode / mean geodesic Sholl curve with a band across cells.
- Fraction of cells excluded (touching the border, soma not in focus, overlapping neighbour) - report
  it; exclusion is the main selection bias (Reddaway 2023).
- Whole-image Iba1 % area only as a secondary readout: least sensitive, measures stain not shape
  (Green 2022).

### 4.3 What a single widefield plane makes untrustworthy
- Every length, count and radius is a **lower bound and depends on where the focal plane cuts the
  cell**: the literature values (z >= 21-30 um stacks at 40-100x) show ~4-5 primary processes,
  ~250 um length, ~11 branch points per ramified cell (PMC4213482); the brief's cells show 2-4
  processes of 10-25 um. Between-group differences in *section thickness, focus choice or staining
  penetration* will masquerade as morphology. Focus-quality per cell (e.g. soma edge sharpness)
  should be recorded and used as a covariate or gate [hypothesis].
- **Fractal dimension and lacunarity**: published on 40-60x outlines with fixed ROI; at 0.338 um/px a
  cell spans ~100-200 px, giving ~5 usable box sizes; D is then dominated by size and threshold.
  Recommend **not** reporting in v1, or reporting flagged as indicative only.
- Branch order >= 2, junction counts, triple/quadruple points: process crossings in projection and
  the missing depth make these unreliable; 20x/0.7 lateral resolution (~0.4-0.5 um) cannot separate
  adjacent fine processes.
- Perimeter-based metrics (circularity, roughness, perimeter/area RI): bound to pixel size and blur.
- Schoenen RI and fitted Sholl parameters (critical radius, k): too few intersections per cell.
- Robust in this modality: soma size/shape, solidity, hull span ratio, territory (as a lower bound),
  CD68 area fraction, cell density.

---------------------------------------------------------------------------------------------------

## 5. Gaps and things not verified
- Sholl 1953 shell spacing; Ferreira 2014 supplementary note (paywalled) - plugin docs used instead.
- Kanari 2018 algorithm text and Zhang-Suen original paper: not read directly (PDF unreadable /
  paywall / 403); steps given are recalled and corroborated only by secondary snippets.
- Madry 2018 perimeter/area ramification index formula: recalled, unverified.
- Typical Sholl numbers for mouse hippocampal microglia: only in figures of the papers read.
- "Norden 2016 ... Sequential activation" contains no Sholl analysis as far as its methods were read.
- Heindl 2018 supplementary feature definitions and PMC copy (captcha) not read; Frontiers copy used.
- Fernandez-Arjona text has internally inconsistent pixel-size and D-range statements (flagged by the
  fetch); re-check before quoting its numbers.
- All web reads were through a summarising fetch tool: exact figures should be re-verified against the
  source bytes before appearing in a requirements doc or on the page.
