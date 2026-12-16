# Extraction ledger — every direction, with its evidence and verdict

Add a row for every attempt, including failures, specific enough to retry without the code. "Revisit
if" says when a dropped idea could come back. Grades are against the Fable labels (`truth/`, `python3 lab/run.py vascular --truth lab`), judged by a
model, **not the owner**: 111 curves called vessels, 74 called not, 9 vessels nobody traced, in five
160 µm tiles. On counts this small a difference of one to three is noise.

## Versions

| id | version | adds | vessels found | non-vessels kept | missed found | F1 | plausibility (fr1 / fr2 / ca1r1 / ca1r2) | verdict |
|---|---|---|---|---|---|---|---|---|
| V1 | v1-flat-skeleton | the tracer as of 2026-10-28 (`vessel_model.py`) | 106/111 | 24/74 | 2/9 | 0.880 | 0.74 / 0.18 / 0.23 / 0.06 | baseline, kept |
| V2 | v2-scored-repair | lumen fill, ridge snap, speck test, weak short loops broken, straight gap bridges, crossing split | 103/111 | 17/74 | 2/9 | 0.892 | 0.86 / 0.72 / 0.72 / 0.50 | kept |
| V3 | v3-geodesic-bridges | open ends follow the ridge map to a landing point (minimal path) | 103/111 | 17/74 | 2/9 | 0.892 | 0.85 / 0.72 / 0.74 / 0.51 | kept, no measured gain: the labels hold few gaps (see L6) |
| V4 | v4-line-evidence | short confirmed dead ends must pass the quarter-turn and ridge tests | 102/111 | 14/74 | 2/9 | 0.899 | 0.84 / 0.70 / 0.78 / 0.49 | kept |
| V5 | v5-no-short-islands | owner rule: lone vessels under 45 µm dropped | 102/111 | 13/74 | 2/9 | 0.903 | 0.83 / 0.70 / 0.78 / 0.49 | kept |
| V6 | v6-close-small-gaps | owner rule: an open end joined to what lies within 1.5 widths ahead, the straightest first, no signal asked (L28) | not graded on the Fable labels | | | | | **default** |

Plausibility is not monotone with the grade: bridges and kept strong loops lower it while finding
more. Rank versions by the grade; read plausibility for *which* biological rule a version breaks.

## Attempts and lessons

| id | idea (source) | mechanism | result | verdict / revisit if |
|---|---|---|---|---|
| L1 | Score graphs with biology (owner) | `score.py`: on-signal share, short loops (2 edges, or <100 µm round; 2026-10-29 correction from Blinder 2013: ~15% of real loops have 2-4 edges, so a 3-4 edge loop is no longer suspect by count), open ends inside the frame per junction (Blinder: no blind ends in healthy tissue), degree-4 rate over 7%, junction smallest angle <45°, two edges narrowing into one junction and Murray, both at arteriole/venule junctions only (capillary junctions converge and diverge evenly, Smith 2019) | v1's attached-image loops are the dominant flag: 14-128 short-loop edges per stack, 6-26 after v5 | kept as the shared scorer |
| L2 | Break every short loop at its weakest edge (Claude) | weakest by on-curve over beside-curve signal | plausibility 0.01→0.69 on CA1 r2, but **deleted real thick vessels** whose traced curve ran beside the vessel | dropped; now only weak edges (<0.75 of the field's median contrast) or twin edges go, strong loops stay flagged for the owner |
| L3 | Thick vessels trace as two lines around a dim lumen (diagnosis) | fill mask holes narrower than the mask's median vessel width before skeletonising | CA1 loops fall (139→44 flagged short-loop edges on CA1 r2 after the rest of v2) | kept in v2+ (`fill_lumens`) |
| L4 | Validate a segment by the pixels along it (owner) | ridge snap of curve points; quarter-turn test (signal along the curve minus the same curve turned 90°) | v1 candidates: quarter-turn removes 23-258 per stack, mostly the scribbles over speckle | kept |
| L5 | Bridge fragments (owner: fragmentation inflates counts) | straight bridge to a facing end or a vessel's side within 6 widths, ±35°, same depth, gap keeps 40% of the vessels' contrast | 0-12 bridges per stack | kept, conservative |
| L6 | Geodesic bridges (ideation: neuron/road tracing) | minimal path over 1/(sato ridge) from each open end, 12 widths ahead, ±60° | 2-9 more joins per stack; grade unchanged | kept; revisit when labels cover gaps (the judges flagged 9 missed vessels, few of them gaps) |
| L7 | Dead ends on speckle (grade: largest error class) | Fable "not" curves the pipeline kept are short (median 12 µm), half the ridge strength, low quarter-turn lead | 17→14 kept non-vessels for one real vessel lost | kept in v4; the cut-offs are shares of the field's own medians |
| L8 | Short lone vessels are noise (owner, 2026-10-29) | edge with no junction at either end and under 45 µm (median cortical capillary segment, Ji 2021) | 25-46 islands per stack; no judged vessel lost | kept in v5 |

| L9 | Branch angles in 3D (owner gave the z-step, 1 µm, 2026-10-29) | each branch's direction is the mean direction of its curve just outside a sphere as wide as the widest branch (Cassot 2010), x, y and depth in µm; smallest angle under 40° flags a fork; a branch over 50° out of the other two's plane flags a steep junction | v5 out-of-plane rate 4-7% on three stacks, 18% on CA1 r2 (Cassot: under 10% of real junctions); depth is noisy at about a slice over a few-µm tangent, so the rate runs high | kept in `score.py`; replaces the 2D chord to the next control point |

## Ideas not yet tried (from the algorithm-ideation pass, 2026-10-29)

Largest classes after v5: 13 kept non-vessels (short branches on speckle, duplicate traces across
thick vessels in CA1), 7 of 9 judged-missed vessels still missed (faint capillaries at speckle
brightness), 6-26 flagged short-loop edges per stack that are strong on both sides, and 1-1.75 open ends inside the frame per junction (each a gap or a spur by Blinder's no-blind-ends rule).

| idea | lens | targets | cost | kill test |
|---|---|---|---|---|
| Trace in 3D, not on the flat picture: hysteresis per slice and link through depth | change the evidence | crossings and loops that are vessels at different depths; faint vessels hidden by brighter ones above | high | loops in CA1 stay as many |
| Collapse twin traces of one thick vessel into its centreline (medial axis of the filled vessel, not of the skeleton) | change the unit | CA1 duplicates and strong short loops | medium | CA1 loop count unchanged |
| Ridge-map hysteresis as the candidate source instead of an intensity threshold | change the evidence | faint vessels missed | medium | judged-missed recall stays ≤2/9 |
| Optimise the score directly: greedy add/remove of edges from the union of all versions, accept when grade-free plausibility and line evidence both improve | optimise the score | trades in L2 done by search, not order | medium | non-vessels kept does not fall |
| Grow branches where the biology says one must leave: a junction with a parent wider than its child gets a search for the missing child | invariants generate | missing branches | medium | few junctions qualify (taper known on few edges) |
| Versions vote: keep an edge two of three versions confirm | combine | stability | low | grade equals the best single version |
| Split a junction into crossing vessels by the slices that show its branches: two branches join only where one slice shows both, each near its own strongest slices, in one connected piece; failing that, by depth groups apart by more than 3x the branches' own depth noise, with a pair running straight through (the retired spike `trace_vessel_graph.py`, `slice_groups` / `split_crossings`; in git at commit e49f676) | change the evidence | four-way junctions and loops that are crossings at different depths, beyond v2's fixed `CROSS_SLICES` | medium | degree-4 rate and CA1 short loops unchanged |

## Owner input, triaged (2026-10-29)

- **Algorithm ideas** (here): loops are wrong (L1, L2), directionality and junction shape as a
  score (L1), start/end widths (every version writes `r_a`/`r_b`), pixel validation of each segment
  (L4), several versions kept like NOR Finder (this folder), a creativity skill (algorithm-ideation),
  Fable comparisons as provisional truth (`fake_truth.py`, retired 2026-11-18; in git at commit e49f676), short lone vessels are noise (L8).
- **Biology insights to verify with an expert** (collected in `references/BIOLOGY-INVARIANTS.md` by
  the biology thread): "vessels form a DAG with no loops" holds for flow direction but the capillary
  bed is a mesh with loops of ~9-11 segments; "narrowing is the flow direction" holds in arterioles
  but flips in venules, and capillaries barely taper.
- **UI** (the viewer threads): tubes, white 80% opaque vessels, faded low confidence.

## Performance pass (2026-11-04)

A change was kept only when every version's model on every stack hashed the same before and after
(`perf.py check`: the whole model file, score card included). Times are the best of runs on one
core of the session's machine; the peak is the run's own Python and numpy allocations
(tracemalloc), the page's the WebAssembly heap after Execute (`perf_pyodide.mjs`).

| id | what was slow | change | effect |
|---|---|---|---|
| P1 | Each version re-ran the one before it, so a v5 run prepared the stack five times (`noise_units` 5×, `segment` 4×, `sato` 2×) | `vessel_model.shared`, opened by `lab.run_volume`: the flattened signal and depth, the masks and the ridge map are made once for the chain and the scorer | most of the time below |
| P2 | `noise_units` and `segment` held about six float copies of the whole stack at once; the page made one more before Execute | `flatten` works slice by slice (every filter there has σ = 0 in depth), and reads a stack of any number type as it is | the peak below; the page no longer copies the stack |
| P3 | `clean`'s pass-through join and spur test rescanned every edge for each node, and `merge` rewrote every edge | incidence maps, the merges in the same order (a lazy heap on where the edges first name a node), so each edge keeps its key and direction | `clean` 4-12× faster; identical on all 16 real graphs and 3,000 random ones |
| P4 | `score.profile_radius`: one interpolation and two 10-sample medians per curve sample | one interpolation call per edge, the walk to half height as array operations | identical on 4,000 random curves |

Before → after, v5 (every version moved alike: 59-78% less time, 74-88% lower peak, the same model):

| stack | Python seconds | Python peak MB | page seconds | page heap MB after Execute (after opening) |
|---|---|---|---|---|
| frontal r1 | 35.4 → 10.4 | 351 → 91 | 52.5 → 20.6 | 803 → 322 (224) |
| frontal r2 | 62.3 → 15.4 | 681 → 92 | 94.0 → 30.3 | 1517 → 353 (353) |
| CA1 r1 | 48.9 → 12.6 | 516 → 91 | 67.3 → 24.0 | 1198 → 306 (306) |
| CA1 r2 | 71.8 → 15.9 | 681 → 92 | 90.1 → 31.2 | 1517 → 353 (353) |

Considered and left alone:

- **Tiling `sato` by row bands** (its Hessian sets the remaining peak, about 70 MB over a 1200² field):
  bit-identical only with a halo taken from skimage's own truncation rule, so our code would restate
  the library's internals; revisit if the 2D peak starts to matter.
- **A cheaper background** (the 11 µm Gaussian, a 161-tap kernel per slice, is now the largest single
  cost): an FFT or a downsampled background changes the last bits of every number, so it is an
  algorithm change, to be graded as a version, not a performance pass.
- `skeleton_graph`'s pixel walk and `theilslopes` (about 1 s each): small, and the walk's tie-breaking
  order would have to be reproduced exactly.

## Improvement run on the owner's ground truth (2026-12-07)

The first ground truth by a person: one corrected model of frontal r1 (`python3 lab/run.py vascular --truth drive`),
widths on its points (577 the page's half-height reading, agreed; 224 nudged). On it v2-v5 tie (F1 0.767-0.770; v5 P
0.805 R 0.731): the gains v3-v5 showed on the model-judged tiles do not show on one stack. Its centerlines were
corrected from v5's, so most of them lie on v5's (median offset 0.01 µm).

Where v5 loses, by kind (µm of centerline): **width** first (v5's centerlines with the truth's radii: 2D F1 0.796 →
0.865), then 11 wholly missed vessels (448), 6 false ones (303), depth (~220). On well-placed steps, 261 of the 265
µm lost to width is where v5 is narrower: the scorer's half and quarter credit for near misses makes a tube drawn
too wide nearly free. **Every radius × 1.2 raises F1 0.767 → 0.792 while agreeing worse with the truth's widths**
(median |log(r / truth r)| 0.108 → 0.198), so a width change is graded on that agreement beside F1.

| id | idea (source) | mechanism | result on the GT stack | verdict / revisit if |
|---|---|---|---|---|
| L10 | Pooled widths (`recipe:reaver-quantify-network`, `recipe:vesselvio-graph-features`) | each edge one robust median half-height radius, shrunk to its run's; tapers kept where known | F1 0.723-0.724, width agreement 0.148-0.182 | dropped: `fit_widths` already pools along the edge; a constant radius loses real tapers |
| L11 | Width at the vessel's depth (`recipe:snt-astar-semiautomatic-tracing`, `recipe:ranvier-node-papers-caspr-profile-half-max`) | cross profiles from the raw slices at the edge's depth ±1, averaged along a width, one half-height read; outer flanks of a wall-stained double peak | F1 0.778-0.781 but agreement 0.135-0.157 (reads 12-15% wide: the raw slices keep the halo the flattened picture removes) | dropped: its gain is the widening trap. Double peaks are 0.8% of profiles, so wall staining is not why v5 reads narrow |
| L12 | Promote candidate edges (`recipe:sgext-merge-low-high-info-graphs`) | faint `candidate` edges become vessels when attached and line-tested | killed before building: candidates lie on 3 µm of the missed truth; 15% of their length is on a vessel | dropped: the missed vessels are not in the model at all |
| L13 | Oriented multiscale ridge map as a second candidate source (`recipe:twombli-multiscale-ridge-mask-metrics`, `recipe:curvetrace-oriented-line-filter-link`, `recipe:snt-frangi-skeleton-to-tree`) | per-slice Sato at the graph's radius quartiles in noise units, averaged along 16 orientations over 10 µm, hysteresis between background and confirmed-edge percentiles; new pieces off v5's tubes added | missed runs score 7.6 on the map against 0-2 turned 90°; added vessels half true at every threshold: best F1 0.773 (+0.0065, noise) | dropped; revisit with a second gate (continuity across slices) on what it adds |

Also seen: re-running `evidence.card` on v5's own model changes its widths (F1 0.767 → 0.763), so the width fit is
not idempotent.

Untried from this run, ranked: a Gaussian refit of each averaged profile as a gate on width samples and a re-centre
(`recipe:curvetrace-steger-gaussian-refit`); Steger's edge-based width with its bias table as a second estimator
(`recipe:ij-ridgedetection-steger-lines-widths`); over-tracing on the grey image and pruning by coverage
(`recipe:vaa3d-tools-app2-all-path-pruning`, `recipe:rivuletpy-rivulet2-backtracking`). One stack cannot tell a
width estimator from a widening one until the scorer stops rewarding width beyond the truth's.

**Scorer made symmetric the same day** (the owner's call; `docs/scoring.md` §8): the numbers above are under the old
tiers. Re-measured: v5 P .816 R .783 F .799, v4 .802, v3 .801, v2 .801; widening ×1.2 now gains +0.005, not +0.025.

## Masking the model, both ways (owner, 2026-12-07)

The owner's idea, from the page's two masks: after v5 runs, hide its tubes (+ a margin) and search what is left, or
look only inside its tubes and refine. Scored on frontal r1 under the symmetric scorer (v5 P .816 R .783 F .799,
width agreement 0.103).

| id | flow | mechanism | result | verdict / revisit if |
|---|---|---|---|---|
| L14 | model hidden, by algorithm | v5's tubes (×1.5, ×2; ±2 slices) masked; background, median and noise per slice from unmasked voxels only; hysteresis or Sato with thresholds from the residue's own percentiles; pieces kept on length ≥ 4 widths, v4's quarter-turn lead, a random-translation null and a halo guard | missed runs stand out in the residue (8.7 noise units against 1.3 turned 90°), but only 10-15 pieces survive: F .800-.804, added length 44-57% true (the unmasked ridge map, L13: 49%); the faint 142 µm run is lost | one weak attempt, superseded by L19-L21 |
| L15 | model hidden, by eye | a vision agent traced every vessel on 8 tiles (5 over v5's largest misses, 3 controls), masked view against the raw view as control, without labels or model | masked: 184 µm of v5's missed truth found, 227 µm of marks on no vessel; raw: 194 found, 312 on no vessel | not a flow (an information test the owner did not ask for); 8 tiles cannot separate 184 from 194 µm |
| L16 | model only: validity | straightened band per vessel, normalised by its margin ring: core contrast, ridge share, depth consistency | best AUC 0.68 on the 8 bad edges (4 owner-rejected vessels, 5 on no truth); dropping on contrast gives F +.003-.007 | untestable here, not refuted: 8 bad edges cannot establish an AUC; the F +.003-.007 is within noise |
| L17 | model only: junction or crossing | each arm's depth inside its tube 2-10 radii out; the stem's depth apart from the through pair | of v5's 75 junctions, 52 the owner checked and 9 they split as crossings; calls 18-25% precise (base rate 13%), and would split 16-33 true junctions | untestable here, not refuted: 9 crossings; the test used depth only, not the masked view |
| L18 | model only: width | half-height width on the depth slab, the tube's margin ring (2.5-4 radii) as background | width agreement 0.103 → 0.080 and median ratio 1.045 → 0.997, but F .799 → .788 | dropped, re-judged on caliber (L22): it narrows 5-10 µm vessels below 5 µm, so caliber agreement falls 0.939 → 0.923; judging it by F was the wrong yardstick, but it fails the right one too |
| L19 | does hiding change what a filter sees? | eight residue filters (background-subtracted, top-hat, local contrast, 3-slice mean, Sato, Frangi, Meijering, Sato on top-hat), each with v5 hidden (×1.5, ×2) and with nothing hidden, scored per pixel: core of truth v5 misses (5,483 px) against pixels 2 µm clear of any truth | masked and unmasked agree within ±0.02 AUC on every filter (best: Sato on the 3-slice mean, 0.852 vs 0.853; 38% of missed truth above the 1% false-alarm level either way) | the owner's hypothesis does not hold on this stack: the filters are local, so the model's bright tubes never skewed them; a global stretch is monotone and changes no ranking |
| L20 | join across the mask, looped | pieces from the best map (L19), up to 3 rounds of find, add, re-mask; accepted if they continue a v5 loose end (within 3 widths past the mask, aligned) or pass L14's guards | attached: 3 pieces, 170 µm, 42% true, F .7970; guards: 22 pieces, 592 µm, 41% true, F .7973 (v5 .7988) | dropped. The ceiling explains it: only 820 µm of the 2,145 µm v5 loses is truth it misses outright, and 370 µm of that is 8 isolated faint runs, 208 µm short continuations (median 8 µm), 161 µm gaps (median 5.5 µm) |
| L21 | model only: re-centre | each curve point moved, inside its own tube (1-2.5 widths), onto the across-ridge and the brightest slice | xy only: F .7920; z only: .7760; both: .7703 (v5 .7988) | dropped, and it shows the checks' limit: 1,300 µm of v5's loss is on truth it partly covers (median offset 0.57 µm), but 196 of the 240 GT edges are accepted proposals whose geometry came from an extraction, and re-centring the GT itself costs it 3% (xy) and 5% (z) of its own F. Placement below ~1 µm is not scorable until the owner says whether accepted edges were moved |
| L22 | caliber agreement (new yardstick) | Stefanitsch bins (<5 / 5-10 / >10 µm), length-weighted on well-placed truth steps; 87% of GT length is <5 µm | v5 0.939; L18 0.923-0.935 across its margin rings; re-centring 0.938-0.942 | the measure for any width change from now on, beside F; quadrants of the stack spread 0.89-0.96, so differences under ~0.02 are noise |

Single stack, no held-out data: deltas under about ±.005 F (L14, L16, L20) are within noise.

The scorer then changed (the owner, 2026-12-07; `docs/scoring.md` §9): placement in full within a pixel and a slice,
width scored apart. L14-L22's F values are under §8's scorer; on §9's, v5 is .844 (caliber .889).

## Two passes under the §9 scorer (owner, 2026-12-07)

The owner's direction: run once, then run again with the first pass's result masked, either excluded (look for what
it missed) or included (look again only where it found). Pass 1 is v5; pass 2 is a version run in full on the stack
with the hidden voxels filled by their slice's local background plus noise of the visible residual's spread, so the
tracer meets neither a hole nor an edge. Frontal r1, §9 scorer: v5 P .871 R .818 F .844, caliber .889.

Where v5 loses under §9 (µm): fn 1,799, of which 1,108 is truth with no v5 tracing within reach in the plane (581 of
it over 15 µm from any v5 centerline, 416 at 5-15 µm: continuations and gaps; 64 runs, 837 µm of them over 15 µm long);
the rest is partial placement and depth. fp 1,095 (the scorer's twice-traced rule adds 96), 545 of it on no truth.

| id | flow | mechanism | result | verdict / revisit if |
|---|---|---|---|---|
| L23 | exclusive, v5 again | v5's tubes hidden (radius ×1.5 or ×2.5; ±2 slices or every slice), v5 or v4 (no island rule) run in full on the filled stack; its vessels mostly (≥ 50% or ≥ 80%) outside the hidden area added | best F .8349 (v5, ×1.5, ±2, ≥ 80%: +362 µm added, +70 tp, +298 fp); every setting below v5; v4 in pass 2 adds 828-3,132 µm at 20-25% true | dropped. Pass 2's bar sinks with the field: v2-v4 judge each vessel against the field's own median vessel, and with the bright ones hidden that median is a faint one |
| L24 | exclusive, held to pass 1's bar | L23's additions judged by v4's ridge and quarter-turn tests against pass 1's typical vessel (either test, both, or both at 75% of typical) | the strictest keeps 83-332 µm at about 40% true: F .8405-.8427 (v5 .8436) | dropped: what pass 2 finds that clears pass 1's bar is still mostly speckle |
| L25 | exclusive, lower seeds | pass 2 (v4) with the hysteresis at 4/2, 3.5/2 or 3/1.5 noise units (v5: 5/2.5), additions kept only when their lead over the quarter-turned copy beats 90% or 99% of 40 random translations | recall ceiling .852-.856 at 7.6-20.9 mm added; at the 99% null, 1.4-1.7 mm added, F .792-.802 | dropped. It shows the wall: even at 3σ seeds with v5's vessels out of the way, the tracer reaches 374 µm of the 1,254 µm v5 misses outright; the rest is not separable from speckle on this stack by a pixel tracer |
| L26 | inclusive, v5 again | everything outside v5's tubes (×2, ×3, ×5; ±2 slices or every slice) filled, v5 run on what is left; used alone, or to drop pass-1 vessels pass 2 does not re-trace (under 30% or 50% of their length) | alone: F .05-.75 (the stencil's own walls read as vessels, and a ±2-slice stencil cuts every vessel to five slices); dropping: F .568-.839, every setting below v5 (the least harmful drops 193 µm, −.005) | dropped: a whole-field tracer is the wrong tool on a stencil. Refining inside the tubes needs measurements made per vessel (L16-L18, L21), not a second run |
| L27 | v5's own cut-offs under §9 | one at a time: ISLAND_UM, v4's TURNED_SHARE, RIDGE_SHARE, SHORT_WIDTHS | ISLAND_UM 30 / 60 / 90 (45): F .848 / .825 / .805; TURNED_SHARE .5 or .7 (.35): .841; RIDGE_SHARE .7 or .9 (.5): .842; SHORT_WIDTHS 20 (10): unchanged | kept as they are. The one gain, islands under 30 µm, is +.004 (noise on one stack) against a literature constant the owner's rule rests on; with v4 at .846 the island rule costs this stack recall, which is worth the owner's look on a second stack, not a tune on this one |

The figure of L23's additions (v4 in pass 2, ×2.5, ±2 slices): they are winding paths through bright speckle, plus
stretches along the rim of a hidden vessel, which the fill does not fully remove (these count as true, on the
hidden vessel's own truth). Whether any addition is a faint vessel the ground truth leaves unmarked was not checked.

## Small gaps and funnels (owner, 2026-12-08)

The owner's two directions: small gaps between vessels, and between a junction and an open end, are connections,
most surely where the join runs straight on; and a vessel's width must not grow dramatically, a funnel at a tip
least of all. Frontal r1, §9 scorer: v5 P .871 R .818 F .844, caliber .889, mean |log r ratio| .184.

| id | idea (source) | mechanism | result | verdict / revisit if |
|---|---|---|---|---|
| L28 | Close small gaps (owner) | the truth walked on from each of v5's 99 open ends inside the frame: 76 end there too, 16 cross a gap back onto v5 (14 onto a vessel's side; 0.4-15 µm, mostly within 40° of straight), 7 run on into vessels v5 missed. Joining each end to the nearest piece of another vessel ahead, no signal asked, cost = gap in widths × (1 + angle / 30°), loops under v2's short-loop rule refused | within 1.5 widths: every join the truth checks is right (2 made; 3 more refused as loops, each an end beside its own network: one vessel traced twice, or a spur past its own junction); 2 widths adds 2 joins of false spurs onto vessels; 3 widths 3 joins where the truth ends, 4 widths 6. F .8435 (±0: each join is a few µm) | kept at 1.5 widths as v6, the default. Scored by length, a join is invisible; what it changes is the count of segments and ends (interior ends per junction 1.75 → 1.68). The longer gaps (most of the 16) need evidence the gap does not hold: revisit with the side-by-side duplicate merge (the loops refused here) and with a second stack |
| L29 | Limit width growth (owner) | each edge's width points cut, from either end, to the one before plus c µm of radius per µm (`evidence.WIDTH_GROWTH`, every version); a tip like any point. A growth ratio per width was tried first: it compounds, ×2 per width still allows ×12 over 10 µm, and left the worst funnel | c 0.2 / 0.3 / 0.5 / 0.75: caliber .890 / .888 / .888 / .888, |log| .185 / .185 / .184 / .184 (noise: L22). At 0.5 the worst tip falls from 8.7 to 5.0 times its vessel's median width (99th percentile 6.8 → 3.1), no step over the limit | kept at 0.5: the widths a person set break it between under 1% of neighbouring points. A stricter cap at tips (none wider than the point before) was dropped: the person's own interior tips are over 1.5× the point before in 12% of cases, so it would contradict the truth. The truth inherits v5's widths wherever the person agreed them, so it cannot score a width limit fairly; judge it by eye (`docs/v6-gaps-and-funnels.png`) |

## The scorer reads a vessel from the graph (owner, 2026-12-08)

With the model a graph of points and links (`vascular/4`), the scorer reads a vessel from a tip or a junction to the
next through its points, where it read an edge as its file cut it: two edges meeting at a point no third joins are now
one curve. The owner accepted the reading that day. Every number above this section was measured under the old
reading; the two are not one series. Re-measured on the same locked model (frontal r1, the same dataset SHA),
`python3 lab/run.py vascular --truth drive --write`:

| version | precision before → now | recall before → now |
|---|---|---|
| v6 | .8708 → .8701 | .8178 → .8169 |
| v5 | .8713 → .8706 | .8176 → .8167 |
| v4 | .8599 → .8591 | .8326 → .8317 |
| v3 | .8575 → .8568 | .8326 → .8317 |
| v2 | .8646 → .8638 | .8248 → .8238 |

The order of the versions is the same. Once the stored files are uploaded in the new format the truth's SHA changes,
and the same command records them again.

## Screening variants on crops (2026-12-10)

Can a variant be judged on a few crops of each stack instead of the whole stack, to try many more? Measured on 25
variants: v2-v6 and v6 with one constant changed either way (`BACKGROUND_UM`, `SIGNAL_OVER_NOISE`, `SPUR_WIDTHS`,
`ISLAND_WIDTHS`, `NETWORK_WIDTHS`, `CANDIDATE_BELOW`, v5's `ISLAND_UM`, v6's `GAP_WIDTHS`, v4's `RIDGE_SHARE`, v2's
`BRIDGE_SIGNAL`), each scored on the four stacks and both truths as `lab/run.py vascular` does, and on crops scored
inside their core only: 3 random cores per stack (256 px, halo 48 px) plus each Fable tile. F1 pools tp, fp and fn over
every truth; the owner's stack carries 74% of the full score's truth length and Fable's tiles the rest, so every number
here is indicative. 7 variants are clearly worse than v6 (full F1 more than .005 under it); 17 tie it; a variant is
dropped by a screen when its screen F1 is under v6's by more than a margin m.

| ID | Direction | What it does | Result | Verdict |
|---|---|---|---|---|
| L30 | Plain crops | the version run on the crop alone | the crop's answer agrees with the full stack's inside the core at F1 .76 (halo 0 / 24 / 48 / 96 px: .71 / .76 / .76 / .77); Spearman with the full score .58-.67; at m = .01, 5-6 of 7 worse dropped and no tie, over three seeds and 6 crops; 255 s for 150 screens, about 7× faster than the full run end to end | a usable screen, but `noise_slice` normalises each slice by its own MAD and keeps a slice by its own 99.9th percentile, so a crop runs a different algorithm |
| L31 | Seeded crops | the same crops, with the stack's flatten, ridge map and masks computed on the full stack and cut to the crop (the field medians and percentiles v2-v4 take are still the crop's own) | agreement .92 (core 128: .74); Spearman .68-.78; at m = .01, 5-6 of 7 worse dropped and 0-1 of 17 ties; at m = 0, 6-8 ties dropped. The one worse variant always kept, `SPUR_WIDTHS=4` (full −.012), is −.032 on the owner's crops and +.020 on the tiles, which hold half the crops' truth: a weighting miss, not a reach one. The crop runs are 12-15× faster than a full run; end to end, 353 s for 125 screens (4.3×), since each worker rebuilt the prefix (a full run per stack) and the `BACKGROUND_UM` variants rebuilt it again | kept as the screen (`screening-many-variants`), with the crops weighted as the full score weights the truths; the full score still decides. Seeding buys fidelity, not more catches at this margin |
| L32 | `lab/screen.py` | L31 as a lab command (req/lab/screen): the seeds computed once per stack and per value of the constants that feed them (`SEEDED_BY`), each truth's crops weighted so v6's add up to its full count; 3 random cores per stack plus the tiles, 8 crops | weighting turns the miss around: `SPUR_WIDTHS=4` (full −.012) is now caught at every margin, and v2 (full −.001) is the tie dropped at m ≤ .01 (crop −.010). `prove` picks m = .02: 5 of 7 worse dropped, no tie. The crop pass is 259 s of CPU for 25 variants against 1102 s in full (4.3×). End to end, `run` dropped 5 and scored 20 in full, 1115 s against 1102 s for the full score alone: on a family where most variants tie, a screen saves nothing | kept; a screen pays where most variants tried are clearly worse (a random search over wide ranges), and its proof says so before a search spends the time |

Also measured: v6 spends 8.0 of its 8.6 s per stack in v2's and v3's stages and 0.6 s in v4-v6's own, so a variant of a
late cut-off re-runs in under a second with that prefix cached, its output the full run's. `SIGNAL_OVER_NOISE` at 1.0
and 2.5 gave v6's output unchanged: no slice of the four stacks sits near its bar.

## The originals' empty depths (owner, 2026-12-15)

The owner went back from the CD31 crops to the uncropped originals (30 slices, DAPI + CD31). The corrected model on
frontal r1 carried over unchanged: that crop is slices 1-12 of the original's CD31, pixel for pixel. The owner's rule:
the depths once cut away should give the model nothing, unless a vessel lies very close to the cut. Every number here
is on frontal r1 against that model, not yet locked, so scored directly (`lab/run.py --truth drive` reads only
locked models), and on the other three originals against the Fable labels (L1), re-keyed to them: indicative only.

| id | idea (source) | mechanism | result | verdict / revisit if |
|---|---|---|---|---|
| L33 | The vessel slab (owner) | `noise_slice` puts each slice in its own noise units, so the blur and noise below the vessels read as signal: on frontal r1 slices 13-17 pass `SIGNAL_OVER_NOISE` (99.9th percentile 9.3 down to 4.7 units) and pull the vessels' depths and widths. Each slice's share of pixels above `SEED_SIGMA`; the run of slices around the richest keeping at least `SLAB_SHARE` of its share; v6 on that run alone, depths moved back into the whole stack | the half-peak run gives the owner's own cuts on frontal r2 and ca1 r1, one slice more on frontal r1 and three more on ca1 r2. Frontal r1: v6 on the crop P .853 R .845; v6 on the original .793 / .781; v7 (½) .838 / .820; ¼ .830 / .815; ¾ .853 / .845. Centerline below the owner's cut: v6 49 µm, v7 24 µm, the truth none. Fable labels, v6 → v7: ca1 r1 P .670 → .770 R .672 → .680; ca1 r2 .540 → .562, .776 → .791; frontal r1 .881 → .942, .907 → .893; frontal r2 .843 → .859, .844 → .850. 21 s a stack against v6's 15 s, 6 s of it the slab's own pass | kept at ½ as v7, the default: the profile's width at half its maximum, measured on the stack. ¾ matches the crop on frontal r1 only because it gives its cut; on frontal r2 it breaks the slab at slice 18, whose share dips below ¾ of the peak. The rest of the gap to the crop (−.015 P, −.025 R) is the one slice past the cut (index 12, 99.9th percentile 12.3): revisit with a second locked stack, and with a depth estimate that discounts a slice by how much of its signal is the blur of the slice above |

## Every drawn vessel in the model, its probability a hint (owner, 2026-12-15)

[the model-hints design](https://github.com/missingbulb/RaunTruth/blob/7ee04c078097932eb1b322531ac97a73453022e1/docs/future-directions/model-hints/README.md): a version's run is now `{model, hints}`, and every edge it traced is
in the model, the faint ones included; each link's hint is the share of its edge's centerline inside the confident
mask. Nothing else in any version changed: on the lab's four stacks, the internal output of every version hashed the
same before and after the faint passes were renamed, and the new model with its links under `FAINT_BELOW` taken out
is the old model bit for bit (20 answers). The scores move only because the faint vessels are now scored as vessels.
Measured with `lab/run.py vascular --write --truth drive`; "before" is the code before this change scored on the
same truth (the people's file on Drive has changed since the row above, so its numbers are not this row's before).
v7 came from main after this change: its "before" is main's committed v7 metrics, scored on the same truth file (its
SHA-256 unchanged); its subset check is against the model its own confident edges make (5 answers, identical).

| version | precision | recall |
|---|---|---|
| v7 | .8376 → .8023 | .8196 → .8214 |
| v6 | .7932 → .7300 | .7812 → .7826 |
| v5 | .7942 → .7308 | .7812 → .7826 |
| v4 | .7703 → .6671 | .7928 → .7942 |
| v3 | .7659 → .6641 | .7953 → .7967 |
| v2 | .7654 → .6633 | .7902 → .7916 |

Precision by the probability the hints give, each band's links scored alone against every truth of the lab's corpus
(the people's file and the lab's provisional labels, pooled; indicative: a band's links are scored without the rest
of the model, so a vessel split between bands is judged in pieces). No link fell between 2/3 and 1; links drawn
across a gap take the probability of the edge they are joined into.

| version | 1.0 | 1/3-2/3 | under 1/3 |
|---|---|---|---|
| v7 | .81 (12530 µm) | .22 (210 µm) | .05 (381 µm) |
| v6 | .76 (12742 µm) | .13 (536 µm) | .05 (588 µm) |
| v5 | .76 (12723 µm) | .13 (536 µm) | .05 (588 µm) |
| v4 | .74 (13216 µm) | .10 (710 µm) | .02 (1328 µm) |
| v3 | .74 (13378 µm) | .10 (710 µm) | .02 (1328 µm) |
| v2 | .73 (13306 µm) | .10 (710 µm) | .02 (1328 µm) |

The faint vessels are mostly not vessels: the probability separates them well, which is what the page's Doubts step
(`DOUBT_BELOW` = .5) relies on.
