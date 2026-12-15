# Model, hints and history: no "candidate"

Approved by the owner on 2026-12-15 (answers below override the design text where they differ); a part is a
requirement once it is in [`dev/requirements/requirements.md`](../../../dev/requirements/requirements.md).

## The owner's calls, 2026-12-15

- Model elements are model elements, visible in the viewer. Probabilities are editing helpers; the shell draws, cuts
  and scores nothing by them. A published model is its publisher's responsibility, approvals and rejections included.
- Storage: one file, sections; the viewer reads only `model`.
- Edit Mode looks: a per-study decision, delegated (section 3).
- NoR's word is "node"; its UI texts as listed in section 9.
- Vascular keeps all its current UI texts ("low-confidence vessel", "Low confidence · N µm", "low confidence: 0.xx");
  section 9's Vascular rows are not taken.
- BBB's and Microglia's texts as listed in section 9 ("To decide").
- A Vascular area marked done approves what stands, doubtful vessels left unanswered included (they are kept, not
  rejected).

## The owner's calls, 2026-12-15 (later)

- Vascular Edit Mode draws a vessel not yet approved in orange (`UNVERIFIED`, `#ff5100`), not cyan or green: "Green
  means done". One stroke, no dark rim; the row of section 3 is superseded on this.
- Rendering costs no more by review state or probability: the counts are main's again.
- The word ban scans NoR but its two dated records, `lab/ledger.md` and `lab/history.md`.


Design only; nothing tracked changed. Checked against branch `claude/confident-knuth-6r2a9r`, 2026-12-15.
Supersedes `DESIGN.md` (v1); what changed is listed at the end.

## 1. Concepts

- **Model element**: one item of a model. Every element an algorithm emits is a model element, drawn in the viewer
  like any other. There is no withheld set and no state word on an element.
- **Hint**: an editing helper an algorithm hands the tagger about one model element: `probability` (0-1, a ranking
  where uncalibrated, absent when the algorithm measures none) and an optional study `reason`. Read only in Edit Mode.
- **History**: what a person did. Approving is the shell's `approve`; an area looked through is the shell's `checked`;
  rejecting is a study action that removes the element (BBB: sets its class, below). "Not yet approved or rejected"
  is derived from the history in Edit Mode and stored nowhere.
- **A published (common) model** is its publisher's responsibility, approvals and rejections included. A scorer
  matches a model to a model and reads no history (format doc call 8, `req/shell/study/scorer`, both existing).
- **The shell has no opinion about probability**: it draws nothing by it, cuts nothing by it, scores nothing by it.

## 2. The run output and the stored file

```json
{"model": {…the study's schema…},
 "hints": {"<element id>": {"probability": 0.35, "reason": "faint"}}}
```

- Hint keys are ids of elements in `model`, in the form that study's `approve` already names them (vascular: a link's
  `a-b`, as `model.js:359` keys approvals). Either field may be absent; an element with neither has no entry.
- Validated once in the shell, `web/models/hints.js`, mirror `lab/hints.py`: keys ⊆ the model's ids, probability in
  [0, 1], `model` valid against the study's schema.
- **Stored file: one file, sections** (approved). `rauntruth-model/2` stays `model | history | snapshots`; hints
  live only inside the run's snapshot. No top-level `hints`, no new Drive call, no migration.
- **Shell's whole role**: on opening Edit Mode it already inflates the run snapshot to replay
  (`truth_actions.js:232`); it keeps that snapshot's `hints` and hands them to the study there. A viewer-mode render
  is handed neither hints nor `work`, and a viewer load reads `image` and `model` and stops: no `withWork`
  (`:392-396`), no replay, no inflate.
- **Files written before.** A vascular run snapshot of before (`vessel-model/2`, edges with `state`) is read at one
  seam with the meaning it was written with: an edge whose state is not `'vessel'` enters the model only through that
  history's `approve` (the retired word is not spelled). The four stored files and any draft therefore still replay
  `verified`; drafts take the same path (`truth_history.js:156` calls `check()`). The model's optional third link
  column (`confidence`) stops being written and is ignored on read; `vascular/4` keeps its version (hard rule 12).

## 3. Rendering, per study

No shell look, no `unverified_look.js`. Verified first: NoR, BBB and Microglia already hide a decided element's
mark in Edit Mode (`#overlay.gt g.yes path`, `.bbb-gt .found.yes/.no`, `.mg-gt .found.yes/.no circle`:
`display: none`), so there "nothing after a verdict" is today's behaviour and no approved mark shares the screen
with an unverified one. Only Vascular draws both at once, so only Vascular needs a second colour.

| Study | Viewer | Edit Mode, not yet approved or rejected | Probability on the active task | Colour, nominal cosine |
|---|---|---|---|---|
| Vascular | every model element one colour, one alpha (model view white .8; over the stack `overlayColour` .7) | cyan `#00e5ff`, thin, on the existing dark `RIM`; over a depth palette `unverifiedColour`'s pick, green `#00ff00` for all four (a 30° wheel against the palette's stops, its overlay, the channels alone and together, amber); approved ones as the viewer draws them | canvas: three dash bins on the active item's vessel, else on its area (under ⅓ dotted, ⅓-⅔ short, over ⅔ long, none: solid); context menu: its kept note "low confidence: 0.xx" on any vessel not yet approved; a left click opens the menu on a doubt alone | red 0, blue .74, red+blue .52, overlay green .67, dense amber .45, model white .82, hover teal .97 (over a palette: turbo .85, viridis .83, plasma .81, cool .87, as `test_unverified_colour.mjs` measures) |
| NoR | nodes in the Finalists colour, as now | today's waiting look, unchanged | none: no finder emits one | no new colour |
| BBB | fragments as thin white rings; the dashed "unsure" ring leaves the viewer (`layer.css:10`) | today's waiting ring (white .7) | the active fragment only: dashed ring and "small" on its card (a reason, no number) | no new colour |
| Microglia | cells as now | today's waiting ring | none | no new colour |
| Shelves | books as now (white over black) | as now | "NN% sure" in the row's hover help of a book not yet approved, Edit Mode only | no new colour |

**Vascular's colour, why.** v1's amber is taken: `DENSE = '#ffb020'`, dashed `[6, 4]` (`model_canvas.js:21,180`),
cosine .99. Cyan is the complement of red: 0 against one channel and clear of the green overlay and the amber.
Two weak spots, said plainly: hover teal `LIT #4fd1d9` (.97; transient and three times wider), and the plasma depth
palette, whose overlay is mint `#00ffbb` (.98). So the colour is a function beside `overlayColour`,
`unverifiedColour(depthKey)`, one entry per palette chosen by the same max-min-cosine search the guard runs.
All cosines here are against nominal colours, indicative only; the numpy pack's rule asks for the image's own
bright pixels, which the guard measures on the test's drawn stack.

**Vascular removals**: `.35/.7/.3` (`model_canvas.js:177`), `UNSURE '#9db8ff'`, `UNSURE_ALPHA`, the model view's
two layers (`:162-166`), `FADED` on items (`item_pictures.js:77,106,164`), "always show, faded" in
`req/vascular/model/view`.

## 4. Per study: algorithm and page

**Vascular, Python.** `as_model` (`vessel_model.py:123`) today keeps only `CONFIRMED` edges; it now keeps every edge
the version emitted and returns `{model, hints}`. `probability` per edge = the share of its centerline inside the
confident mask, the number the old cut used (`:522`), so "under 0.5" is exactly the former set. `confidence` (median
signal over `SEED_SIGMA`, `:509`) is a second ranking: while re-measuring, compare the two by how each ranks right
against wrong steps on the truth, and keep the better; default the share. Inside the versions an edge keeps a
working flag `faint` (which trace it came from, a fact) that v2's speck test and `prune`/`snap` read; it never
leaves Python. Renames: `CANDIDATE_SEED_SIGMA/GROW_SIGMA` → `FAINT_*`, `CANDIDATE_BELOW` → `FAINT_BELOW`,
`snap_candidates`/`prune_candidates` → `snap_faint`/`prune_faint`. `dense_regions` and "a junction is three or more
edges" count every edge.
*Drop the very faintest?* Recommend no new cut in this PR: stubs, specks and islands already go (`prune`, v2, v5),
and the owner's example is a 35% vessel a tagger rejects. The re-measure reports precision by probability band;
a floor, if the bands argue for one, is a later version of its own under the lab's keep rule.

**Vascular, page.** `SegmentState`, `STATES`, `proposed`, `confidence` leave `model.js`; `isCandidate` → "not yet
approved" from `work`. The walk's Doubts step is the study's own editing rule: the area's unapproved vessels with
probability under `DOUBT_BELOW = 0.5` (in `walk.js`, not the shell), lowest first; Reject removes, Keep approves.
To settle when building, defaulting to today's outcome: an area marked done approves what stands and rejects doubts
left unanswered (`req/vascular/truth/tasks`).

**NoR: "node".** v1 said "detection" because the old list held every spot the finder considered, filter failures
included, and those are not model elements. Resolved by what the code already does: the page lists only passes
(`candidates.js:171`, `req/nor/find/nors-only`), so each listed item is a node. Filter failures are the finder's
inspection ("filtered out"), kept in Python and the lab for tuning, never in the run output, the model or the
viewer; v1's question 5 is moot, the page has no such view ("Rejected by you", blue, is a tagger's no).
`candidates.js` → `nodes.js`, `test_candidates.mjs` → `test_nodes.mjs`, the `req/nor` tags under `candidates/` → `nodes/`,
`cands` → `nodes`, the CSV `_candidates.csv` → `_nodes.csv`; the schema's optional top-level `confidence` goes
(no finder writes it). 66 files, mechanical.

**BBB and Microglia: `checked` out of the model** (format-doc phase 2a, as Shelves and NoR already are).
`document()` stops writing `checked`, `checked_areas` (and BBB's `uncertain`); `work(model)` returns
`{approved, checked}`; `load` takes `work` back; `check-area` becomes the shell's `checked`. Finders stop emitting
`checked: False` (`bbb.py:137`, `microglia_finder.py:66`); BBB's "small" becomes a hint `reason`; Microglia's
`strength` is in sigmas, not a probability, and nothing on the page reads it, so it emits no hint. `undone(doc,
work)` is added to both modules so the lab still leaves out a half-tagged file (`fetch.py:115-124`). Scorers: every
truth fragment counts by its `vessel`, every truth cell is a cell, the whole image is the area; the "undecided" and
"checked areas" lines leave both `SCORING` texts. That is a definition change, the one calls 4 and 8 already made;
no number moves, both studies' metrics read "on no ground truth yet". Schemas become `bbb-model/2`,
`microglia-model/2`; no stored files, no migration.

**Shelves.** `confidence` → `hints[id].probability` (Tesseract's, uncalibrated: a ranking); the page model drops it.

## 5. Scores that move (Vascular only)

The scoring definition does not change ("a model's vessels are all its edges"); the answers do, since faint edges
are now in them. Per version: **fp** rises (most faint length is unmatched), **tp** rises and **fn** falls by the
faint length that lies on truth, so **precision falls and recall rises**; the width share and log-radius error move
slightly (more found steps). A fresh run's Summary (segments, total length, caliber split, junctions) moves the same
way; stored files' numbers do not. The ordering of v2-v6 may change: v2's and v5's cuts act on faint edges, which
were never scored before. Trust: one image with ground truth plus provisional tiles, so every number is indicative.

Proof, replacing "bit-identical `as_model`": for every registered version on the lab set, (1) the version's internal
output hashes identical before and after (the renames changed nothing), and (2) the new model with its faint links
taken out equals the old model, links and points, bit for bit. Only then is the difference the inclusion alone.

Record (`quality-per-version`): `python3 lab/run.py vascular --write` rewrites `algorithm_metrics.json` for every
version; a LEDGER row gives before → after per version and the band table; `lab/perf.py` snapshots are retaken.
The dataset SHA does not move (truth files untouched).

## 6. Requirements to rewrite

`req/shell/study/model-schema` (its "hints … never saved in it and never scored" becomes: every emitted element is
in the model; only the probability is beside it), `req/shell/study/scorer` (unchanged, cited), format doc Snapshots,
hard rule 2 and call 6 (no `confidence` in a model); `req/vascular/model/view`, `model/no-undecided` (its
**Tentative** resolved: left alone is in), `model/graph`, `model/ground-truth`, `truth/tasks`, `truth/menu`, the
summary's "over the confirmed vessels"; the `req/nor` tags under `candidates/` → `nodes/`, `req/nor/model/nodes`; BBB, Microglia
and Shelves model and scorer requirements; `shell-states.json` cases brought to the owner as questions.

## 7. Guards, written first and seen failing

1. Viewer ignores hints: a run output rendered in viewer mode with and without `hints`: identical pixels (per study).
2. Viewer is handed nothing: in viewer mode the study receives no hints and no `work`; opening a stored file counts
   zero replays and zero inflates.
3. A verdict ends the hint: approve an element, scramble every probability: Edit Mode pixels unchanged for it.
   Vascular and BBB add: scrambling changes no pixel outside the active task.
4. Contract: `test_study_models.py:56` widens from schemas to run outputs (`{model, hints}`, keys ⊆ ids, no state
   field); BBB and Microglia documents hold no `checked`; a scorer returns the same counts whatever the history.
5. The word: a declared check in the `nor-finder` pack over `web/`, `studies/`, `lab/`, `dev/requirements/`,
   schemas, `study.json`, tests and skills. Left: `version_history.md`, `development_history.json`, `LEDGER.md`, the
   format doc's history, `dev/tools` trick pool and recipe book. Skills, per file: fixed where it names an item
   under review (`designing-a-scoring-method`, `designing-task-uis`, `writing-version-history`,
   `improve-on-ground-truth`, `mutating-an-algorithm`'s "filtered candidates", `refitting`, `borrowing`,
   `solving-a-transformed-view`, `fusing-algorithms`); left where it is generic CV or plain English
   (`explaining-to-a-child` "candidate generator", `algorithm-ideation`, `image-algorithm-development` "candidate
   crops", `mutating`'s stage name and "candidate for a switch"), each by a waiver line with its reason.
6. Vascular colour margin: `unverifiedColour` per palette against channels, overlay, palette stops, amber and the
   drawn stack's bright pixels.
7. Old vascular fixture (states in its snapshot) replays `verified`.
8. The subset proof of section 5.

## 8. One PR

| # | Commit | Size |
|---|---|---|
| 1 | Requirements; guards 1-7 failing | 550 |
| 2 | Shell: `hints.js`/`hints.py`, contract, viewer reads model only | 400 |
| 3 | Vascular Python, subset proof, re-measure, ledger | 350 + metrics |
| 4 | Vascular page | 600 |
| 5 | BBB and Microglia: hints, `checked` to history, scorers, `undone` | 700 |
| 6 | Shelves | 100 |
| 7 | NoR rename to "node" | 66 files, mechanical |
| 8 | Skills, docs, format doc, `Version-history:` line | 200 |

About 3,200 lines. **Rollback**: revert the one merge, and `algorithm_metrics.json` returns with it. Files saved
meanwhile: the envelope and `vascular/4` are unchanged; a new-shape snapshot does not replay on the old page, and
`check()` then appends a base of the stored model (`:380`), history lines kept. BBB and Microglia have no stored
files. **Network calls: none added or altered.**

**PR #1535** (open, v7): touches no state or hint code, but rewrites `algorithm_metrics.json` and adds to
`LEDGER.md`, `requirements.md`, `vascular.py`. Merge it first; this PR then re-measures v2-v7 together. If it is
still open, the metrics conflict is resolved by regenerating, never by hand.

## 9. UI texts to approve (one batch, each its own question)

| Where | Now | Proposed |
|---|---|---|
| Vascular `seen.js:46` | "N low-confidence vessel(s) still to approve or decline" / "Every low-confidence vessel has your verdict" | "N doubtful vessel(s) still to keep or reject" / "Every doubtful vessel has your verdict" |
| `summary_view.js:78` | "N low-confidence vessel(s) to review" | "N doubtful vessel(s) to review" (Edit Mode only) |
| `tasks.js:54` | "Low confidence · 120 µm" | "35% · 120 µm" |
| `menu3d.js:32` | "low confidence: 0.35" | "35%" (active item only) |
| `walk.js:604` | "Only on a low-confidence vessel" | "Only on a doubtful vessel" |
| `algorithms.json` v2 | "Drop a low-confidence vessel that is a speck, not a line" | "Drop a faint vessel that is a speck, not a line" |
| NoR `study.json:73,144` | "candidate numbers"; "Finding candidates (the slow part)…" | "node numbers"; "Finding nodes (the slow part)…" |
| NoR `nor.js:93,124,168` | "Finding candidates…"; "Candidates (CSV)"; "Press Find Candidates." | "Finding nodes…"; "Nodes (CSV)"; "Press Find Nodes." |
| NoR `nor.js:56,187` | "Options of the candidates' cards"; "The candidates", "N candidates' outlines" | "Options of the nodes' cards"; "The nodes", "N nodes' outlines" |
| NoR summary | "No candidates yet." | "No nodes yet." |
| NoR `tasks.js:40,47` | "Vote on candidates with the thumbs, …"; "Every candidate in the area decided, …" | "Vote on nodes with the thumbs, …"; "Every node in the area decided, …" |
| NoR `tasks.html:21-22`, `walk.js:164` | "The selected candidate", "Previous/Next candidate"; "Vote on at least one candidate" | "… node" in each |
| NoR Edit History (`gt_actions.js:144,472`) | "its candidate is gone"; "a candidate" | "its node is gone"; "a node" |
| BBB `study.json:56` | "…a thin ring; dashed where the algorithm is unsure" | "Each 3D piece of the CD31 wall, a thin ring" |
| BBB `study.json:57` | "Candidates"; "The fragments waiting for your verdict, each a faint ring; dashed where the algorithm is unsure" | "To decide"; "The fragments waiting for your verdict, each a faint ring" |
| BBB `algorithms.json:7` | "…the small ones marked unsure" | "…the small ones noted as small" |
| Microglia `study.json:49` | "Candidates"; "The candidate cells waiting for your verdict, each a faint ring" | "To decide"; "The cells waiting for your verdict, each a faint ring" |
| Microglia `tasks.js:25,84`, `walk.js:146`, `gt_actions.js:189` | "Every candidate in the area decided, …"; row "Candidates"; "Decide every candidate"; "N candidates" | "Every cell …"; "Cells"; "Decide every cell"; "N cells" |
| Shelves `summary.js:39` | "<view>, NN% sure" always | the same, only on a book not yet approved in Edit Mode |

Also owed as approval questions: each change to what a `shell-states.json` state shows.

## 10. Risks

- Vascular's precision drops on the page's metrics table for every version; the ledger must say why beside the numbers.
- A model published without tagging now shows every faint vessel to viewers; that is the owner's stated intent.
- Hints per vascular link grow the run snapshot (deflated); unmeasured.
- Cyan's two weak spots (hover teal, plasma) rest on the per-palette guard.
- BBB and Microglia scoring loses partial-area truths: a half-tagged file is left out whole (`undone`), not scored in part.
- Not verified: Shelves' Edit Mode row behaviour beyond `summary.js:39`; PR #1535 not read line by line.

## What changed from v1

1. `hints.offered` and the shell-level "unverified" concept and look are gone; every emitted element is a model element.
2. Vascular's faint edges enter the model with a low probability; scores move and are re-measured (v1: unmoved).
3. The bit-identical proof became a subset proof plus an internal-output hash.
4. The look is per study; only Vascular gets a colour, cyan (v1's amber collides with the dense-region mark).
5. NoR's word is "node"; filter failures stay inside the finder; v1's question 5 dropped as moot.
6. BBB and Microglia move `checked`/`checked_areas` to the history in this PR, scorers included (v1: deferred).
7. Old vascular snapshots keep their old meaning at the read seam, so stored files still replay verified.
8. Guards for a shell look (colour margin everywhere, "probability is local" everywhere) became per study.
9. Microglia emits no hint; NoR's schema loses its optional `confidence`.
10. The UI-text approval list is concrete; PR #1535's overlap is wider than v1 said (it rewrites the metrics file).
