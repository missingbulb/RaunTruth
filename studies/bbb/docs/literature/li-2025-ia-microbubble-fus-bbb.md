# Li et al. 2025 — intra-arterial microbubbles for focused-ultrasound BBB opening

- **Title:** *Intraarterial microbubble delivery enhances focused ultrasound induced blood brain barrier
  opening in the murine substantia nigra*
- **Authors:** Hsun Li, Yung-Han Lee, Xiao Zen, Mei-Wei Huang, Chia-Wei Liu, En-Peng Ho, Chih-Hsin
  Ou-Yang, Han-I Lin, Chih-An Chen, Yu-Ya Chang, Hao-Li Liu, Chin-Hsien Lin (National Taiwan University
  Hospital and others).
- **Venue:** *Scientific Reports* (2026) 16:1030; accepted 26 November 2025.
  DOI [10.1038/s41598-025-30757-0](https://doi.org/10.1038/s41598-025-30757-0). Supplementary figures at
  the publisher (not read).
- **Licence (as printed):** Creative Commons Attribution-NonCommercial-NoDerivatives 4.0 International.
- **PDF:** kept in the study's Drive Literature folder as `Intraarterial microbubble delivery enhances
  focused ultrasound induced blood brain barrier opening in the murine substantia nigra.pdf`.

## What it gives the study

One of the brief's three named references. Its value to us is a **CD31-mask-then-parenchymal-IgG**
recipe in mice, on **perfused** tissue, and a picture of what a true positive (an opened BBB) looks
like against sham — little else.

- **CD31 segmentation:** ImageJ **Gaussian blur → rolling-ball background subtraction → Analyze
  Particles** to get vessel masks; the threshold method, blur sigma, ball radius and particle size
  window are **not stated**. Everything outside the mask is "parenchyma"; no lumen filling, no
  boundary buffer, no tissue ROI beyond three random 0.04 mm² squares per region. This is the lab
  protocol's route minus the Fill Holes step.
- **IgG outcome:** **mean IgG intensity over the parenchyma** (non-vessel area), no IgG threshold and
  no IgG-positive fraction. That is our "mean IgG intensity, outside" endpoint in 2D. Values are in an
  unexplained arbitrary scale (sham ≈ 0.2; FUS-treated substantia nigra median up to 33.41), so they
  cannot be compared with ours in magnitude, only as contrast: an opened BBB raises parenchymal mean
  IgG by roughly **3–8× over the contralateral side** (e.g. substantia nigra, IA high dose, 33.41 vs
  4.25; IV low dose, 4.51 vs 0.25 — medians from the text).
- **Perfusion:** mice were killed by CO₂ and **perfused with PBS then 4% PFA**. In their sham panels
  (Fig. 3–4) the IgG channel is nearly black, vessels included — what intravascular IgG looks like
  *after* perfusion. If our animals turn out perfused, "inside" IgG would be mostly residual or
  wall-bound, and V-based metrics mean something different than in unperfused tissue (see
  [nesbit-2021](nesbit-2021-ml-extravascular-igg.md)).
- **Spillover warning.** Their contralateral "control" side carried low but detectable IgG in a subset
  of sections, which they attribute to acoustic spillover or "background level". A within-animal
  contralateral control is not a clean zero; for us, it argues for the per-batch threshold being
  fixed from a separate negative control, not from the sample's own quiet region.

**What it does not give:** 3D analysis (single 5 µm optical sections at 20×, NA 0.8, LSM880; pixel size
not stated), any segmentation validation, IgG-positive area or volume fractions, distance bands,
vessel fraction, or anything on Gtf2i or Williams syndrome. Their discussion notes FUS-induced
cytokines could raise parenchymal IgG independently of leakage — a reminder that parenchymal IgG is a
surrogate.

## Supporting detail

- 30 µm cryosections; goat anti-CD31 (R&D AF3628, 1:2000) → AF546; anti-mouse IgG(H+L) AF647 (1:200);
  TH for region identification; acquisition settings held constant across samples; analysis blinded.
- Mice: wild-type C57BL/6, 12–16 weeks (sex not stated).
- In Fig. 4E the yellow arrows mark extravasated IgG as a halo along a CD31 vessel in the substantia
  nigra — the vessel-hugging pattern where boundary placement decides inside vs outside.

Left out: ultrasound physics and parameters, Evans blue, peripheral organs, mortality and haemorrhage.
