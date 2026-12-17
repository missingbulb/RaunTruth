# Freitas-Andrade et al. 2022 — Pyvane, unbiased 2D/3D analysis of CD31 vessel networks

- **Title:** *Unbiased analysis of mouse brain endothelial networks from two- or
  three-dimensional fluorescence images*
- **Authors:** Moises Freitas-Andrade, Cesar H. Comin, Matheus Viana da Silva, Luciano da F.
  Costa, Baptiste Lacoste\* (\*corresponding). Ottawa Hospital Research Institute; Federal
  University of São Carlos; University of São Paulo.
- **Venue / id:** *Neurophotonics* **9**(3):031916, Jul–Sep 2022, Protocol. DOI
  [10.1117/1.NPh.9.3.031916](https://doi.org/10.1117/1.NPh.9.3.031916).
- **Licence (as printed, p. 1):** Creative Commons Attribution 4.0 International (CC BY 4.0).
- **Code:** <https://github.com/chcomin/pyvane> (Python).
- **PDF:** kept in the study's Drive `Literature` folder as `Unbiased analysis of mouse brain
  endothelial networks from two- or three-dimensional fluorescence images.pdf`, not in the repo.
  (The owner's file is `NPh-009-031916.pdf`. It is **not** the intra-arterial microbubble /
  focused-ultrasound paper the brief's reference list names.)

## What it gives the study

A **CD31-only** vessel segmentation and skeleton protocol with open Python code, at low
magnification. It gives the study a baseline for step **E** and a lumen-filling rule; it says
nothing about IgG, leakage or perfusion of IgG.

1. **A segmentation rule for E: local, per-plane adaptive threshold.** Gaussian smoothing
   **σ ≈ 1 µm**, then each pixel is vessel if I(i) > I_m(i) + C, where I_m is a **Gaussian-weighted
   local mean of standard deviation R** and **C is typically 2 or 3** (intensity units of the
   image; bit depth not stated). For 3D stacks the 2D rule is **applied to each z-plane**
   separately, which makes it insensitive to brightness falling with depth. R is never given a
   value; the text only asks for it to be "sufficiently large" for hollow vessels to come out
   filled. Our stacks are dimmer deeper too, so per-plane local thresholding is a candidate for E.
2. **Lumens: fill every 3D hole.** In 2D, holes ≤ **10 µm²** are filled, larger ones kept so
   parenchyma enclosed by vessel loops is not filled. In 3D, **all holes are filled**, on the
   argument that a stack is unlikely to hold background fully enclosed by vessels. A capillary
   lumen open at the stack's top, bottom or side is not an enclosed 3D hole, so a 3D hole fill
   leaves it empty (our reading of the operation, not stated by the authors). At their 10×
   the hollow centre is mostly below resolution; at our 60× and 0.1746 µm/px capillary lumens
   are resolved, so V needs more than this rule: the brief's "open lumen" flag is exactly that
   case.
3. **A size floor, against the brief.** Components below **50 µm²** (2D) or **350 µm³** (3D) are
   removed as noise. The brief forbids an automatic minimum size; this is the published default a
   reviewer may ask about, with its value.
4. **Vascular magnitudes, if the study reports morphology.** Over **324 3D stacks** of mouse
   cortex, vessel length density peaks around **2000 mm/mm³** and branch-point density around
   **50,000 mm⁻³** (stated in the text as the peaks of Fig 12 distributions). Mean tortuosity
   (their local definition, scale d = 10 or 20 µm) is **1.4 (SD 0.1)** in 3D against **0.93
   (0.07)** for the same graphs flattened to 2D. These come from 10× ApoTome stacks of
   tangential cortex sections and do not include a vessel *volume* fraction.

**What it does not give:** no IgG or any second channel; no vessel volume fraction; no
validation against manual annotation (the claim of reliability rests on use in earlier papers,
"hundreds of images"); no values for R or the pruning length S (only "slightly larger than the
typical vessel diameter"); no 60× data.

## The supporting detail

- **Perfusion:** mice are **not perfused**; the authors found perfusion, with or without
  fixative, degraded CD31 immunostaining. Immersion-fixed in 4% PFA overnight. (If the owner's
  mice were perfused for the IgG readout, this is a reason a CD31 channel might be weaker.)
- **Stain:** rat anti-mouse CD31 (BD Pharmingen 553370) 1:200, donkey anti-rat Alexa 488 1:300.
- **Imaging:** 2D: 25 µm cryosections, Zeiss ApoTome, 20×/0.8, 10 µm stacks at **1 µm steps**,
  max-projected. 3D: 50–150 µm vibratome sections of flattened cortex, 10×/0.45, **60–70 µm
  stacks at 1 µm steps** (90–100 µm with a confocal). Pixel sizes not stated.
- **Skeleton and graph:** Palágyi–Kuba 3D thinning; terminal nodes (one neighbour), bifurcation
  nodes (≥3), iterative pruning of terminal branches shorter than S. In 2D, crossings are counted
  as bifurcations. Vessel density = total segment arc length / image area or volume.

Left out: the slide-handling and sectioning steps, barrel-cortex landmarks, and tortuosity
method detail, which the study does not need.
