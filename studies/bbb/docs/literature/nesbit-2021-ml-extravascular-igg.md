# Nesbit et al. 2021 — automated extravascular IgG with a learned vessel mask

- **Title:** *Automated Quantitative Analysis of ex vivo Blood-Brain Barrier Permeability Using Intellesis
  Machine-Learning*
- **Authors:** Michael Nesbit, John C. Mamo, Maimuna Majimbi, Virginie Lam, Ryusuke Takechi (Curtin
  University, Perth).
- **Venue:** *Frontiers in Neuroscience* 15:617221, Brief Research Report, 16 April 2021.
  DOI [10.3389/fnins.2021.617221](https://doi.org/10.3389/fnins.2021.617221). Supplementary Figure 1
  (thalamus/hypothalamus examples) is at the publisher.
- **Licence (as printed):** Creative Commons Attribution License (CC BY).
- **PDF:** kept in the study's Drive Literature folder as `Automated Quantitative Analysis of ex vivo
  Blood-Brain Barrier Permeability Using Intellesis Machine-Learning.pdf`.

## What it gives the study

The nearest published analogue to our pipeline: **unperfused** mice, endogenous IgG, a vessel channel,
a **spinning-disk confocal**, and the explicit goal of measuring IgG only outside the vessels. Its
choices are the 2D baseline our 3D route has to improve on.

- **Perfusion, the brief's open item.** The authors argue *against* perfusion: chilled PBS/fixative,
  artificial intravascular pressure and prolonged anaesthesia may themselves confound subtle BBB
  changes. Their animals were exsanguinated by cardiac puncture and the brain snap-frozen, not
  perfused. Their "no leakage" example (Fig. 2Ai) shows that IgG then **fills the vessels brightly**:
  in an unperfused animal intravascular IgG is the strongest IgG signal in the field, so V must be
  right or it lands in X. This is the case our "inside" metrics and our synthetic intravascular-only
  test are about. (Exsanguination removes some blood; the paper does not say how much IgG it leaves.)
- **Vessel definition.** A **basement-membrane** marker (laminin-α4), not an endothelial one, and
  segmented by a trained pixel classifier (ZEN Intellesis, "Basic Features 33" + conditional random
  field) rather than a threshold. Their Fig. 3 argues the point we will meet with CD31: vessel
  intensity varies so much that one global threshold either over- or under-segments capillaries. They
  report laminin-α4 had no non-vessel staining and marked every DAPI-identified vessel — a claim, with
  no number.
- **Lumens are filled.** The vessel class uses **Fill holes**; the extravascular class is the
  classifier's background, **eroded by 1 pixel** as a buffer so vessel-edge IgG is not counted as
  extravascular. That buffer is the 2D ancestor of our excluded boundary band (our pixel is far
  smaller, so one pixel there ≈ 0.35 µm; our band should be set in µm).
- **IgG threshold rule:** set **by eye from a line profile**, a fixed value between background and
  signal ("if background never exceeds 2,000 and IgG is around 5,000, choose 3,500"), applied with a
  lowpass 3 smoothing and an optional ~5 µm² minimum object area. No negative/no-primary control, no
  per-batch rule, no sensitivity analysis. Our "one approved threshold per batch" is already stricter.
- **Their primary metric is not ours:** parenchymal IgG **summed intensity divided by laminin-α4
  (vessel) area** (Fig. 2Axiii; µm²), plus area and area %. Normalising by vessel area couples the IgG
  outcome to the vessel segmentation; our endpoints normalise by Vol(X) and keep denominators beside
  them.
- **Fully 2D.** Stacks are max-projected because Intellesis could not segment 3D. Exactly the
  limitation the lab protocol flags and the brief removes.

**What it does not give:** any accuracy of the vessel segmentation against manual annotation (none
measured; "precisely" is asserted from example images); any intravascular IgG measurement; distance
bands; group-level magnitudes (Fig. 2Axiii is three example categories, not cohorts); anything on
Gtf2i or Williams syndrome.

## Supporting detail

- **Acquisition:** 20 µm cryosections (snap-frozen, post-fixed 10 min 4% PFA), PerkinElmer UltraVIEW
  Vox spinning disk, Hamamatsu EMCCD, **20× NA 0.95**, 1,000 × 1,000 px over 346 µm (**0.346 µm/px**),
  **21 planes at 1 µm z-step**, ≥5 random fields per animal in hippocampus and cortex. Our 60× stacks
  are ~2× finer laterally.
- **Training:** ~10 images from the experimental set, sparse brush labels, focused on vessel/background
  boundaries and weak signal, iterated on the classifier's low-confidence map.
- **Reproducibility (Table 1, the only quantitative validation):** 14 images run three times; CV of
  the summed extravascular intensity **2.4–11.4%**. This is repeatability of re-running the workflow
  (re-training, presumably), not accuracy.
- **Versus their manual route:** on one example (Fig. 2B), manual Magic-Wand selection gave mean
  intensity **3,495** (near background), the automated route **6,012** — one image, no statistics.
- **Fig. 2Axiii by eye:** none ≈ 0, mild ≈ 8,000, severe ≈ 70,000 (± ~25,000) SUM intensity per µm²
  laminin; read off a bar chart, n unstated, units their camera's.
- **Fig. 2 as a picture of what to expect:** mild leakage is a small IgG cloud hugging one vessel
  segment; severe leakage is large diffuse clouds along vessels. Diffuse perivascular IgG directly
  against a bright vessel is the case where boundary placement decides inside vs outside.

Left out: the ZEN click-by-click setup beyond the parameters above, staining dilutions, background on
exogenous dyes.
