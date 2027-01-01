# Vascular Measurements — read this first

Detect and quantify cerebral blood vessels in CD31 confocal images: **categorize** (caliber),
**count** (branch segments) and **measure** (centerline length), on the owner's z-stacks (3D, four Marianas 20×
CD31 stacks on Google Drive, `data/README.md`). [`algorithm/`](../algorithm/vascular.py) is the study's whole code:
it reads a stack and keeps every extraction version side by side (v7 the default), each drawing the vessel model
(`vessel-model/2`) the owner corrects into ground truth, and it scores a model against ground truth. The shared
lab (the repo's `lab/`) fetches, runs and scores; the study's research records are in [`../lab/`](../lab/README.md).
The first pass's 2D figure-panel pipeline (`measure_vessels.py`, `annotate_overlays.py`) and the early 3D spikes
(`trace_vessel_graph.py`, `export_stack_view.py`) are retired; they are in git at commit e49f676.

Migrated from [missingbulb/vascularColoring](https://github.com/missingbulb/vascularColoring)
on 2026-10-31 ([`MIGRATION.md`](MIGRATION.md) lists every capability and where it stands). Still there, not here: the figure and PDF files the literature's READMEs
show (they link to that repo, by the owner's choice).

## Read next

- [`WORKING-GUIDE.md`](WORKING-GUIDE.md) — the owner's rules for images, overlays, metrics and calibration.
- [`STATE.md`](STATE.md) — where things stand and the agreed next step.
- [`3D-STACKS.md`](3D-STACKS.md) — the 3D work, the vessel model and the owner's decisions on it.
- [`../lab/README.md`](../lab/README.md) and its `LEDGER.md` — how the versions are run and scored, and every attempt.
- [`scoring.md`](scoring.md) — how a model is scored against ground truth (3D tube overlap, in µm), why, and its validation.
- [`literature/README.md`](literature/README.md) — one digest per paper (read the digest, never the PDF),
  [`literature/METHODS-SYNTHESIS.md`](literature/METHODS-SYNTHESIS.md) and
  [`literature/BIOLOGY-INVARIANTS.md`](literature/BIOLOGY-INVARIANTS.md).

The study's working rules are in the `nor-finder` local pack; research-project's rules govern as for every study here.

## Run

From the repository's root:

```
python3 lab/fetch.py vascular                     # the owner's stacks and corrected models into data/raw/
python3 lab/run.py vascular                       # every extraction version on every stack, scored
python3 -m pytest studies/vascular
python3 studies/vascular/lab/compare_versions.py STACK OLD NEW OUT --truth TRUTH   # the old and new answers over the whole field, every difference numbered: the review that closes a cycle
```

## The page

The page reads the stack itself and shows it in the shell's 3D viewer, flattened and slice by slice, the channels in
the file's order, and contrasted up to the 99.9% quantile (`study.json`'s `view.upper`;
`req/vascular/stack-view`); `algorithm/vascular.py` is what Python runs, through the shell's bridge: its `read` opens the stack's CD31, and
Execute runs one of its `VERSIONS` on it in the page
(`req/vascular/model/run`: Processing's Execute; the page's Python is `algorithm/` as it is; the study's list,
`web/algorithms.json`, gives each version's name, icon and How the algorithm works there, as its `TITLE`, `ICON` and
`STEPS` state them, and `web/algorithm_metrics.json`, written by `python3 lab/run.py vascular --truth drive --write`,
its precision and recall, scored by the top-level `scorer.py` on two models of `model.schema.json`; `vascular.model` turns a version's answer into that model). The site ships no
drawn models. The left bar is the shell's (`req/shell/left-bar/shells`): `web/ground-truth-tasks/tasks.html` and `web/summary-box/summary.html` fill its
Ground Truth Tasks and Summary boxes; Processing and how the model shows are the shell's (`req/shell/processing/runner`,
`req/shell/image/toolbar`). The study's code runs in
the shell's sandbox (`req/shell/study/sandbox`), none of it in the page: `web/logic.js` makes the run of the algorithm's answer, draws the model over
the stack or beside it (in 3D as a glTF, `web/model/vessel_gltf.js`, in 2D as SVG, `web/model/flat_vessels.js`, what of it shows
`web/model/shown.js`; `req/vascular/model/view`, `req/vascular/model/correct`), takes the drags, the connecting and the drawing of a missed vessel
(`web/model/drags.js`), offers the right-click items (`web/model/vessel_menu.js`, `web/model/menu_items.js`), keeps of the stack what Detected and
Missed show (`web/model/coverage.js`) and reads its widths and depths out of the voxels (`web/model/stack_reads.js`). Two panels, each in a frame of its own, are the Ground Truth Tasks
(`web/ground-truth-tasks/tasks.js`, the cards `cards.js` and their pictures `pictures.js`, the walk itself `web/model/walk.js`; `req/vascular/truth/tasks`, `req/vascular/truth/order`, `req/vascular/truth/marks`)
and Summary's eight numbers over a lassoed mask (`web/summary-box/summary.js`, the numbers `numbers.js`; `req/vascular/summary/metrics`, `req/vascular/summary/mask`), with Submit Ground Truth (`req/vascular/model/ground-truth`). Every edit is a GT action of the shell's log
(`shell.gt`): `web/model/gt_actions.js` holds the pure functions the shell replays (the items it reads are `web/model/model_items.js`),
each part draws from a snapshot of the shell's watched state (`req/shell/study/watched`), the study's own keys declared in `web/logic.js`; a test reads
the model and the walk of an open page through `web-tests/on_page.mjs`. Tests:
`web-tests/test_model_page.py` (Review: views and cards), `web-tests/test_vessel_tagging_saga.py` (Develop: a tagger
runs the algorithm, looks at its model in every view, corrects it and answers for it tile by tile),
both against the stand-in worker in `web-tests/stand_in.mjs`, and
`web-tests/test_study_imports.py` (the real Python importing in Pyodide). The model's format and edits are
`web/model/model.js` (`web/model/coverage.js` the review's tube), pinned
by `web-tests/test_model_js.py` (with `web-tests/test_gt_actions.mjs`: the ids and the GT actions) and, against the Python fit, `algorithm-tests/test_vessel_model_curve.py`.
