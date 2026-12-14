# Villaseñor et al. 2016 — endogenous IgG trafficking by brain endothelial cells

- **Title:** *Trafficking of Endogenous Immunoglobulins by Endothelial Cells at the Blood-Brain
  Barrier*
- **Authors:** Roberto Villaseñor, Laurence Ozmen, Nadia Messaddeq, Fiona Grüninger, Hansruedi
  Loetscher, Annika Keller, Christer Betsholtz, Per-Ola Freskgård, Ludovic Collin\*
  (\*corresponding). Roche pRED Basel, with IGBMC Strasbourg, Zürich, Uppsala and Karolinska.
- **Venue / id:** *Scientific Reports* **6**:25658, published 6 May 2016. DOI
  [10.1038/srep25658](https://doi.org/10.1038/srep25658). Supplementary figures and videos at the
  publisher.
- **Licence (as printed, p. 10):** Creative Commons Attribution 4.0 International (CC BY 4.0).
- **PDF:** kept in the study's Drive `Literature` folder as `Trafficking of Endogenous
  Immunoglobulins by Endothelial Cells at the Blood-Brain Barrier.pdf`, not in the repo.

## What it gives the study

The one reference here that images **endogenous mouse IgG at high resolution in 3D** around single
capillaries, and splits it into compartments by a vessel mask. Four things carry over.

1. **What "inside" IgG is in a perfused WT brain.** The mice were transcardially perfused with PBS
   at 37 °C, then 2% PFA, so the plasma IgG in the lumen is washed out. What remains inside the
   vessel in WT is **punctate IgG in vesicles inside endothelial cells** (the puncta sit in CD31⁺
   cells, not CD13⁺ pericytes), radius **0.2–0.4 µm, most below 0.5 µm**, with per-punctum
   intensity spanning nearly **three orders of magnitude** (Fig 1k,l; 30 microvessels, 3 mice).
   At our 0.1746 µm/px a punctum is about 2–5 px across (our arithmetic). So if the owner's
   animals were perfused, G ∩ V in WT should be **sparse bright puncta in the vessel wall**, not a
   filled lumen; a filled lumen means unperfused or poorly perfused blood. The authors note the
   punctate pattern is **only evident at high resolution** (Supp Fig 2), so whether our 60×
   spinning-disk stacks resolve it is something to look at, not assume. Perfusion status is on the
   owner's open list; this paper is why it decides what the inside metrics mean.
2. **A three-compartment split, like E / V / X.** In Imaris, an **absolute intensity threshold on
   Collagen IV** (basal lamina) gives a mask; IgG *within* the enclosed mask is intracellular,
   IgG *colocalised with* the mask is basal-lamina, IgG *outside* is parenchyma. This is the
   brief's E, V − E and X with a different wall marker. The difference matters: Collagen IV sits
   **outside** the endothelium, CD31 on it. In leaky vessels IgG piles up **at the basal lamina**
   (below), so with a CD31-defined V that IgG falls just outside V, in the first micron of X. The
   0–5 µm band and any excluded boundary band will carry most of an early leak (our reading).
3. **Reference contrasts, and why the WT denominator is near zero.** Pericyte-deficient
   *pdgf-b*<sup>ret/ret</sup> mice against C57BL/6 and *pdgf-b*<sup>ret/wt</sup>: endogenous IgG
   rose **100-fold within the basal lamina** and **50-fold in the parenchyma** (stated in the
   text). WT parenchymal IgG is essentially zero on the plots, so in a healthy perfused brain the
   extravascular IgG-positive fraction should sit near 0, and any outside/inside ratio built on
   such values is unstable. This backs the brief's near-zero-denominator flag. Intravascular
   vesicles fell, not rose, in the leaky mice (≈70–75 vs ≈20 per 1000 µm³ of vessel, read by eye
   off Fig 3f), so **IgG inside V is not a leakage measure** and can move the opposite way.
4. **What a leaky field looks like** (Fig 3c, 3g): diffuse, bright, near-uniform parenchymal IgG
   with the vessel outline brighter still. This is the brief's "diffuse IgG" validation case: a
   global threshold calibrated on WT will mark nearly all of X positive here.

**What it does not give:** no threshold value or rule for IgG (only "absolute intensity
threshold" on Collagen IV, value unstated); no IgG-positive area or volume fractions; no
distance-from-vessel bands; no CD31 segmentation (CD31 is only used to show the puncta are
endothelial); no lumen filling rule beyond "within the mask"; no validation of the vessel mask
against manual annotation. Intensities are arbitrary units per µm² or µm³, not transferable.

## The supporting detail

- **Imaging:** Leica TCS SP8, HC PL APO **63×/1.4 oil**, **12-bit**, 1024 × 1024 at **90 nm
  pixels** (or 512 × 512 at "46.46", unit missing in the PDF). **15–20 optical sections over
  7–12.5 µm** per vessel; the z-step is not stated (the range implies roughly 0.5–0.65 µm, our
  arithmetic). Laser and gain set to minimise saturation. **Deconvolved** (Leica LAS-AF 3D)
  before analysis. Our 0.1746 µm/px is about twice their pixel, and our stacks are not
  deconvolved.
- **Tissue:** 19–20-month mice, 100 µm vibratome sagittal sections, free-floating, cortex;
  primaries 72 h at 4 °C. mIgG detected with donkey or goat anti-mouse IgG (H+L) Alexa 488, 555
  or 594 (Table 1).
- **Specificity controls for the IgG stain:** the same pattern with three different anti-mouse
  secondaries; no signal with secondaries against goat or human IgG; signal confined inside the
  Collagen IV tube. These are the controls the lab protocol's "threshold from proper controls"
  could borrow; none of them sets a threshold.
- **Quantification:** vesicles by Imaris spot detection, default parameters, estimated diameter
  **0.8 µm**; IgG intensity normalised by basal-lamina **surface area** (per µm²) or
  **parenchymal volume** (per µm³); vesicle count by Collagen IV mask volume. **10 microvessels
  per animal, ≥3 animals per genotype**; points per microvessel, mean ± SD, Fisher's LSD. A
  second route analysed the max projection of 7 µm stacks (justified by low puncta density).
- **Read by eye off Fig 3d–f** (mean lines, ±10%): basal lamina ≈3 (WT) vs ≈100 (ret/ret) AU
  per 1000 µm²; parenchyma ≈2 vs ≈50 AU per 1000 µm³; vesicles ≈70–75 vs ≈20 per 1000 µm³.
- **Lysosomes:** 20% of intracellular mIgG intensity colocalises with LAMP2 at steady state
  (Fig 2d, 33 microvessels, 3 mice).

Left out: the TEM vesicle counts, the Brain Shuttle and Mab86 antibody-delivery experiments and
the tau model, which answer none of the study's questions.
