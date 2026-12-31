# Session warm-up — read this first

The map for a fresh session. If you read only one file, read this one, then
[`project-brief.md`](project-brief.md).

## What this project is

Automated detection, counting and length measurement of **Nodes of Ranvier** in two-channel
immunofluorescence microscopy images of CNS tissue. A node is identified by a **spatial
arrangement**, not by colour: two Caspr-labelled paranodes with a Na<sub>v</sub>1.6-labelled node
between them, all three collinear along one axon.

Three requirements, in order of dependency:

1. **MVP** — detect and count all nodes; output count, per-node coordinates, and a visualization
   for manual control.
2. **Horizontal-node selection** — pick the nodes oriented so length can be measured reliably.
3. **Node length** — plot-profile method on the Caspr channel, with a tunable threshold.

Full specification, including the parts the overview leaves unstated:
[`project-brief.md`](project-brief.md).

## Where things stand

[`STATE.md`](STATE.md) holds the current state — the default finder, its
scores, what to run — and is updated in every PR that changes it, so this file does not repeat it.

Run the tests: `pip install -r requirements.txt && python3 -m pytest web-tests studies` from the repo root (the page tests also need `npm i --prefix web-tests pyodide@314.0.7` and Playwright's Chromium). CI runs every test on Chromium, in the test image with no network (`dev/tools/test-image/`), on every PR and nightly (`.github/workflows/tests.yml`), and on each push to main whose tree no run tested yet (`.github/workflows/release.yml`), where a green run wakes the site release; nightly it adds Firefox and WebKit.
Fetch the raw data and score every finder: `python3 lab/fetch.py nor && python3 lab/run.py nor`

## What blocks starting

In priority order. The first two block the MVP; the third blocks §5.3 entirely.

1. ~~**Real sample images**~~ — arrived 2026-09-25: 55 single-plane, 3-channel TIFFs with pixel size
   in their metadata ([`../data/README.md`](../data/README.md)). Still no z-stack.
2. **Ground-truth annotations** on at least a few of them, plus the convention used to make them
   (what mark means "node"). Per the research playbook, ground truth is **annotated, never
   invented** — we do not get to label these ourselves.
3. **Native multi-channel files, not exports.** Blocks the µm output of §5.3, the z-stack that the
   reference horizontality criterion needs, and unambiguous channel identity. Not a blocker on
   detection at all — see [`requirements.md`](requirements.md) R1/R3.
   The 2026-09-25 files carry µm per pixel, so the µm output is unblocked; the z-stack and a
   recorded channel identity are still missing (the raw `.sld` has both).

## Settled — do not re-open these

- **The pipeline is scale-free and unit-free; physical units enter once, at output.**
  [`requirements.md`](requirements.md) R1 and R3.
- **Detection must be invariant to rescaling, rotation and reflection**, in three tiers — exact for
  the resampling-free transforms, within tolerance for the rest, and with the working scale range
  *measured* rather than promised. R2.
- **The node-length definition is not chosen up front.** All the definitions are computed and
  reported side by side; the owner's own hand measurements pick the winner later. R4. The owner
  should not be asked to choose a definition again — only to demonstrate how they measure a node.
- **The corpus includes pathological tissue, not only controls.** R5.

## Open questions for the owner

- **Should void nodes (Caspr pair, no Nav) and heminodes be counted and reported separately?** They
  are excluded by the current rules, they are biologically real, and their frequency changes with
  injury — so excluding them silently biases group comparisons. More pressing now that pathological
  tissue is confirmed ([`literature/node-biology.md`](literature/node-biology.md) §4).
- **What is the cost asymmetry between a false positive and a missed node?** Unstated, and it is
  the trade-off the MVP is tuned against.
- **Is there an existing lab macro or script for this?** The literature has none; an unpublished one
  would not surface in a search.

## How to work here

Claudinite's **research-project** pack governs, and its rules load into every session here, so
there is nothing to go and read. The parts that bite hardest on this project:

- **Show, don't tell.** Every algorithmic change is presented as a rendered comparison — original |
  result, and against ground truth where scoring applies — inline in the conversation. The picture
  leads; metrics confirm.
- **Prototype in the scratchpad first.** Tracked code is touched only after the visual result is
  right.
- **Don't overfit.** No single-image special-casing. And specifically here: **no rule may bake in an
  assumed node length**, because node length is what the project measures — which is also why the
  spec's 1–2 µm plausibility window becomes a ratio rather than a constant
  ([`requirements.md`](requirements.md) R1).
- **No absolute pixel or µm constants anywhere in a decision rule**, and every change is checked
  against the transform-invariance harness before it is scored for accuracy (R2).
- **Record each accepted change** as a numbered iteration note (`R1`, `R2`, …) — what was wrong,
  what changed, the metric delta, and *what was tried and rejected*.

Standing preferences learned so far are folded into this doc; if the owner corrects *how* work is
done, it belongs here (or in the doc that owns the topic), not just in the reply.

## Environment

Keep the dependency set small.

The project's own stack — numpy, scipy, pillow, matplotlib — is declared as an `env` requirement
on the local pack, so the environment image installs it from `requirements.txt` and a session
should find it already present. If SessionStart halt-gates saying it is missing, the setup script
needs re-pasting into the environment's Setup script field; nothing project-specific goes in that
body.

`pymupdf` is **not** in `requirements.txt` and is installed ad hoc: it is for reading source PDFs,
which is intake work, not part of the pipeline.

- **No `pdftoppm` / poppler.** Render PDFs with PyMuPDF in-process, not a system binary — the
  built-in PDF reader fails on this box for exactly that reason, on every PDF.
- **Do not trust the harness's reported PDF page count.** It has been wrong on every PDF attached
  to this project so far, sometimes by a lot (a 4-page overview reported as 26; a 29-page preprint
  as 201). Open the file with PyMuPDF and read `page_count`; extract all pages in one pass rather
  than working through the ranges the harness suggests.
- Outbound HTTPS goes through a proxy. Publisher `403`s are a policy boundary: don't retry, don't
  try sibling URLs, don't route around it. Record the source as unreachable and ask the owner —
  which is what [#6](https://github.com/missingbulb/RaunTruth/issues/6) did, successfully.
- **A web-search summary is not a source.** Two author attributions and one metric definition taken
  from search snippets in the first literature pass were all wrong, and only the PDFs caught it.
  Never write a name, number or definition into the notes from a snippet.
- Scratchpad, not `/tmp`, for throwaway renders and diagnostics. Only the final artifact and the
  code that regenerates it get committed.

## The study's map

This study is one of the page's studies; the repo's own map, and what the shell around it does, is
[`../../../REPO_STRUCTURE.md`](../../../REPO_STRUCTURE.md). Paths below are under `studies/nor/`.

```
web/         the study's page: its logic, its panels, algorithm_metrics.json (the lab's numbers); all its code runs in the sandbox (req/shell/study/sandbox)
web/logic.js the study with no page, in a worker: its state, the algorithm's steps, what is drawn over the image and picked on it, the right-click menu
web/ground-truth-tasks/, web/summary-box/  the two panels, each in a frame of the left bar: the walk with the current node's card, and the summary
web/model/gt_actions.js  the GT actions the shell's log replays (start, run, document, load, describe, where), as pure functions: a node has an id
             (c1, c2, … the finder's, kept by place across runs; u1, u2, … the tagger's added NoRs); the file is the study's model (`nor/2`, model.schema.json: `nodes`, each a number, a line and a red rectangle; the ids c… and u… are the page's own, numbers in the file and the history)
algorithm/   the finders and the page's entry, nor_finder.py: the only Python the page loads, and the code the lab runs
lab/         the research records: ledger.md, the lab's labels (truth/), browser measurements
data/        README.md: where the Drive images are and how the lab fetches them (the images stay out of git)
algorithm-tests/  the algorithm's requirements, on drawn images (synthetic_nor.py), never the study's own
web-tests/   the page's requirements for this study: its drivers and page tests
docs/
  WARMUP.md                          this file
  STATE.md                           where things stand: the default finder, the ground truth, what is next
  requirements.md                    standing constraints on HOW it is built, which no user sees;
                                     what the page does is ../requirements.md
  results/                           iteration notes; R1 is the first
  project-brief.md                   the specification, ingested from the owner's PDF
  project-overview-extracted-text.txt  verbatim PDF text, for wording questions
  figures/                           overview figures — ILLUSTRATIONS, not analysis inputs
  literature/                        the review; start at its README
```

**Ground truth.** The tagger's work (approve, reject = delete, lengths moved, NoRs added, areas checked) is GT actions in the shell's log
(`shell.gt`, `gt_actions.js`); the verdicts, the lines moved, the added NoRs and the checked areas are read from the log's model where they are
used (`web/model/nodes.js`, `web/model/walk.js`). Each Find Nodes is a new `run`, its output the NoRs the finder passes; it holds
no pixel masks, so a draft loaded with no Find Nodes draws each node from its box with no outline. The lab reads the file
through `truth.labels_of` (`algorithm/truth.py`): `/2` as it always was, `/3` as its approved nodes and added NoRs, and a label 0 for each node of the
history's last run that a `delete` in the history names and the file no longer lists (one absent with no delete is not known, and no label).

`algorithm/` is **the pipeline**: the finders the page runs and the lab scores; the lab tooling is the
shared [`../../../lab/`](../../../lab/README.md), and [`STATE.md`](STATE.md) says which file does what.
