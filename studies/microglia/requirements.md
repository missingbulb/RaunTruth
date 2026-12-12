# The Microglia Finder page's requirements

What a person using the Microglia Finder page sees and can do beyond the shell, which
[the shell's requirements](../../dev/requirements/requirements.md) state with the conventions this spec
follows too: tags, their order, **Tentative** and **Undecided**.

## `req/microglia` The Microglia Finder page: microglia in Iba1 sections, one focal plane

Set by the owner on 2026-12-08: a 2D study of the hippocampal sections in the study's Drive root (`Data/`,
Olympus cellSens `.vsi` + `.ets`, DAPI / Iba1 / CD68, one widefield plane each). A cell is its soma: the model
(`model.schema.json`) lists each cell's soma centre and, where measured, its radius. Processes, branching and
volume wait for z-stacks (`docs/STATE.md`).

- `req/microglia/algorithm` Run algorithm finds the image's microglia in the browser, one cell per soma, with the
  default of the study's algorithms; their precision and recall are unknown until there is ground truth.
  <details>

  Asked by the owner on 2026-12-08 ("the initial algorithm for detection"), a quick first version, not a tuned one:
  `docs/ALGORITHM.md`, M1. The study's Python (`algorithm/microglia_finder.py`, numpy and scipy only) reads the pair
  the page keeps (`req/shell/image/cellsens`) and returns a `microglia-model/1` answer (`model.schema.json`): each
  cell's soma centre in the image's pixels, its radius where measured, none checked. `web/algorithms.json` lists
  `bright` (the default, set by the owner on 2026-12-08) and `blobs`; `web/algorithm_metrics.json` records both as unmeasured, precision and recall
  null. Test: `algorithm-tests/test_finder_bridge.py`.
  </details>

- `req/microglia/algorithm/finds-somata` Each version finds each soma once, at its centre, with its half-height radius, whatever the image's pixel size or orientation.
  <details>

  None on the processes, and none in the image's damaged areas (`req/shell/data/damaged`); every size in µm, from the
  file's own pixel size. On drawn cells: it says nothing of the finder's quality on the sections. Test:
  `algorithm-tests/test_finder.py`.
  </details>

- `req/microglia/algorithm/reads-the-pair` The finder reads a cellSens image in plain numpy, from the pair the page keeps as one file and from a `.vsi` with its folder beside it alike.
  <details>

  The page's Python has no slideio, so the reader is numpy's (`algorithm/cellsens.py`), the layout the page's own
  reader reads. An image it cannot read (compressed, a z-stack, a `.vsi` without its folder) says why. Test:
  `algorithm-tests/test_reader.py`.
  </details>

- `req/microglia/algorithm/scored-by-place` A model is scored against ground truth by pairing cells one-to-one, nearest first, within a soma radius.
  <details>

  `scorer.py` (`req/shell/study/scorer`). Undecided cells count neither way, and where the truth lists checked areas
  only cells inside them count. Test: `algorithm-tests/test_scorer.py`.
  </details>

- `req/microglia/files` The page opens the study's `.vsi` images, from Google Drive and from this computer.
  <details>

  Set by the owner on 2026-12-08. `files` in the study's `study.json`; the shell reads the `.vsi` and its `.ets`
  (`req/shell/drive/kept-images`). Iba1 and CD68 show at first, DAPI hidden. Test:
  `web-tests/test_study_contract.py`.
  </details>

- `req/microglia/truth/actions` The tagger's work is GT actions on cells named by id: a verdict, a cell added, an area checked; the file holds the cells approved and added, checked, and those undecided, unchecked.
  <details>

  Asked by the owner on 2026-12-08 ("the basic work for GT tagging controls"). **Tentative**: built before the owner
  walked it. `web/model/gt_actions.js`: the finder's cells keep its ids (c1, c2, …), a cell the tagger adds is
  u1, u2, …, approved as it is added, and their no removes it; a no on a finder's cell leaves it out of the file (the
  history keeps it). The model is final (`req/shell/ground-truth/final`) once every finder's cell has a verdict and every
  pixel of the image is checked for missed cells, whatever the areas. Test: `web-tests/test_microglia_gt_actions.py`.
  </details>

- `req/microglia/truth/add` While annotating, a click on no cell in the walk's area adds a cell the finder missed there; the right-click menu adds one anywhere.
  <details>

  Asked by the owner on 2026-12-08 (click to add a missed cell). **Tentative**: a click, not a drag, on the image away
  from every cell, inside the framed area, adds a cell at that point, drawn as a thin magenta ring at its soma; a click
  outside the area adds nothing; Ctrl+Z takes it back. Right-clicking offers Add a cell here, or Remove added cell #n on
  one, Approve, Reject and Undecide on a finder's cell, and No missed microglia here in an area not yet checked, each the
  GT action its task control makes. Test: `web-tests/test_microglia_truth_tasks_page.py` (the click; the menu is not tested).
  </details>

- `req/microglia/truth/keys` While tagging, F is a microglia, J is not, Space is the area's No missed microglia here, Backspace is Back and S is Skip.
  <details>

  The scheme every study shares (`req/nor/truth/keys`, `req/shell/image/keys`), declared in `study.json`'s `actions`.
  Test: `web-tests/test_microglia_truth_tasks_page.py`.
  </details>

- `req/microglia/truth/marks` While annotating, a candidate waiting is a faint white ring, a decided one's ring goes, an added cell keeps a thin magenta ring, and the walk's cell and area are ringed and framed in magenta.
  <details>

  **Tentative**. Magenta because the image's own colours, the file's Iba1 green and CD68 yellow, sit farthest from it: on a
  section's brightest 5% of pixels (as shown, DAPI hidden) its median cosine similarity in RGB is 0.33, against 0.63 for
  cyan and 0.78 for white (measured 2026-12-09 on `112-3_current_3667.vsi`, once the study left the channels' colours to
  the file). It is also the ring of Edit
  History (`groundTruth.ring`). The Model menu switches Candidates and Added cells while annotating, and Cells,
  Rejected by you and cell numbers while viewing. Test: `web-tests/test_microglia_truth_tasks_page.py`.
  </details>

- `req/microglia/truth/summary` The Summary box counts the cells inside the summary's mask, those rejected left out, and how many the tagger approved.
  <details>

  **Tentative**. Set by the owner on 2026-12-08: the box shows the count alone, no words with it, and nothing before
  there are candidates; Download Summary keeps its two rows, the cells and those approved (`req/shell/summary/mask`).
  The Save popup has no message while nothing is decided. Test: none yet.
  </details>

- `req/microglia/truth/tasks` While annotating, the tasks are one walk, area by area, one candidate cell at a time in the left bar, each area ending with its check for missed cells.
  <details>

  Asked by the owner on 2026-12-08, the NoR study's walk (`req/nor/truth/order`) for a cell that is a point.
  **Tentative**. The image is cut into the shell's areas, 8 × 8 at first (`req/shell/ground-truth/areas`); in each,
  its candidates top to bottom, the cells added there, then its check. The open area's row alone is listed ("Area 2"),
  its steps Candidates 1/3 and Missed at its head, Back and Skip on its row; the candidate shows under them as a crop of
  the image twice as wide as tall, its soma ringed, with A microglia and Not a microglia side by side under it. A
  verdict moves on to the walk's next step not done, and once none is left to Save. The walk's area is framed on the
  image and zoomed to as the walk enters it; a cell clicked on the image opens its step. Test:
  `web-tests/test_microglia_truth_tasks_page.py`.
  </details>

- `req/microglia/truth/walk-pure` Where the walk stands next is computed from the model and the view state alone.
  <details>

  Set by the owner on 2026-12-11 (missingbulb/RaunTruth#1313). The walk's steps, its next step not done, a verdict
  moving it on, Skip, Back, an area opened and where it stands once its step is gone are each worked out from the
  model, the field its areas cut and the shell's view state (`req/shell/study/watched`), with no page: the tasks, the
  right-click menu and the image draw what they say. Test: `web-tests/test_microglia_gt_actions.py` (`test_walk.mjs`).
  </details>
