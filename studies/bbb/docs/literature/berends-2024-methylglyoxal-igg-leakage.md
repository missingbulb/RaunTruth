# Berends et al. 2024 — circulating methylglyoxal, vessel density and IgG leakage foci

- **Title:** *Increased Levels of Circulating Methylglyoxal Have No Consequence for Cerebral
  Microvascular Integrity and Cognitive Function in Young Healthy Mice*
- **Authors:** Eline Berends, Philippe Vangrieken, Naima Amiri, Marjo P. H. van de Waarenburg, Jean L. J. M.
  Scheijen, Denise J. H. P. Hermes, Kristiaan Wouters, Robert J. van Oostenbrugge, Casper G. Schalkwijk,
  Sébastien Foulquier (Maastricht).
- **Venue:** *Molecular Neurobiology* (2025) 62:4190–4202, published online 17 October 2024.
  DOI [10.1007/s12035-024-04552-3](https://doi.org/10.1007/s12035-024-04552-3).
- **Licence (as printed):** Creative Commons Attribution 4.0 International.
- **PDF:** kept in the study's Drive Literature folder as `Increased Levels of Circulating Methylglyoxal
  Have No Consequence for Cerebral Microvascular Integrity and Cognitive Function in Young Healthy
  Mice.pdf`.

## What it gives the study

A biology paper with two small method sections that bear on us; mostly reference magnitudes for
**healthy young C57BL/6J mice**, which is what our WT animals are.

- **Unperfused, and they say so as the reason for subtraction.** "Since the mice were not perfused,
  the lectin-positive area was subtracted from the total IgG to quantify the extravascular IgG signal
  only," then **one lower threshold for all images** gave the IgG-positive area. The same
  vessel-mask-then-subtract logic as our X = T − V, with a single global IgG threshold; how it was
  chosen is not stated. (Mice were anaesthetised and bled from the vena cava, not perfused.)
- **Leakage in healthy brain is rare and focal.** Leaks were scored on whole stitched sections at
  **10×** by two blinded observers as discrete IgG-positive regions outside lectin-positive vessels.
  Controls had on average **~1–3 leaks per mouse** (Fig. 3m, by eye; mean ≈1.8, n = 8, two sections
  per brain), with mean leak size mostly near zero and one outlier near 120,000 µm² (Fig. 3n, by eye;
  labelled "volume" but in µm²). So in a 60× field of ~210 µm, a WT animal will usually show **no
  focal leak at all**; our extravascular IgG-positive fraction in WT should be near zero, and a
  non-trivial value there is more likely threshold or segmentation than biology. A field that does
  catch a leak will dominate an animal's mean — an argument for reporting per-field values and the
  distribution, not just the mouse mean.
- **Vessel area fraction reference.** Lectin-stained cortex, **40× confocal, 20 µm stacks, max-projected**,
  AngioTool: **relative vessel area ≈ 19%** (Fig. 4a, by eye; tight, n = 8). This is a 2D projected
  area over 20 µm of depth, so it overstates a 3D volume fraction; our Vol(V)/Vol(T) should come out
  well below it and our 2D `mip` baseline nearer it. Junctions ≈ **400 per mm²** (Fig. 4d, by eye).
  (Fig. 4b–c's length axes read "µm per mm²", which cannot be right for values of ~30 and ~1.3; treat
  the units as unreliable.)
- **CD31 appears only on isolated microvessels** (40×, ImageJ masks used to measure ZO-1/ICAM-1
  coverage, ZO-1 ≈ 14% of the CD31-positive vessel, by eye) — not in sections, so nothing on CD31
  segmentation in tissue.

**What it does not give:** any 3D analysis, lumen filling, intravascular IgG, IgG intensity, distance
bands, threshold controls, validation against manual annotation, voxel sizes (the 40× pixel size and
z-step are unstated), or anything on Gtf2i or Williams syndrome.

## Supporting detail

- **Vessel density route:** remove outliers (radius 2, threshold 20) → max projection → 8-bit →
  AngioTool 0.6a (vessel diameter 6 µm, intensity 20–40, particles < 200 px removed, holes < 60 px
  filled). Note the **minimum-size removal and hole filling** — the opposite of the brief's "no minimum
  object size"; their density numbers carry that choice.
- **Sections:** 50 µm vibratome sections after 24 h PFA immersion fixation, lectin DyLight 649 +
  anti-mouse IgG AF488, two sections per brain (bregma ≈ −2.0 and +1.0).
- **Mice:** male C57BL/6J, 8 weeks at start, 13 weeks of treatment (so ~21 weeks at sacrifice); n = 8
  per group for histology.

Left out: methylglyoxal biochemistry, plasma markers, cerebral blood flow, behaviour.
