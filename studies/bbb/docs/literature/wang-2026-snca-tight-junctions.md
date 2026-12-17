# Wang et al. 2026 — endothelial α-synuclein loss, tight junctions and BBB leakage

- **Title:** *Senescence-Associated Loss of α-Synuclein in Brain Microvascular Endothelium
  Compromises Tight Junctions and Disrupts Blood–Brain Barrier Integrity*
- **Authors:** Ziwei Wang, Yoichi Takami\* (\*corresponding), Cheng Wang, … Koichi Yamamoto.
  Department of Geriatric and General Medicine, The University of Osaka.
- **Venue / id:** *Aging Cell* **25**:e70770 (2026), received 1 May, accepted 6 Oct 2026. DOI
  [10.1111/acel.70770](https://doi.org/10.1111/acel.70770). Table S4 (antibodies) and Figure S6
  are in the Supporting Information at the publisher.
- **Licence (as printed, p. 1):** "open access … Creative Commons Attribution License" (CC BY).
- **PDF:** kept in the study's Drive `Literature` folder as `Senescence-Associated Loss of
  α-Synuclein in Brain Microvascular Endothelium Compromises Tight Junctions and Disrupts
  Blood–Brain Barrier Integrity.pdf`, not in the repo. In the owner's copy the Figure 6 caption
  has no text layer; the panels were read from the page images.

## What it gives the study

Mostly cell biology. Its value here is one short method (§2.17) that is the closest published
recipe to the brief's *mean IgG intensity outside*, and a set of fold changes to expect.

1. **A 2D CD31 + endogenous IgG recipe, step by step.** The CD31 channel is smoothed (Gaussian
   **σ = 1 px**), **Otsu**-thresholded, objects **< 5 µm²** discarded and **lumens filled**. The
   mask is **dilated by 10 µm** to make a **perivascular annulus**; beyond it is "distal
   parenchyma". The readout is **mean IgG intensity in the annulus, excluding the CD31⁺ mask**,
   normalised to the control mean. A custom FIJI macro, no manual ROI. This is the lab
   protocol's 2D route with a distance band added, and it differs from the brief in three
   places: a size floor (the brief forbids one), a 2D lumen fill, and **no IgG threshold at all**:
   it reports intensity only, never an IgG-positive fraction.
2. **Only the 0–10 µm band is reported.** Distal parenchyma is defined but no result for it is
   shown. Their single band covers the brief's 0–5 and 5–10 µm bands; nothing published here
   says how IgG falls off beyond 10 µm.
3. **Fold changes to sanity-check a group difference against**, read by eye off Fig 6B and 6H
   (bar heights, ±10%; mean ± SEM, one point per mouse), perivascular IgG relative to control:
   - 12-month *Snca* KO vs WT (n = 6/genotype): cortex ≈2.5×, hippocampus ≈13×, striatum ≈4.3×.
   - 80-week vs 8-week WT (n = 7/group): cortex ≈2.1×, hippocampus ≈4×, striatum ≈4.3×.
   - 9-week KO also differed (Fig S6A); its values are only in the supplement.

   The control images show almost no IgG, so these ratios sit on near-zero baselines and swing
   widely (the 13× is one region on a dim WT); a *Gtf2i* effect of a few-fold would be in the
   same range, an effect of tens of percent would be small beside them.
4. **Perfusion and the vessel mask.** The IgG sections come from the brains of the FITC-dextran
   assay: perfused with **1 mL D-PBS**, then 2 mL of 40-kDa FITC-dextran, fixed **without a
   wash**. So lumens were briefly flushed and then filled with tracer. Because the CD31 mask is
   excluded from the readout, intravascular IgG never enters the number; the paper does not try
   to measure an "inside" compartment.

**What it does not give:** no 3D analysis, no objective NA, pixel size, z-sampling or optical
section thickness for the IgG images (40× on an Olympus FLUOVIEW FV4000, identical IgG settings
across groups, 50 µm coronal cryosections); no absolute intensities, volume or area fractions,
or vessel fraction; no IgG threshold or controls for one; no validation of the CD31 mask. The
FITC-dextran vessel mask was taken from the tracer itself, which the authors acknowledge, and
the 12-month sections could not be restained for a vessel marker.

## The authors' points that bear on the study

- The endogenous-IgG readout is offered as a **tracer-independent** leakage index that agreed
  with FITC-dextran in the same mice: support for endogenous IgG as the study's leakage surrogate.
- They call their permeability data "image-based rather than homogenate-based", because fixation
  followed tracer perfusion directly.

Left out: the HBMEC culture work, transcriptomics and proteomics, BACE1 and NO signalling,
tight-junction and p53 quantification, which answer none of the study's questions.
