# Learned and pretrained tools for microscopy: what they are and how to run them

Research of 2026-12-09, orchestrated by a Fable session with web search. Facts below carry a source number; "unconfirmed" means no source was fetched for it. Nothing here was installed or run during the research; what has since been run is recorded as `readings` on the tool's trick-pool entry (`pool.yaml`), not here. Every candidate has a pool entry, whatever its fit to today's studies.

Three facts that hold across the tools:

- ilastik and Labkit are a filter bank plus a random forest over painted pixels, the method the pool already holds as `ilastik-style-random-forest`; deepImageJ is a runner whose model is the algorithm, and the same models run from Python through `bioimageio.core`.
- The page's pinned Pyodide lock carries scikit-learn, lightgbm, xgboost and opencv, so a forest trained in the lab can predict in the page with no new runtime; onnxruntime-web is already loaded by one study.
- A model trained on a study's labels must be scored on held-out labels; a zero-shot pretrained model can be scored on all of them.

## What the repo already says

- The three dictionary rows (`dev/tools/recipe_book/imagej_dictionary.yaml`, lines ~3691, ~4474, ~4486) are `verified: unverified` on purpose: "the output is decided by the trained model file the macro names, not by code a port can restate". That reasoning is correct and should stay.
- Recipes using them: `syn-bot.yaml` (ilastik probabilities per channel -> threshold -> analyze particles), `mri-macros.yaml` `mri-macros-spots-labkit-dtw-3d` (Labkit classifier -> 3D distance watershed -> size gate 5-25 voxels), `jboulanger-macros.yaml` (a Labkit classifier as an alternative to a k=4 step). In all three the learned step is a **probability/mask component** in front of classical steps, never the whole algorithm.
- Pool: `readings` on an entry now records what it did on a study; `verified` is about the invoke line. `ilastik-headless`, `dinov2-patch-features`, `instanseg-fluorescence`, `nnunet-train` are `verified: false`; `cellpose-sam`, `spotiflow-spots`, `micro-sam-auto-instance`, `vesselfm-zero-shot` are `verified: true`. No study ledger or literature file mentions ilastik, Cellpose or StarDist as tried.
- Before this research the pool had none of: Labkit, deepImageJ, bioimage.io, Convpaint, FeatureForest, SAM3, DINOv3, U-FISH, kimimaro, clDice, the page forest, ZS-N2N; each now has an entry.

## A. The three tools

| | ilastik | Labkit | deepImageJ |
|---|---|---|---|
| What | Interactive learning app: pixel classification, object classification, tracking and others | Fiji plugin for labelling + pixel classification on big images (ImgLib2 + BigDataViewer) | Fiji plugin that runs pretrained deep models |
| Classifier | Random forest (Vigra); 100 trees default [1][2] | Its own random forest "inspired by Weka" [3] | None of its own; whatever the model file holds |
| Features | Smoothed intensity, edge and texture filters at several sigmas [4]; exact list (Gaussian, LoG, gradient magnitude, DoG, structure-tensor and Hessian eigenvalues at 0.3-10 px) unconfirmed, matches the pool entry | Filter bank of the Trainable Weka kind; exact list unconfirmed (README fetch returned nothing) | n/a |
| Model format | `.ilp` project (HDF5) holding labels + forest; also a Neural Network workflow for bioimage.io models (unconfirmed this run) | `.classifier` file saved from the GUI [5] | bioimage.io model folders; engines via JDLL: PyTorch/TorchScript, TensorFlow 2, ONNX [6] |
| Runtime | Python app (bundled interpreter), C++ filters | Java in Fiji; optional GPU via CLIJ [3] | Java in Fiji; JDLL downloads engines on demand [6] |
| Version | 1.4.2, 27 May 2026; 1.5.0b3 beta 4 Dec 2026 [7] | No tagged releases on GitHub [8] | 3.x on JDLL [9]; exact current version unconfirmed |
| Licence | GPL (repo carries GPL-2/3 and LGPL files) [10] | BSD-2-Clause [8] | BSD-2-Clause [11] |
| Full algorithm or component | Component: a probability map. The recipes above all threshold and post-process it | Component, same role | Runner. The model may be a full algorithm (e.g. its Cellpose / StarDist wrappers [11]) |

**(1) Headless in the lab container (CPU)**

- **ilastik**: `./run_ilastik.sh --headless --project=X.ilp --export_source=Probabilities --output_format=numpy in.tif`; headless only applies an already-trained project [12]. Linux tarball is 650 MB (GPU build 4.6 GB) [7]; a conda route exists but is marked experimental [10]. Needs a new download host (owner approval) on every fresh container. The workflow source does define `--retrain` ("Re-train the classifier based on labels stored in project file, and re-save") and `--tree-count` [2], so retraining without the GUI is possible **if** labels are already inside the `.ilp`; writing labels into an `.ilp` from a script is undocumented (unconfirmed route).
- **Labkit**: macro `run("Segment Image With Labkit", "segmenter_file=... use_gpu=false")` in Fiji [5]; whether it runs under `--headless` is not stated on that page (unconfirmed; xvfb would cover it). The separate command-line tool "requires Java 8, it doesn't work with any other Java version" and wants Snakemake [13]; our container has Java 21, so that tool is out. Fiji download size unconfirmed.
- **deepImageJ**: `run("DeepImageJ Run", "model_path=[...] input_path=[...] output_folder=[...] display_output=all")` [11]; headless support exists since 2.1.11 and the project's own CI runs models in headless Fiji [14]. The lighter equivalent is Python: `pip install bioimageio.core[onnx]` then `bioimageio predict`, with `--weight_format onnx` selectable [15]. That reuses onnxruntime, already a lab dependency.

**(2) In the browser / Pyodide**

- ilastik, Labkit, deepImageJ themselves: no. They are a desktop Python/C++ app and two Java plugins.
- Their cores: yes. Filter bank + forest runs in Pyodide as-is (scikit-image 0.26 and scikit-learn 1.8 are both in the pinned lock). A bioimage.io model with ONNX weights runs on onnxruntime-web, as one study already does; the limit is model size, not the runtime.

**(3) Training, and whether our ground truth translates**

All three expect a person painting in a GUI (deepImageJ does not train at all). Our ground truth is not painted pixels:

| Study | Ground truth form | As pixel-classifier labels |
|---|---|---|
| Point objects (nodes) | thumbs up/down on candidates + missed points | Small discs on real / not-real points = sparse scribbles. Workable, but the natural learner is a **candidate** classifier (pool: `candidate-random-forest`), not a pixel classifier |
| Vessel networks | curves called vessel / not, with radii | Rasterise each curve as a tube of its radius = dense positive and negative scribbles. Good fit |
| Cells (somas) | soma marks (none yet) | Discs at somas; nothing to train on yet |

**Reproduce in Python?** ilastik and Labkit: yes, `skimage.feature.multiscale_basic_features` + `RandomForestClassifier`, already the pool trick; output will not be bit-equal to either tool (different filters, different forest), which does not matter because we score against the owner's labels, not against ilastik. deepImageJ: nothing to reproduce.

## C. Broader candidates (2025-2026, emphasis on what the pool lacks)

| Candidate | What / status | Licence | CPU, weight | Fits | In pool |
|---|---|---|---|---|---|
| **Forest / boosted trees in the page** | scikit-learn 1.8, lightgbm 4.6, xgboost 2.1.4 are in the pinned Pyodide lock (repo file above) | BSD / MIT / Apache | Light; no new host (same CDN) | all three | method yes, page route no |
| **U-FISH** | Spot enhancer U-Net + fixed rule detector; Genome Biology Sept 2025; 160k params, 680 kB ONNX, 3D support, web app [16][17] | MIT [16] | Tiny; onnxruntime; whether base install pulls torch is unconfirmed | point objects as a `pre`/`map` hook (nodes are not FISH spots, so zero-shot may fire on paranodes, not gaps); cells no | no |
| **kimimaro (TEASAR) + cc3d / edt / dijkstra3d** | 3D skeletons from labelled volumes, built to handle bulging somas, anisotropy-aware EDT [18] | unconfirmed (check each repo) | Light C++ wheels; not in Pyodide | vessel networks: 3D tracing, twin traces round a lumen | no (`skeleton-graph-skan` is) |
| **Convpaint / FeatureForest** | Scribbles + frozen pretrained features (VGG16, DINOv2, SAM) + tree classifier; FeatureForest in npj Imaging July 2025 [19]; Convpaint 0.9.2 with a programmatic API [20][21] | BSD-3 both [19][20] | Heavy (torch); CPU speed unconfirmed | vessel networks, cells; the "RF plateaus on similar textures" case | no (`dinov2-patch-features` is, unverified) |
| **bioimage.io zoo via `bioimageio.core`** | CLI `bioimageio predict`, ONNX weights selectable; docs show 0.9.6 / 0.10.0 [15]; model count unconfirmed | per model | Light with `[onnx]` | only if a zoo model matches a study; unknown until scanned | no |
| **vesselFM, 08/2026 checkpoints** | Authors released checkpoints trained on a broader set including their evaluation set [22] | check repo | Heavy 3D net; CPU time on a 160 um tile unconfirmed | vessel networks, zero-shot, so scorable honestly | yes (older ckpt) |
| **Cellpose-SAM in the browser** | 588 MB FP16 ONNX, onnxruntime-web 1.26 on WebGPU, ~277 ms per 256 px tile on an M1 Max, no WASM fallback [23]. CPU natively ~10-50x slower than GPU [24]. Weights tagged BSD-3 but trained on CC-BY-NC data per a third-party guide (unconfirmed) [24] | BSD-3 (see caveat) | Very heavy for a page | cell somas | model yes, browser route no |
| **micro-SAM APG / muSAM2** | Automatic prompt generation, MIDL 2026: improves muSAM, competitive with Cellpose-SAM [25]; micro_sam 1.8.x on PyPI [26]; "Segment Anything for Microscopy 2" bioRxiv Nov 2026 (search snippet only, not fetched) [27] | check repo | Heavy | cells | micro-sam yes, APG/v2 no |
| **ZS-N2N / Noise2Detail** | Single-image denoisers, no training set; N2D (Oct 2025) tested on real fluorescence noise [28]; CPU timing unconfirmed | check | Small net but needs torch | `pre` hook, all | no (`noise2void` is) |
| **DINOv3** | ViT-S 21M, ConvNeXt-T 29M; gated download, own licence; an HPA fluorescence recipe on the FINO branch (2026) [29] | DINOv3 License, gated [29] | Heavy | few-shot candidate features | no (DINOv2 is, Apache) |
| **SAM 3 / 3.1** | ~0.9B params (third-party figure), SAM License, gated checkpoints with rejected requests reported [30]; MIDL 2026 benchmark: not competitive with microscopy models, missed the prompt "nucleus" (secondary source) [31] | SAM License | Very heavy | none | no |
| **scikit-image 0.26** (already what Pyodide ships) | New `max_step_cost` on `graph.MCP.find_costs` [32] | BSD | free | geodesic vessel bridges: cap a bridge's worst step | n/a |
| **HyperBank** | Differentiable bank of classical operators (Frangi, Sauvola pyramid, structure tensor, LoG) fitted few-shot; ICIP 2026 workshop; no code link [33] | none stated | idea only | an idea for a learnable version of our own trick chain | no |
| **3D light-sheet foundation model** | Few-shot segmentation, public weights, licence not stated [34] | unknown | Heavy | vessel networks in principle | no |
| **Pyvane, VesselVio, VesselExpress** | Published CD31 / vessel graph pipelines [35] | - | - | vessel networks | Pyvane and VesselVio already in a study's literature |

Microglia soma detectors and node-of-Ranvier finders: the searches found nothing open and current beyond a 2023 YOLOv3 microglia detector and commercial tools [36], and no released node-of-Ranvier tool [37]. Nothing to borrow there.

### Top 8 by expected value, with a cheap first test

| # | Candidate | First test | Kill |
|---|---|---|---|
| 1 | Forest on multiscale features, held-out, on vessel stacks | The section B experiment | No held-out gain beyond noise |
| 2 | scikit-image `max_step_cost` in the geodesic bridge | Zero install: rerun the bridge step with a step-cost cap on the vessel stacks | Grade and plausibility both unchanged |
| 3 | U-FISH as an enhancement map for point objects | Run the 680 kB ONNX on the reference slide's red channel; look at the map over the 72 real / 93 not spots before any scoring | Map does not separate real from not better than the current red score (AUC on the labels) |
| 4 | kimimaro centerlines on the filled vessel mask | One CA1 stack: count short-loop edges and twin traces against V5 | The ledger's own test: "CA1 loop count unchanged" |
| 5 | Zoo scan | One listing of bioimage.io models filtered for vessel / spot / cell with ONNX weights; no install | Nothing matches our modality |
| 6 | vesselFM 08/2026 zero-shot as a second opinion | One 160 um tile on CPU, time it, compare its mask to V5's kept and dropped curves | Over ~10 min per tile, or it adds none of the 9 judged-missed vessels |
| 7 | Frozen deep features + forest (Convpaint-style, DINOv2-S) | Only if #1 survives and plateaus: same folds, swap the feature bank | No held-out gain over #1 |
| 8 | Cellpose-SAM / muSAM-APG zero-shot soma proposals | Only once a cell study has owner ground truth: one section, CPU, count somas against marks | Worse than the first classical detector |

## Sources

[1] https://github.com/constantinpape/rf_benchmarks
[2] https://github.com/ilastik/ilastik/blob/main/ilastik/workflows/pixelClassification/pixelClassificationWorkflow.py
[3] https://www.frontiersin.org/journals/computer-science/articles/10.3389/fcomp.2022.777728/full
[4] https://www.ilastik.org/documentation/pixelclassification/pixelclassification
[5] https://imagej.net/plugins/labkit/batch-processing
[6] https://github.com/bioimage-io/JDLL
[7] https://www.ilastik.org/download
[8] https://github.com/juglab/labkit-ui
[9] https://pmc.ncbi.nlm.nih.gov/articles/PMC11704127
[10] https://github.com/ilastik/ilastik
[11] https://github.com/deepimagej/deepimagej-plugin
[12] https://www.ilastik.org/documentation/basics/headless
[13] https://github.com/juglab/labkit-command-line
[14] https://github.com/deepimagej/CI-deepimagej-bioimage-io and https://github.com/deepimagej/deepimagej-plugin/releases/tag/2.1.11
[15] https://bioimage-io.github.io/core-bioimage-io-python/latest/cli
[16] https://github.com/UFISH-Team/U-FISH
[17] https://link.springer.com/article/10.1186/s13059-025-03772-7 and https://www.ncbi.nlm.nih.gov/pmc/articles/PMC12400573/
[18] https://pypi.org/project/kimimaro/1.5.0
[19] https://www.ncbi.nlm.nih.gov/pmc/articles/PMC12238231/ and https://pypi.org/project/featureforest/
[20] https://pypi.org/project/napari-convpaint/0.9.2/
[21] https://guiwitz.github.io/napari-convpaint/book/FE_descriptions.html
[22] https://github.com/bwittmann/vesselFM
[23] https://huggingface.co/jax-image-tools/cellpose-sam-onnx
[24] https://pypi.org/project/vpt-plugin-cellposesam/ , https://huggingface.co/mouseland/cellpose-sam/blob/main/README.md , https://casrai.org/guides/cellpose
[25] https://arxiv.org/abs/2603.17845
[26] https://pypi.org/project/micro-sam/1.8.7/
[27] https://www.biorxiv.org/content/10.64898/2026.11.12.766082v1.full.pdf
[28] https://arxiv.org/abs/2303.11253v3 and https://arxiv.org/pdf/2510.15611v1
[29] https://github.com/facebookresearch/dinov3
[30] https://github.com/facebookresearch/sam3 and https://huggingface.co/facebook/sam3/blob/main/LICENSE
[31] https://aicell.io/post/newsletter-2026-07-19/
[32] https://scikit-image.org/docs/stable/release_notes/release_0.26.html
[33] https://arxiv.org/abs/2607.10684
[34] https://arxiv.org/abs/2605.26026
[35] https://www.ncbi.nlm.nih.gov/pmc/articles/PMC9125696/ , https://www.ncbi.nlm.nih.gov/pmc/articles/PMC9046271/ , https://arxiv.org/html/2512.03869v3
[36] https://pmc.ncbi.nlm.nih.gov/articles/PMC10333175 and https://www.ncbi.nlm.nih.gov/pmc/articles/PMC9520629/
[37] https://www.frontiersin.org/journals/neuroinformatics/articles/10.3389/fninf.2025.1628538/pdf
[38] https://arxiv.org/pdf/2404.03010 and https://arxiv.org/html/2508.11374v1
[39] https://pypi.org/project/pyclesperanto/ and https://pypi.org/project/pyclesperanto-prototype
[40] https://arxiv.org/abs/2510.27646

## The bioimage.io zoo, as scanned 2026-12-09

- The legacy `collection.json` on the EBI host reset the connection; the listing that works is the Hypha API, `https://hypha.aicell.io/bioimage-io/artifacts/bioimage.io/children?limit=2000` (305 items, 185 models, each with its manifest; file sizes under `.../artifacts/<alias>/files/`).
- No model targets vessels, microglia or nodes along fibres. Only 6 models carry ONNX weights, none relevant, so a zoo model here runs through `bioimageio.core` with CPU torch (about 200 MB) or TensorFlow.
- The closest models each have a `bmz-*` entry in the pool: spot (SpotMAX-AI, CochleaNet), denoise and restore (DnCNN, 3D Noise2Void, 3D CARE), thin structure (FAST actin), cell and nucleus (Cellpose cyto3, Cellpose-SAM, a nucleus U-Net).
