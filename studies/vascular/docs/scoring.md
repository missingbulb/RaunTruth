# How a vessel model is scored against ground truth

The report behind `score` and `SCORING` in [`../algorithm/vascular.py`](../algorithm/vascular.py), written by
following the `designing-a-scoring-method` skill on 2026-11-18 and switched to on the owner's word the same day;
its tiers made symmetric on 2026-12-07 (§8).
The next change to the scorer starts here. Tests: [`../algorithm-tests/test_scoring.py`](../algorithm-tests/test_scoring.py).

## 1. The owner's directions, verbatim

- "hypothesizing on many 'error types' and 'matching types', which need to award any forward progress, and not
  discount an advancement with a bad 'still not right, score zero' which does not help us move forward. Use the
  literature and append that with more online research on how other algorithms are scored (whether for ML training
  or otherwise for regular algorithms)."
- "when you score, you should not differentiate between 'what a person added' vs. automatically extracted - the GT
  is GT. You should assume it's right. You should not read into the origins of an element in GT. 'A person marked
  X' is not a worthwhile point of scoring. You can say 'An element marked as undecided' to be scored somehow, but
  it's not the origin of the marking that matters."
- Unit: "µm of centerline" (chosen over whole vessels).
- "Let's eliminate the notion of candidates. The model either says there's a vessel or not. 'Candidate' is a UI
  notion that can be avoided here."
- "Fragments are not to be judged. This is an implementation detail of the finder. We should only care about the
  3d model we extract in the 3d space. Similarly - lying in the right spot is the same as having the same width:
  there's a 3d overlap of the models."
- "GT UI should decide if it adds the vessel to the model or not. The GT cannot have 'maybe approved' notion.
  Let's approve them in the UI." (`req/vascular/model/no-undecided`)
- Depth: "Full 3D. But in order to give the scorer a chance to 'improve' perhaps you can add a 'twice the diameter'
  leeway on the GT to allow matching with the results, and give it half the score (and perhaps another tier with
  1/4)."
- Widths: "We don't 'give it width at submit' - the width exists from the first second the model exists. There's no
  vessel without width. If you're asking what the default is - we can talk about that (I assume that if the user
  adds a vessel by connecting to another one - you can take that width. Otherwise take the image average, or
  something like that)." (`req/vascular/model/every-width`)

**The shapes.** Answer: one `vessel-model/2` dict as a version returns it (nodes x, y µm, z slices, r; edges with
via points carrying `r`, state `vessel` or `candidate`). Ground truth: a corrected `vessel-model/2` submitted from
the page, read from the three real files (edges `accepted`, `rejected`, `vessel`; `z_step_um` 1; 77, 39 and 62 of
their vessel edges carry no `r_a`/`r_b`). `proposed`, `drawn`, `confidence`, `checked_junctions` and
`reviewed_regions` are never read. **Unit counted: a µm of vessel centerline in the image plane.**

## 2. Error types and matching types

F is the harmonic mean of precision and recall; each row is pinned by a perturbation test.

| Error | Severities tested | Movement | How |
|---|---|---|---|
| vessel missed | 1, 3, 6, 9, all | F falls with each | its µm are fn |
| vessel invented | 1–3 vessels; 5, 20, 60 µm | F falls with each and with length | its µm are fp |
| found in part; a gap | 80, 50, 20 %; gap 1–20 % | by the missing length, nothing more | per-µm credit |
| offset in the plane | 0.2 to 32 µm | most of the credit when slightly off, falling smoothly to 0 | disc overlap, then the tiers |
| offset in depth | 0.5 to 16 slices | the same, by the µm between slices; left out when the file has none | 3D distance |
| whole answer scaled | ×1.01 to 1.2 | falls smoothly | — |
| too thin | ×0.9 to 0.25 | fn grows as 1 − (r/R)² | the truth's disc is partly uncovered |
| too wide | ×1.1 to 8 | fp grows; the excess within twice the diameter counts half | the answer's disc lies partly outside |
| near miss (tubes do not overlap) | beside the tube at 1.5, 3, 4.3 radii | ½ within twice the diameter, ¼ within four times, then 0 | tiers |
| cut into more edges, or fewer | 2, 3, 7 pieces, either model | **no change** | no term reads edges |
| traced twice | 1, 2 extra tracings | each extra is fp, no extra tp | sharing per truth vessel |
| crossing vessel | 90°, same and other depth | found only where the tubes meet; 0 at another depth | 3D overlap |
| answer's candidate | true or false | not part of the model: as if absent | state |
| empty answer / the truth itself | — | F = 0 / F = 1 | — |
| truth states | accepted, vessel, rejected, candidate | the first two are vessels, the others are not | state only |
| truth vessel without a width | joined to a vessel; alone | takes the joined vessel's, else the model's mean | `_give_widths` |
| a width a person set (`width.um`) | — | is the vessel's width | — |
| damaged area (excluded) | — | left out on both sides | — |
| reordered or flipped edges | — | no change | — |

| Matching, strongest first | Worth per µm |
|---|---|
| the tubes coincide (place, depth, width) | 1 |
| the tubes overlap in part | the share of the judged disc inside the other tube |
| outside the truth's tube, inside it widened to twice its diameter | ½ of that share |
| inside four times its diameter | ¼ |
| further | 0 |

## 3. Sources (all read 2026-11-18)

The study's own literature reports aggregate metrics only; the one tracing-against-manual figure is Ji 2021
(> 0.95 accuracy, 3 connectivity errors in 2,133 segments).

| Source | Read how | Taken | Turned down |
|---|---|---|---|
| Citraro, Koziński, Fua, *Towards Reliable Evaluation of Algorithms for Road Network Reconstruction*, ECCV 2020 — https://arxiv.org/pdf/1911.12467 | PDF text read | matching must be one-to-one or a doubled road goes unseen → traced twice counts once; its review of the blind spots of CCQ, TLTS, APLS, JUNC | sampled paths; its junction score; its broken-path worth Σl²/l² (the owner: fragments are not judged) |
| Mayerich et al., *NetMets*, BMC Bioinformatics 2012 — https://pmc.ncbi.nlm.nih.gov/articles/PMC3355337 | page fetched, summarised by the fetch tool | both directions (false negative and false positive rate) per length, the fibre's own radius as the scale, resampling finely | its Gaussian envelope (a free σ); its all-or-nothing connectivity graph |
| Shit et al., *clDice*, CVPR 2021 — https://arxiv.org/abs/2003.07311 | search summary only | centerline-in-tube precision and recall | hard inside/outside; needs masks |
| Kirchhoff et al., *Skeleton Recall Loss*, 2024 — https://arxiv.org/html/2404.03010v2 | page fetched, summarised | recall of the truth's centerline as the per-length quantity | Betti-number errors (integers: no partial credit) |
| DIADEM metric — https://diadem.janelia.org/metric.html | page fetched, summarised | depth treated apart from the plane (considered, see §5) | all-or-nothing node matching; trees only |
| Heipke, Mayer, Wiedemann 1997, completeness / correctness with a buffer | search summary only, and Citraro's account (read) | length-weighted precision and recall | a hard buffer |
| APLS (SpaceNet), TLTS | Citraro's account (read) | — | blind to duplicates; sampled routes |

## 4. The design

```
tubes(model) = its vessel edges walked in 0.5 µm steps: centre (x, y µm; depth = slice × z_step µm), radius
held(k)      = area(answer's disc ∩ truth's disc at k × its radius) / area(the judged disc)
               the truth's disc when a truth step asks how much of it is found,
               the answer's when an answer step asks how right it is;
               centres apart by the 3D distance across the other's centerline; the best of the 8 nearest steps
credit       = held(1) + ½·(held(2) − held(1)) + ¼·(held(4) − held(2))
tp = Σ truth µm × credit          fn = truth µm − tp
fp = Σ answer µm × (1 − credit × share)
share: the answer's µm reaching one truth vessel (a run of edges between junctions) are held to the µm found of it
```

- **Place and width are one measure.** No tolerance constant: the reach is the vessels' own radii. The tiers
  (1, 2, 4 × the truth's diameter at 1, ½, ¼) are the owner's; the step (0.5 µm) only sets the resolution.
- **Why µm and not volume**: a step's share is multiplied by its length, so an artery does not outweigh a hundred
  capillaries, and the totals read in MEASURE's unit.
- **States**: answer `vessel` (and `accepted`) edges are its model, `candidate` is not. Truth `accepted` and
  `vessel` are vessels anywhere, `rejected` and `candidate` are not; excluded polygons are dropped on both sides.
- **Widths** (`req/vascular/model/point-widths`): on the points. A curve point, a tip and a node only two edges
  meet each carry one, its `width.um` a person set (`walls`, `nudge` or `measured`), else its `r`; a junction carries
  none. Between two width points the radius runs straight; from a junction to the nearest width point it is that
  point's; an edge between two junctions with no point between reads the junctions' `r`. An edge with no
  width still takes the radius of the vessels it joins at the shared points, else the model's mean by length.
- **Provisional labels** (`tiles`): inside the judged tiles, the vessels are the curves judged vessel and the lines
  drawn as missed, at a capillary's 2.5 µm radius, no depth; `not` and `unsure` are not vessels.
- **Chance level** (one stack's v5 against another stack's truth): F 0.013 with the tube alone, 0.030 with the
  half tier, **0.055 (max 0.083) as shipped**. The leeway is what raises it; depth ignored would give 0.079
  before any tier.

## 5. Turned down

- Counting whole vessels with a "within 2.5 µm over half its length" rule (the scorer before): two thresholds, and
  a 3 µm stub weighed as a 200 µm vessel.
- The first proposal's distance kernel with separate direction, one-piece and width shares
  (P .786 R .770 for v5): three free constants, and it judged fragments.
- A softer depth (counted half, or ignored): raises v5's F by .02 / .05 and chance two- to sixfold; the owner chose
  full 3D with the tiers.
- Taking the answer's width where the truth has none (place only): replaced by the owner's default rule.
- Junction and COUNT terms, `checked_junctions`, Betti numbers, APLS, the answer's `confidence`.
- Pure volume overlap (a tube traced twice is one volume): it would let a doubled vessel double MEASURE for free.

## 6. Validation

- **Perturbation tests**: 22, on drawn networks, every row of §2. **Mutations**: 14 (no tiers, one tier missing,
  tiers at full worth, depth ignored, candidates as vessels, rejected as vessels, twice counts twice, width ignored,
  hard in/out overlap, step-to-step distance, excluded ignored, a bare vessel never takes its neighbour's width, a
  person's width not read, tiles unclipped): each fails a test.
- **The truth against itself**: exactly 1 on all three files. **Ceiling**: the truth's accepted edges alone score
  P 1.000, R .886–.901, F .94–.95.
- **Real runs** (3 corrected stacks; `python3 lab/run.py vascular --truth drive`). **Marked down (owner,
  2026-11-30)**: these ground-truth files carried the algorithm's own widths, which no person approved, so every
  version was scored against its own widths and the precision below is too comfortable. It is no bar a new version
  must pass; the files go, and the numbers stand only as a record of how the versions ranked:

  | | before (edges) P / R | tp / fp / fn (µm) | P | R | F |
  |---|---|---|---|---|---|
  | v5 | .925 / .852 | 31,204 / 6,349 / 7,122 | .831 | .814 | .822 |
  | v4 | .912 / .858 | 31,385 / 6,900 / 6,941 | .820 | .819 | .819 |
  | v3 | .877 / .858 | 31,259 / 7,658 / 7,067 | .803 | .816 | .809 |
  | v2 | .880 / .857 | 31,008 / 7,620 / 7,318 | .803 | .809 | .806 |

  The ranking v5 > v4 > v3 > v2 is the one before (which tied v2 and v3) and held under every variant tried (no
  tiers, depth half or ignored, candidates counted). The numbers are lower than before because a vessel half found
  is half credit and because 17 % of v5's own length lies outside every truth tube.
  Without the tiers: v5 .778 / .751, v4 .766 / .754, v3 .750 / .751, v2 .747 / .743.
- **How far to trust them**: the truth is three corrected **v5** models (904 of 1,096 truth edges are v5's own
  curves and widths), so any scorer favours v5, and v2–v5 share one tracer, so offsets and widths are exercised only
  by the vessels added in correction. On the provisional labels (a model's, widthless, flat) v5 scores P .646
  R .521: every traced vessel in a tile the judge did not list is false there, and every label is given one radius;
  not a number to steer by.
- **Where it breaks** (seen on frontal r_1 over the max projection): several vessels added in correction run
  2–4 µm beside the tracer's tube for the same bright vessel; the truth one is then mostly missed and the tracer's
  mostly false, softened to a half or a quarter by the tiers. By "the GT is right" that is the correct reading.

## 7. Open

- The default width of a drawn vessel ("we can talk about that") is the scorer's fallback too; if it changes in
  the page it changes here.
- COUNT and junctions are not rewarded (fragments are not judged); a missed junction costs only its branch's length.
- The pairing was checked against an optimal one-to-one assignment only for the first proposal (0.3 % apart).

## 8. Symmetric tiers (2026-12-07)

**What was wrong.** The tiers widened only the truth's tube. An answer step was judged by its disc inside the truth's
tube widened 1, 2, 4 times, but a truth step was judged by the answer's disc inside the truth's *own* widened disc,
which gave a tube drawn too thin no leeway at all. At exact centres, a tube ×1.2 too wide lost 0.15 of each µm while
one ÷1.2 too thin lost 0.31. On the owner's first corrected stack with widths a person set (frontal r1), every radius
of v5 ×1.2 raised F 0.767 → 0.792 while its widths agreed worse with the truth's (median |log ratio| 0.108 → 0.198),
so no width estimator could be told from plain widening.

**The change** (the owner chose it over a width-only symmetry and over leaving it): a step of either model is judged
by its own disc inside the *other* model's tube widened by the same tiers. A tube too thin by a factor now misses what
one too wide by that factor invents. tp is still counted on the truth's side, so the two give the same error, not the
same F.

**Validation.**
- Tests: too thin ×0.5 leaves 0.375 of the truth unfound, as too wide ×2 leaves 0.375 of the answer wrong; on one
  vessel, thin's fn equals wide's fp at ×1.1, 1.3, 2 and 4; swapping truth and answer swaps fp and fn at every
  distance of a near miss; credit stays continuous as a tracing nears (sampling twice as finely halves the largest jump).
  The two new assertions failed on the old scorer.
- Widening no longer pays (frontal r1, F): v5 .799; ×0.8 .755, ×0.9 .782, ×1.1 .804, ×1.2 .804, ×1.3 .801,
  ×1.5 .792; v5's centerlines with the truth's radii .833 (before: v5 .767, ×1.2 .792, truth's radii .827).
- Chance level (another stack's v5 against this truth): F .067-.091, before .051-.068: the leeway now reaches both ways.
- Every version re-measured (`python3 lab/run.py vascular --truth drive --write`), one stack:

  | | before P / R / F | after P / R / F |
  |---|---|---|
  | v5 | .805 / .731 / .767 | .816 / .783 / .799 |
  | v4 | .796 / .746 / .770 | .806 / .798 / .802 |
  | v3 | .793 / .746 / .769 | .804 / .798 / .801 |
  | v2 | .801 / .740 / .769 | .811 / .792 / .801 |

  The versions still tie. The truth was corrected from v5's model, so it favours v5's centerlines (§6, Bias).

## 9. Placement within resolution, width apart (2026-12-07)

**What was wrong.** On the owner's ground truth, 1,300 µm of v5's 2,145 µm lost was on truth it partly covers, a
median 0.57 µm off; 196 of the 240 truth edges are accepted proposals whose points came from an extraction. Moving
the truth itself onto the image's ridge costs it 3 % (across) and 5 % (in depth) of its own F, so placement finer than
about a pixel is not something this truth can settle. Width was folded into F through the tubes' overlap, where it
still paid v5 for being slightly wide (median ratio 1.045).

**The owner's direction** (verbatim): "An empty model should score 0, an exact model should score 100%, but a model
that is just missing the real locations by half a micron should score very high. … score more leniently, but in a
way that would still show imperfections, so that improvements would still be possible."

**The change** (the owner chose it): a step is found or right by its distance to the other model's nearest
centerline: in full within one pixel across (read from the file) and one slice in depth, the instrument's own
resolution; past that, evenly less to none two of the truth's radii further across or three slices further in depth.
Both sides use the truth's radius, so a tracing's width no longer moves tp, fp or fn. Widths are scored apart, on the
truth's steps found at least half: caliber agreement (the share of that length in the truth's diameter class, under 5,
5 to 10, over 10 µm) and the mean |log(answer's radius / truth's)| over it.

**Validation** (frontal r1; before = §8's scorer):

| case | before F | after F |
|---|---|---|
| truth / empty | 1 / 0 | 1 / 0 |
| truth moved 0.5 µm | .939 | 1.000 |
| truth moved 1 / 2 / 3 µm | .882 / .770 / .662 | .949 / .794 / .637 |
| truth one / two slices deeper | .813 / .631 | 1.000 / .694 |
| v5 moved 40 µm (chance) | .117 | .057 |

Tests: within a pixel and within a slice score in full; past them every offset costs more the further; a tracing
beside a vessel loses credit evenly to none at two truth radii past the pixel, with fn equal to fp; width changes
leave tp, fp and fn as they are and move the width error, the same too thin as too wide by one factor. Re-measured
(`python3 lab/run.py vascular --truth drive --write`), one stack:

| | before P / R / F | after P / R / F | caliber | mean \|log ratio\| |
|---|---|---|---|---|
| v5 | .816 / .783 / .799 | .871 / .818 / .844 | .889 | .184 |
| v4 | .806 / .798 / .802 | .860 / .833 / .846 | .890 | .184 |
| v3 | .804 / .798 / .801 | .858 / .833 / .845 | .886 | .185 |
| v2 | .811 / .792 / .801 | .865 / .825 / .845 | .884 | .186 |

The versions still tie within noise on one stack. The truth's geometry largely comes from an extraction, so it still
favours the centerlines that extraction drew.
