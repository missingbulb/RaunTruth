# The Microglia Finder page's requirements

What a person using the Microglia Finder page sees and can do beyond the shell, which
[the shell's requirements](../../dev/requirements/requirements.md) state with the conventions this spec
follows too: tags, their order, **Tentative** and **Undecided**.

## `req/microglia` The Microglia Finder page: microglia in Iba1 sections, one focal plane

Set by the owner on 2026-12-08: a 2D study of the hippocampal sections in the study's Drive root (`Data/`,
Olympus cellSens `.vsi` + `.ets`, DAPI / Iba1 / CD68, one widefield plane each). Reset by the owner on 2026-12-12:
a cell is its whole outline, soma and processes, around a DAPI nucleus at its centre; its morphology (processes
counted and measured, by concentric circles and by a better measure) and CD68 inside the cells against outside them
are the study's results, so the outlines must be exact and the page gives tools to make them so. The model
(`model.schema.json`) lists each cell's soma centre, its nucleus, its outline and, where measured, its radius.

- `req/microglia/algorithm` Run algorithm finds the image's microglia in the browser, one cell per soma, with the
  default of the study's algorithms; their precision and recall are unknown until there is ground truth.
  <details>

  Asked by the owner on 2026-12-08 ("the initial algorithm for detection"), a quick first version, not a tuned one:
  `docs/ALGORITHM.md`, M1. The study's Python (`algorithm/microglia_finder.py`, numpy and scipy only) reads the pair
  the page keeps (`req/shell/image/cellsens`) and returns an answer, which `model` makes the run's output,
  `{model, hints}` (`req/shell/study/model-schema`): a `microglia-model/2` model (`model.schema.json`), each cell's soma centre in the
  image's pixels and its radius where measured, and no hint, since the finder's strength is in sigmas, not a
  probability. `web/algorithms.json` lists
  `bright` (the default, set by the owner on 2026-12-08) and `blobs`; `web/algorithm_metrics.json` records both as unmeasured, precision and recall
  null. Test: `algorithm-tests/test_finder.py`; its Python importing with numpy and scipy alone,
  `web-tests/test_study_imports.py`.
  </details>

- `req/microglia/algorithm/cd68` The finder finds the CD68 puncta in the plane, and the Summary box gives the share of CD68 inside the cells' outlines against outside them.
  <details>

  Asked by the owner on 2026-12-12 (`docs/research/cd68.md`). A punctum: CD68 over its 10 µm background by 5 robust
  sigmas, at least 0.3 µm². The page tallies it over the summary's region in four places, the cells, a 1 µm band
  round them, Iba1 no cell holds and the rest, so a reader sees where it sits. Tests:
  `algorithm-tests/test_cd68.py`, `web-tests/test_outline_tools.mjs`.
  </details>

- `req/microglia/algorithm/finds-somata` Each version finds each soma once, at its centre, with its half-height radius, whatever the image's pixel size or orientation.
  <details>

  None on the processes, and none in the image's damaged areas (`req/shell/data/damaged`), no pixel of which is read,
  so what they hold changes nothing found elsewhere (the owner, 2026-12-22); every size in µm, from the file's own
  pixel size. On drawn cells: it says nothing of the finder's quality on the sections. Test:
  `algorithm-tests/test_finder.py`.
  </details>

- `req/microglia/algorithm/morphology` Each cell's morphology is measured from its outline: its processes counted at the soma, its tips, branch points and process length, the classic concentric-circles (Sholl) profile, and a path-distance shell profile.
  <details>

  Asked by the owner on 2026-12-12. The classic Sholl: circles 1 µm apart round the nucleus, from just past the
  soma, each process crossing counted once (`docs/research/morphology.md` §1). The path-distance shells, the better
  measure proposed: the branches met at each 1 µm of distance along the cell from the soma's edge, so a process
  bending back is not counted twice and one running along a circle is not missed (§3.3, a hypothesis until there is
  ground truth). Sizes in µm from the file's pixel size. Test: `algorithm-tests/test_morphology.py`.
  </details>

- `req/microglia/algorithm/outlines` Each version outlines every cell it finds, soma and processes, one cell per DAPI nucleus inside an Iba1 soma, no two outlines sharing a pixel.
  <details>

  Asked by the owner on 2026-12-12; `docs/ALGORITHM.md`, M2. A soma with no DAPI nucleus in the plane is not a cell.
  Iba1 foreground by hysteresis with a ridge term for thin processes, split between cells by a level-ordered grow
  from their somata, each cell kept within 40 µm of its soma. Test: `algorithm-tests/test_outlines.py`.
  </details>

- `req/microglia/algorithm/reads-the-pair` The finder reads a cellSens image in plain numpy, from the pair the page keeps as one file and from a `.vsi` with its folder beside it alike.
  <details>

  The page's Python has no slideio, so the reader is numpy's (`algorithm/cellsens.py`), the layout the page's own
  reader reads. An image it cannot read (compressed, a z-stack, a `.vsi` without its folder) says why. Test:
  `algorithm-tests/test_reader.py`.
  </details>

- `req/microglia/algorithm/scored-by-place` A model is scored against ground truth by pairing cells one-to-one, nearest first, within a soma radius, and paired cells' outlines by their overlap.
  <details>

  `scorer.py` (`req/shell/study/scorer`). Every cell of the truth is a cell and the whole image is the area; no history
  is read, so a half-tagged file is left out whole by the lab (`req/lab/gt-tasks-done`), never scored in part.
  Outlines: the mean
  intersection over union of the pairs both outlined. Test:
  `algorithm-tests/test_scorer.py`.
  </details>

- `req/microglia/files` The page opens the study's `.vsi` images, from Google Drive and from this computer.
  <details>

  Set by the owner on 2026-12-08. `files` in the study's `study.json`; the shell reads the `.vsi` and its `.ets`
  (`req/shell/drive/kept-images`). Iba1 and CD68 show at first, DAPI hidden. Test:
  `web-tests/test_study_contract.py`.

  Set by the owner on 2026-12-09 (`req/shell/channels/rows`): the study's colours should come from the files, so it
  leaves each channel's colour to the file. Set by the owner on 2026-11-16, for its IX83 images: an Olympus cellSens
  image opens whole (`req/shell/image/cellsens`).
  </details>

- `req/microglia/truth/actions` The tagger's work is GT actions on cells named by id: a verdict, a cell added, an area checked; the file holds the cells not rejected, and the history the rest.
  <details>

  Asked by the owner on 2026-12-08 ("the basic work for GT tagging controls"). **Tentative**: built before the owner
  walked it. `web/model/gt_actions.js`: the finder's cells keep its ids (c1, c2, …), a cell the tagger adds is
  u1, u2, …, approved as it is added, and their no removes it; a no on a finder's cell leaves it out of the file (the
  history keeps it). A yes is the shell's `approve` and an area checked the shell's `checked`, kept in the history and
  handed back as `work` (`req/shell/study/model-schema`). The lab leaves out a ground-truth file with a finder's cell
  not approved, or part of the image not checked (`microglia_finder.py`'s `awaits`). The model is final
  (`req/shell/ground-truth/final`) once every finder's cell has a verdict and every pixel of the image is checked for
  missed cells, whatever the areas. Tests: `web-tests/test_microglia_gt_actions.py`,
  `web-tests/test_every_study_algorithm.py`.
  </details>

- `req/microglia/truth/add` While annotating, a click on no cell in the walk's area adds a cell the finder missed there; the right-click menu adds one anywhere.
  <details>

  Asked by the owner on 2026-12-08 (click to add a missed cell). **Tentative**: a click, not a drag, on the image away
  from every cell, inside the framed area, adds a cell at that point, drawn as a thin magenta ring at its soma; a click
  outside the area adds nothing; Ctrl+Z takes it back. Right-clicking offers Add a cell here, or Remove added cell #n on
  one, Approve, Reject and Undecide on a finder's cell, and No missed microglia here in an area not yet checked, each the
  GT action its task control makes. Test: `web-tests/test_microglia_truth_tasks_page.py` (the click, and a verdict taken back in the menu).
  </details>

- `req/microglia/truth/keys` While tagging, F is a microglia, J is not, Space is the area's No missed microglia here, Backspace is Back and S is Skip.
  <details>

  The scheme every study's walk shares (`req/shell/image/keys`), declared in `study.json`'s `actions`.
  Test: `web-tests/test_microglia_truth_tasks_page.py`.
  </details>

- `req/microglia/truth/marks` Each cell is drawn as its outline and its centre point, its nucleus or else its soma's centre; while annotating, a cell waiting is faint white, a decided one's outline fades, an added cell's is magenta, the walk's cell has the page's ring at its soma and its area a frame, both magenta.
  <details>

  The ring round the walk's cell is the page's since 2027-01-01 (`req/shell/study/sandbox/picking`): its outline is no
  longer magenta but in the look of any outline, and shows while it is the walk's whatever was said of it.

  **Tentative**. Magenta because the image's own colours, the file's Iba1 green and CD68 yellow, sit farthest from it: on a
  section's brightest 5% of pixels (as shown, DAPI hidden) its median cosine similarity in RGB is 0.33, against 0.63 for
  cyan and 0.78 for white (measured 2026-12-09 on `112-3_current_3667.vsi`, once the study left the channels' colours to
  the file). It is also the ring of Edit
  History (`groundTruth.ring`). The centre point stays on an approved cell and goes with a rejected one while annotating,
  asked by the owner on 2026-12-13. The Model menu switches To decide and Added cells while annotating, and Cells,
  Rejected by you and cell numbers while viewing. Test: `web-tests/test_microglia_truth_tasks_page.py`.
  </details>

- `req/microglia/truth/outline-tools` While tagging, the walk's cell's outline is corrected with two tools, Brush and Erase, each shown as its icon, a paintbrush and an eraser, both one fixed size.
  <details>

  Asked by the owner on 2026-12-12: simple tools for exact morphology (`docs/research/tagging.md` §4). Brush paints,
  Erase cuts and keeps the part joined to the nucleus; B and X pick a tool (E until 2026-12-30, when the shell
  took it for
  3D / 2D, `req/shell/image/keys`). Each change is one GT action, `outline`, undone as any other; a cell added
  by a click is outlined at once
  by the brightest paths from where it was clicked (`web/model/grow.js`). A third tool, Grow (a click on a process
  taking in what the soma's brightest path reaches there), was dropped by the owner on 2026-12-13 as not useful, and
  the two left became icons then, with one brush radius, 0.7 µm, and no slider or [ ] keys to change it; the history
  still names an old Grow action as such. While a tool is on with the walk's cell to work on, the pointer over the image is
  its icon, its tip where it paints, over the circle that shows the brush's reach (owner, 2026-12-18,
  `req/shell/image/cursor`). The tools' hover help approved by the owner on
  2026-12-12.
  Tests: `web-tests/test_outline_tools.mjs`, `web-tests/test_gt_actions.mjs`, `web-tests/test_microglia_truth_tasks_page.py`.
  </details>

- `req/microglia/truth/summary` The Summary box counts the cells inside the summary's mask, those rejected left out, and the share of the CD68 inside them; Download Summary adds CD68 inside against outside and the cells' morphology.
  <details>

  **Tentative**. Set by the owner on 2026-12-08: the count, nothing before the finder has run; the CD68 line
  under it added on 2026-12-12 (`req/microglia/algorithm/cd68`). Download Summary's rows: the cells, those approved
  and outlined, CD68 inside (by area, with the 1 µm band, by intensity), the inside / outside ratio, the densities
  and their ratio, and the medians of the finder's measures over the cells whose outline is as found
  (`req/shell/summary/mask`). The Save popup has no message while nothing is decided. Test:
  `web-tests/test_microglia_truth_tasks_page.py` (the count).
  </details>

- `req/microglia/truth/tasks` While annotating, the tasks are one walk, area by area, one cell at a time in the left bar, each area ending with its check for missed cells.
  <details>

  Asked by the owner on 2026-12-08: a walk of one item at a time, area by area, for a cell that is a point.
  **Tentative**. The image is cut into the shell's areas, 8 × 8 at first (`req/shell/ground-truth/areas`); in each,
  its cells to decide top to bottom, the cells added there, then its check. The open area's row alone is listed ("Area
  2"), its steps Cells 1/3 and Missed at its head, Back and Skip on its row; the cell shows under them as a crop of
  the image twice as wide as tall, its soma ringed, with A microglia and Not a microglia side by side under it. A
  verdict moves on to the walk's next step not done, and once none is left to Save. The walk's area is framed on the
  image and zoomed to as the walk enters it; a cell clicked on the image opens its step. Test:
  `web-tests/test_microglia_truth_tasks_page.py`.

  Set by the owner on 2026-12-21: the walk begins once an algorithm has run on the image, as NOR's does. Before that, on
  the empty model Start gives, no area is open, framed or on the minimap, and a cell is added anywhere on the image.
  </details>

- `req/microglia/truth/walk-pure` Where the walk stands next is computed from the model and the view state alone.
  <details>

  Set by the owner on 2026-12-11 (missingbulb/RaunTruth#1313). The walk's steps, its next step not done, a verdict
  moving it on, Skip, Back, an area opened and where it stands once its step is gone are each worked out from the
  model, the field its areas cut and the shell's view state (`req/shell/study/watched`), with no page: the tasks, the
  right-click menu and the image draw what they say. Test: `web-tests/test_microglia_gt_actions.py` (`test_walk.mjs`).
  </details>
