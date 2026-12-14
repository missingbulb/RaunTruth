# The BBB Leakage page's requirements

What a person using the BBB Leakage page sees and can do beyond the shell, which
[the shell's requirements](../../dev/requirements/requirements.md) state with the conventions this spec
follows too: tags, their order, **Tentative** and **Undecided**.

## `req/bbb` The BBB Leakage page: IgG inside and outside the vessels of CD31 + IgG + DAPI z-stacks, in 3D

Set by the owner on 2026-12-14 (`docs/BRIEF.md`): spinning-disk confocal z-stacks at 60× (ImageJ hyperstacks, ZCYX,
DAPI, CD31, IgG by place, 16-bit), the vascular compartment reconstructed in 3D from CD31 and IgG measured inside
it and outside it, the outside a surrogate of blood-brain barrier leakage. The vascular segmentation is inspected and
corrected by a person before IgG is quantified, since a missed capillary inflates extravascular IgG. The model
(`model.schema.json`) lists every fragment of the CD31 mask with a person's verdict, the vessels a person added, the
areas checked and the stack's numbers.

- `req/bbb/algorithm` Run algorithm reconstructs the stack's vascular compartment and measures IgG inside and outside it in the browser, with the default of the study's algorithms; their precision and recall are unknown until there is ground truth.
  <details>

  **Tentative**: a first version, not a tuned one. The study's Python (`algorithm/bbb.py`, numpy, scipy and
  scikit-image, tifffile reading the stack) returns a `bbb-model/1` answer: its fragments, its metrics and four
  [Y, X] maps counting the planes where each column is in E, in V, IgG-positive inside V and IgG-positive outside it,
  which travel to the page as bytes. `web/algorithms.json` lists `v1` (the default, 3D compartments), `v2` (the same
  with the IgG that bleeds into CD31 taken out first) and `mip` (the lab's Fiji protocol on the flattened stack, the 2D
  baseline); `web/algorithm_metrics.json` records each as unmeasured, precision and recall null. The z-step goes with
  the run where the study file sets one; while it is unknown the volumes are missing and flagged. Test:
  `algorithm-tests/test_bbb_finder.py`.
  </details>

- `req/bbb/algorithm/compartments` Each 3D version finds the CD31 wall as fragments, none removed and the small ones flagged unsure, fills the lumens into the vascular compartment, and measures IgG inside it and outside it, a missing value null beside a QC flag, never 0.
  <details>

  The brief's workflow, steps 1 to 4 (`docs/BRIEF.md`): no minimum object size, flag rather than delete; IgG measured
  on the raw signal. On a drawn stack: it says nothing of the algorithm's quality on the study's stacks. Test:
  `algorithm-tests/test_bbb_finder.py`.
  </details>

- `req/bbb/algorithm/scored-by-place` A model is scored against ground truth by pairing the vessels of each one-to-one, nearest first, within 2 µm across and 2 planes deep.
  <details>

  **Tentative**. `scorer.py` (`req/shell/study/scorer`): a vessel is a fragment a model says is one, or one a person
  added; a truth fragment unchecked is undecided and counts neither way; one the truth says is not a vessel paired
  with an answer's vessel is a false positive. Where the truth lists checked areas only centres inside them count;
  the damaged areas are left out. The pixel size is the model's `um`, else the study's 0.1746 µm. Test:
  `algorithm-tests/test_bbb_scorer.py`.
  </details>

- `req/bbb/files` The page opens the study's `.tif` z-stacks from Google Drive, CD31 and IgG shown, DAPI hidden.
  <details>

  Set by the owner on 2026-12-14. `files` in the study's `study.json`; the stack opens in the 2D viewer, each pixel
  the brightest of its planes, since the study's layers draw in 2D (`req/shell/study/viewer-choice`). Test:
  `web-tests/test_study_contract.py`.
  </details>

- `req/bbb/truth/actions` The tagger's work is GT actions on fragments named by id: a verdict, a vessel added, an area checked; the file holds every fragment, a verdict's checked, and the vessels added.
  <details>

  **Tentative**: built before the owner walked it. `web/model/gt_actions.js`: the fragments keep the algorithm's ids
  (f1, f2, …), a vessel the tagger adds is u1, u2, … and their no removes it; a no on a fragment stays in the file,
  checked and not a vessel, which the scorer counts. The model is final (`req/shell/ground-truth/final`) once every
  fragment has a verdict and every pixel of the plane is checked for missed vessels. Test:
  `web-tests/test_bbb_gt_actions.py`.
  </details>

- `req/bbb/truth/add` While annotating, a click on no fragment in the walk's area adds a vessel the algorithm missed there, a point on it; the right-click menu adds one anywhere.
  <details>

  **Tentative**. A click, not a drag, inside the framed area; Ctrl+Z takes it back. Right-clicking offers Add a vessel
  here, or Remove added vessel #n on one, the verdicts on a fragment, and No missed vessel here in an area not yet
  checked. Painting a missed capillary's pixels, as Microglia's brush paints an outline, is not built: an added
  vessel is a point with no plane. Test: `web-tests/test_bbb_truth_tasks_page.py` (the click; the menu is not tested).
  </details>

- `req/bbb/truth/keys` While tagging, F is a vessel, J is not, Space is the area's No missed vessel here, Backspace is Back and S is Skip.
  <details>

  The scheme every study shares (`req/nor/truth/keys`, `req/shell/image/keys`), declared in `study.json`'s `actions`.
  Test: `web-tests/test_bbb_truth_tasks_page.py`.
  </details>

- `req/bbb/truth/marks` While viewing, the run's maps lie over the image, the vascular compartment's edge white, IgG inside it blue and IgG outside it magenta, and each fragment is a thin ring, dashed where the algorithm is unsure; while annotating the maps go, a fragment waiting is a faint ring, a decided one's goes, an added vessel's is magenta, and the walk's item and area are ringed and framed in magenta.
  <details>

  Approved by the owner on 2026-12-14, with the Model menu's six hover texts, on a screenshot of the first stack. An
  IgG map counts planes, and its colour is as opaque as the square root of a column's share of the map's highest, so a
  projection does not sum sparse voxels into a carpet. A fragment's ring is at most three added-vessel reaches wide.
  Colours the image's own CD31 green and IgG red never carry: on the first stack's brightest 5% of
  pixels as shown (DAPI hidden), magenta's median cosine similarity in RGB is 0.09, blue's 0, white's 0.65, against
  0.70 for cyan and 0.79 for yellow (measured 2026-12-14 on `4.2.26.sld - CD312_488_IGG_555_197-5_2B.tif`). Magenta
  is also the ring of Edit History (`groundTruth.ring`). The Model menu switches Vessels, IgG inside, IgG outside and
  Fragments while viewing, Candidates and Added vessels while annotating. Tests: `web-tests/test_bbb_gt_actions.py`
  (the maps), `web-tests/test_bbb_truth_tasks_page.py`.
  </details>

- `req/bbb/truth/summary` The Summary box gives the four primary endpoints, IgG-positive volume fraction and mean IgG inside the vascular compartment and outside it, with their denominators, the secondary numbers and the QC flags; a missing value is a dash whose hover help is its flag, never 0.
  <details>

  Approved by the owner on 2026-12-14: the QC flags stay visible lines under the table. The brief's primary endpoints
  and denominators (`docs/BRIEF.md`, section 5), as the run measured
  them over the whole stack: the shell's summary mask does not apply. Download Summary saves the same rows. Test:
  `web-tests/test_bbb_truth_tasks_page.py`.
  </details>

- `req/bbb/truth/tasks` While annotating, the tasks are one walk, area by area, one fragment at a time in the left bar, the unsure ones first, each area ending with its check for missed vessels.
  <details>

  **Tentative**: the Microglia Finder's walk (`req/microglia/truth/tasks`) for a fragment. The image is cut into the
  shell's areas, 4 × 4 at first; in each, its unsure fragments, then the rest, each top to bottom, the vessels added
  there, then its check. The open area's row alone is listed, its steps Fragments 1/3 and Missed at its head, Back and
  Skip on its row; the fragment shows under them as a crop of the flattened image, ringed, with A vessel and Not a
  vessel side by side under it. A verdict moves on to the walk's next step not done, and once none is left to Save.
  The hover texts of the verdict buttons, the area row and Save's items were approved by the owner on 2026-12-14; the
  walk itself stays tentative. Test: `web-tests/test_bbb_truth_tasks_page.py`.
  </details>

- `req/bbb/truth/walk-pure` Where the walk stands next is computed from the model and the view state alone.
  <details>

  As `req/microglia/truth/walk-pure`: the walk's steps, its next step not done, a verdict moving it on, Skip, Back and
  where it stands once its step is gone, each worked out from the model, the field its areas cut and the shell's view
  state, with no page. Test: `web-tests/test_bbb_gt_actions.py` (`test_walk.mjs`).
  </details>
