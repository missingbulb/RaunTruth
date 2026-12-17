# Literature — source papers

One Markdown file per paper, `<first-author>-<year>-<short-topic>.md`, holding what the article gives
this study: the method steps, parameters and numbers its algorithm and ground truth can use. The PDF
is in the study's Drive `Literature` folder, named by title. Nothing else lives here —
no PDF, figure, crop or supplementary file, whatever the licence; the article, its figures and its
supplementary material are linked at the publisher. `SYNTHESIS.md` holds the cross-paper reading.
The intake procedure is the `paper-intake` skill; the `literature-summaries-only` check holds the
folder to this shape.

## Papers

| Paper | What it gives us |
|---|---|
| [**nesbit-2021-ml-extravascular-igg**](nesbit-2021-ml-extravascular-igg.md)<br>*Front Neurosci* 15:617221 — CC BY | **The nearest analogue**: unperfused mice, endogenous IgG, spinning disk, IgG measured only outside a learned vessel mask (laminin-α4, Fill holes, 1-px eroded buffer). IgG threshold set by eye from a line profile. 2D (max projection); validated only by re-run CV 2.4–11.4%. Shows bright intravascular IgG without perfusion. |
| [**berends-2024-methylglyoxal-igg-leakage**](berends-2024-methylglyoxal-igg-leakage.md)<br>*Mol Neurobiol* 62:4190 — CC BY | **Healthy-WT magnitudes**: unperfused young C57BL/6J show only ~1–3 focal IgG leaks per mouse on whole sections, so a 60× WT field should usually be near zero outside. Lectin vessel area ≈19% on 40× max projections (AngioTool). Vessel-mask subtraction + one global IgG threshold. |
| [**li-2025-ia-microbubble-fus-bbb**](li-2025-ia-microbubble-fus-bbb.md)<br>*Sci Rep* 16:1030 — CC BY-NC-ND | One of the brief's references. **Perfused** mice; CD31 via blur + rolling ball + Analyze Particles (parameters unstated), parenchymal **mean IgG intensity** outside the mask; opened BBB ≈3–8× contralateral. Sham IgG channel near black after perfusion; contralateral not a clean zero. |
| [**villasenor-2016-endogenous-igg-trafficking**](villasenor-2016-endogenous-igg-trafficking.md)<br>*Sci Rep* 6:25658 — CC BY | One of the brief's references. **Perfused** mice, 63× deconvolved stacks (90 nm px): the IgG left inside WT vessels is **endothelial vesicle puncta** (radius 0.2–0.4 µm), not lumen. Three compartments from a Collagen IV mask (inside / basal lamina / parenchyma); leaky vessels pile IgG at the basal lamina, just outside a CD31 mask. Leak raised basal-lamina IgG 100× and parenchymal 50× over a near-zero WT; intravascular puncta fell. |
| [**wang-2026-snca-tight-junctions**](wang-2026-snca-tight-junctions.md)<br>*Aging Cell* 25:e70770 — CC BY | One of the brief's references. 2D FIJI recipe: CD31 Gaussian σ 1 px, Otsu, drop < 5 µm², fill lumens, dilate 10 µm; **mean IgG in the 0–10 µm annulus** excluding the CD31 mask, no IgG threshold. Fold changes ≈2–13× (KO, aged) on near-zero controls, read off plots. |
| [**freitas-andrade-2022-pyvane-vessel-networks**](freitas-andrade-2022-pyvane-vessel-networks.md)<br>*Neurophotonics* 9:031916 — CC BY, code (Pyvane) | **CD31 segmentation baseline**: per-z-plane local adaptive threshold (σ 1 µm, local mean + C), fill all 3D holes, drop < 350 µm³. Unperfused (perfusion hurt CD31). 10× stacks: vessel length ≈2000 mm/mm³. No IgG; not the brief's microbubble paper. |
