# The first stack's numbers — initial summary

`4.2.26.sld - CD312_488_IGG_555_197-5_2B.tif` (SHA-256 `e7d48fa7…617a`), every version run on 2026-12-14 with
`python3 studies/bbb/lab/render.py STACK VERSION OUT`. **No ground truth exists**: these are what each version
measures, not validated values. The z-step is unknown, so volumes are in voxels (0.1746 × 0.1746 µm × z-step);
fractions and means do not depend on it.

## Primary endpoints

| Version | IgG⁺ inside V | IgG⁺ outside (X) | Mean IgG inside | Mean IgG outside | Out/in ratio |
|---|---|---|---|---|---|
| `v1` 3D | 49.45% | 3.86% | 286.1 | 146.5 | 0.512 |
| `v2` 3D, bleed removed | 48.23% | 3.94% | 264.5 | 147.3 | 0.557 |
| `mip` Fiji protocol, 2D | 36.26% | 2.69% | 516.3 | 211.3 | 0.409 |

Means are raw 12-bit counts (AU) over every voxel of the compartment, background included; `mip` means are of the
projection, which takes each column's brightest voxel, so they are not comparable with the 3D ones.

## Denominators and secondary metrics

| Version | T voxels | V voxels | V / T | E / T | Luminal (V − E) voxels | IgG⁺ in X / T (leakage burden) | Fragments (uncertain) |
|---|---|---|---|---|---|---|---|
| `v1` | 43,200,000 (30 planes) | 1,541,413 | 3.57% | 3.54% | 10,855 | 3.72% | 237 (193) |
| `v2` | 43,200,000 | 1,514,412 | 3.51% | 3.48% | 10,765 | 3.80% | 247 (200) |
| `mip` | 1,440,000 px | 123,059 px | 8.55% | 8.35% | 2,819 px | 2.46% | 72 (49) |

## QC flags

- z-step unknown: volumes not given.
- Saturated IgG (≥ 4095): 8,591 voxels in T; under `v2` 5,969 in V and 2,622 in X. They lift the means; the
  protocol's QC asks for no saturation in intensity measurement.
- IgG fills about half of V although the mice were perfused (the owner, 2026-12-14): an incomplete wash or IgG
  held by the vessel wall (`literature/SYNTHESIS.md`).
- 3.9% of X IgG-positive is far above the near-zero WT magnitudes in the literature; the owner judged those
  profiles real (2026-12-14) and the rule is kept until a batch threshold is approved.
- With the owner's 1 µm z-step a voxel is 0.0305 µm³: T ≈ 1.32 × 10⁶ µm³, V (`v1`) ≈ 47,000 µm³.
