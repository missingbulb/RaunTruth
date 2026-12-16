# What the six papers mean for this study

The cross-paper reading behind [`../ALGORITHM.md`](../ALGORITHM.md). Each point cites its summary; numbers
read by eye off a plot are marked so.

## Method

- **No paper does the analysis in 3D.** Nesbit, Berends and Wang max-project; Li uses single optical sections;
  Pyvane segments vessels in 3D but measures no IgG. Nothing published validates or calibrates a 3D V/X split,
  so our `mip` version (the lab's protocol) is the only comparator, and ground truth must be our own.
- **No paper validates vessel segmentation against manual annotation**: Nesbit reports only re-run CV
  (2.4–11.4%), Pyvane relies on earlier use. The brief's expert subvolumes are new work.
- **CD31 segmentation recipes**: Otsu after a σ 1 px blur (Wang); blur + rolling ball + Analyze Particles (Li,
  parameters unstated); per-plane local adaptive threshold, local mean + C with C 2–3, σ ≈ 1 µm (Pyvane). Ours,
  per-plane background subtraction then 3D hysteresis in each plane's own noise units, is closest to Pyvane's
  and copes with depth fall-off the same way.
- **Every published recipe sets a size floor** (2 µm² lab protocol, 5 µm² Wang, 200 px AngioTool, 350 µm³
  Pyvane). The brief forbids one; we keep small fragments and send them to review instead.
- **Lumens**: Pyvane fills holes up to 10 µm² per plane (and all enclosed holes in 3D); Wang and the lab fill
  holes in 2D. A lumen open at a stack face is no enclosed 3D hole. At 60× lumens should be resolved, but on the
  first stack our fill adds almost nothing (B1): the CD31 mask already covers the tube in most planes.
- **IgG thresholds are weak everywhere**: set by eye on a line profile (Nesbit), "one lower threshold for all
  images" (Berends), none at all (Wang, Li: mean intensity only). None tests sensitivity or uses a no-primary
  control. Our per-plane robust-noise rule is a default to replace with an approved batch threshold.
- **The boundary matters**: leaked IgG gathers at the basal lamina, just outside the endothelium (Villaseñor's
  Collagen IV compartments; Nesbit's and Li's images), so where V's edge sits decides inside vs outside. Nesbit
  erodes the extravascular class by 1 px; Wang measures a 0–10 µm annulus. This supports the brief's optional
  boundary band and distance bands.

## Perfusion decides what "inside" means

- Unperfused tissue shows bright IgG filling vessels (Nesbit Fig. 2Ai); perfused WT keeps only endothelial
  vesicle puncta 0.2–0.4 µm in radius, 2–5 px at our scale (Villaseñor). Li's perfused sham IgG is near black.
- **Our first stack has IgG in about half of V's voxels** (`../results/first-stack.md`), though the owner says
  the mice were perfused (2026-12-14). Perfused WT should keep only sub-micron endothelial puncta (Villaseñor), so
  this is either an incomplete wash or IgG held by the vessel wall; "IgG inside" is not a plasma measure here.
- Pyvane did not perfuse because perfusion weakened CD31; Wang perfused PBS then FITC-dextran.

## Reference magnitudes

| Quantity | Published | Ours, first stack | Comment |
|---|---|---|---|
| Vessel fraction | ≈19% projected area, lectin, 40× MIP of 20 µm (Berends, by eye) | 3.5% of volume (v1/v2); 8.5% of projected area (`mip`) | a 3D volume fraction must sit well below a projected area |
| WT extravascular IgG | ~1–3 focal leaks per mouse on whole sections (Berends, by eye) | 3.9% of X IgG-positive | not near zero: threshold, diffuse IgG or a phenotype; first thing to check with the owner |
| Leak contrast | parenchymal mean IgG 3–8× contralateral (Li); basal-lamina IgG 100×, parenchymal 50× (Villaseñor, by eye); KO/aged 2–13× (Wang, by eye) | — | group comparisons, not per-stack values |
| Vessel length density | ≈2000 mm/mm³, 10× cortex (Pyvane) | not measured | secondary metric, later |

None of the papers mentions *Gtf2i* or Williams syndrome.
