# The owner's brief — CD31 + IgG: 3D BBB leakage analysis

The study's Drive root holds the owner's specification as `CD31_IgG_Project_10.12.docx` and the lab's
Fiji/ImageJ protocol, in Hebrew, as a Google Doc (`פרוטוקול אנליזת CD31 ו־IgG ב־Fiji/ImageJ`). This file
carries both in the study's terms so neither has to be reopened; [`IMAGEJ-PROTOCOL.md`](IMAGEJ-PROTOCOL.md)
is the protocol step by step.

## The specification (the .docx), condensed

**Objective.** Native 3D analysis of endogenous IgG and CD31 in mouse brain sections: IgG-positive volume
fraction and mean IgG intensity, each **inside and outside** the reconstructed vascular compartment (four
primary outputs). Extravascular IgG is a surrogate of BBB leakage. Compare *Gtf2i* heterozygous with WT,
genotype-blinded; the animal is the biological replicate.

**Mandatory.**
- Segmentation, measurement and distances on the original 3D z-stack; a maximum projection only for display.
- Keep every reliably detectable capillary, thin branch and weak vessel: **no minimum object size** by default.
- The vascular segmentation is inspected, corrected and approved by a person before IgG is quantified:
  a missed capillary inflates extravascular IgG.

**Input.** Spinning-disk confocal, 60×, CD31 / endogenous IgG / DAPI z-stacks. Confirm format, channel
mapping, bit depth, voxel spacing. Pick a valid z-range and a 3D tissue ROI. DAPI is a tissue reference only.
Denoise for segmentation only; quantify IgG on raw (or uniformly background-corrected) data. Check
saturation, registration, bleed-through.

**Workflow.**
1. **E** — the CD31-positive mask, in 3D, using tubular shape and continuity; disconnected fragments are
   *not* removed automatically (a vessel may leave the volume); uncertain structures are flagged.
2. **V** — the full vascular mask: E plus inferred lumens, constrained (no filling parenchyma enclosed by
   loops, no bridging neighbouring vessels); open lumens flagged.
3. **T** the valid tissue ROI; **X = T − V** the extravascular space; optionally E vs V−E, and an excluded
   boundary band whose volume is reported.
4. **G** — the IgG-positive mask, one approved threshold per acquisition batch; never used to define V.
   Measure every voxel of a compartment *and* positive-only voxels.
5. Optional: distance of each extravascular voxel to the nearest vessel surface (anisotropic spacing),
   bands 0–5, 5–10, 10–20, >20 µm.

**Primary endpoints.**

| Metric | Definition |
|---|---|
| IgG-positive volume fraction, inside | 100 × Vol(G ∩ V) / Vol(V) |
| IgG-positive volume fraction, outside | 100 × Vol(G ∩ X) / Vol(X) |
| Mean IgG intensity, inside | mean raw IgG over all V voxels |
| Mean IgG intensity, outside | mean raw IgG over all X voxels |

Secondary: Vol(E) and Vol(E)/Vol(T); Vol(V) and Vol(V)/Vol(T); Vol(G ∩ ·) per compartment; integrated
IgG; leakage burden 100 × Vol(G ∩ X)/Vol(T); the outside/inside mean ratio (flag a near-zero denominator);
distance bands; IgG clusters; vessel morphology; extravascular positive volume per vessel surface area.
An empty or invalid compartment returns a **missing value with a QC flag, never 0**. Absolute values and
denominators are reported beside every normalised metric, in calibrated units.

**Validation.** Expert-annotated 3D subvolumes (weak capillaries, bright intravascular IgG, diffuse IgG,
loops, edge-truncated vessels); Dice/IoU, capillary recall, missed vessel length, measurement agreement;
a synthetic intravascular-only IgG test for false extravascular calls; threshold sensitivity. A high Dice
alone is not enough. Acceptance numbers are agreed with the researcher before production.

**Open (the owner's list).** Perfusion status, acquisition settings, voxel spacing, achievable lumen
resolution, thresholds and distance bands, to be confirmed in a pilot. No automatic capillary-size exclusion.

**References** (in Drive `Literature/`): Villaseñor 2016 *Sci Rep* (endogenous IgG trafficking at the BBB),
Wang 2026 *Aging Cell* (α-synuclein, tight junctions), intra-arterial microbubbles + focused ultrasound in
the substantia nigra — "methodological references, not fixed recipes".
