# The Vascular Measurements page's requirements

What a person using the Vascular Measurements page sees and can do beyond the shell, which
[the shell's requirements](../../dev/requirements/requirements.md) state with the conventions this spec
follows too: tags, their order, **Tentative** and **Undecided**.

## `req/vascular` The Vascular Measurements page: cerebral vessels in CD31 z-stacks

Migrated from [missingbulb/vascularColoring](https://github.com/missingbulb/vascularColoring) on
2026-10-31, at rauntruth.com/vascular. Its research requirements, the
owner's decisions on the stacks and the vessel model, are
[`studies/vascular/docs/3D-STACKS.md`](docs/3D-STACKS.md) and
[`studies/vascular/docs/WORKING-GUIDE.md`](docs/WORKING-GUIDE.md).

- `req/vascular/drive-folder` Open Image lists the owner's stacks, as the study's index holds them.
  <details>

  The study's Drive root, in its `study.json`, under `req/shell/drive/dialog`'s rule: the stacks indexed from its
  listed folders, picked by their tags.
  </details>

- `req/vascular/metrics` The study counts branch segments, categorizes by caliber and measures total centerline length.
  <details>

  Set by the owner and locked since 2026-07-27. COUNT is branch segments, junction to junction or junction to a tip,
  not connected components, which are reported beside them. CATEGORIZE is caliber. MEASURE is total centerline length.

  Decided by the owner on 2026-11-23 (`req/setup/results`): the results measure it declares, branch segments, counts
  what each extraction's document holds and is not the study's final number.
  </details>

- `req/vascular/model/cards` Removed by the owner on 2026-11-29 with the shell's item view (`req/shell/views/second`): no card shows each junction and vessel of the model.
  <details>

  Removed by the owner on 2026-11-29: the item cards go with the Items mode. Looking at a junction from the side stays,
  from the Junctions task's cogwheel (`req/vascular/truth/tasks`), and the tasks' cards keep their pictures of a
  junction or a vessel. Changed by the owner on 2026-11-30: the cogwheel no longer offers it ("badly placed... drop
  that button, no replacement needed"); the right-click menu's look from the side stays. What follows is the cards as they were, kept for the record.

  A card for each junction (three or more live branches) and each vessel (junction or tip to the
  next): the stack around it flattened over the slices shown, the rest of the model thin in green
  and the item in white, with its numbers (a vessel's length along its curve, its width and depth
  span; a junction's depth, width and how many junctions lie within 20 µm). Filters show the ones
  worth a look and the declined vessels; sorting brings the shortest, widest, most branched or most
  crowded first. A card approves, declines or deletes a vessel, splits a junction, or shows its
  item in 3D. The item view only shows what was found (`data-viewing`, `req/shell/views/second`):
  while the study makes ground truth its tasks are in the left bar instead
  (`req/vascular/truth/tasks`). Test: `studies/vascular/web-tests/test_model_page.py`.
  </details>

- `req/vascular/model/correct` A stack's vessel model, to correct by hand over the stack or beside it.
  <details>

  Changed by the owner on 2026-12-19: the right-click menu lists only the options that fit what was clicked: a line's
  edits and its Approve and Decline on a line, a point's delete on a point, Remove this point on a point between two
  lines, the look from the side and Wrong junction on a junction. One that fits but does not apply now stays, greyed,
  saying why (Approve and Decline on a vessel decided already). In view mode no point is picked, so a right-click on
  the model opens nothing. Where what follows says one menu on every vessel, every option greyed and never hidden, or
  the look from the side in view mode, it no longer holds. Test: `studies/vascular/web-tests/test_vessel_menu.mjs`.

  Changed by the owner on 2026-11-29 (`req/shell/image/edits`): the model is corrected in edit mode alone. In view mode
  the right-click menu on a vessel or a point offers none of the edits below, only the look from the side at a
  junction; a click on a faded vessel opens nothing, its A and D approve and decline nothing, and a right-drag connects
  nothing. Test: `studies/vascular/web-tests/test_vessel_tagging_saga.py`. What follows holds in edit mode.

  Moved from the 3D MicroViewer (`studies/vascular/docs/3D-STACKS.md`, the owner's decisions of
  2026-10-03 to 10-29). The model Execute draws (`req/vascular/model/run`), or any `vessel-model/2`
  file loaded, shows as the toolbar says (`req/vascular/model/view`): white tubes in a view of its
  own that turns with the stack's, or over the stack green, or the depth palette's own colour while the stack is
  coloured by depth (`req/vascular/model/view`; owner, 2026-11-28 and 11-29). On the model: drag a point to move it, its handle shown
  only while ground truth is tagged, never on the main view out of tagging (owner, 2026-11-08),
  right-click a segment or a point to delete it (one menu on every vessel, the same options in one order, what does not
  apply to what was clicked greyed with why, never hidden; owner, 2026-11-15), add or remove a bend (a point on any vessel, low-confidence ones
  too: its two lines become one), split a segment where it was clicked into two tips set a little apart (owner,
  2026-11-08) or split a junction into vessels that cross, right-drag from one piece to another to connect them, drag a vessel's tip onto another
  vessel or point to attach it there, for a connection the algorithm missed (owner, 2026-11-07), and click a faded
  low-confidence vessel to approve or decline it. The toolbar's Everything, Detected and Missed keep the
  whole stack, only the signal within reach of the model's vessels, or only what lies away from them, within a
  reach that is a share of each vessel's own width (`req/vascular/model/view`). Damaged sample is marked in Data
  Management, as a damaged area of the stack (`req/shell/data/damaged`), never in the model (owner, 2026-11-07); a model
  file whose `excluded_regions` mark damage still shows it hatched and leaves it out of the counts. Every edit is one GT
  action in the shell's log (`req/shell/ground-truth/history`): a point dragged is one action at its drop, and Escape leaves
  the model as it was; a tagger undoes, redoes and saves them with the shell's Undo, Redo and Save Draft, and Clear all
  history goes back to the algorithm's model. Edits made earlier in this browser under the study's own key (`mv-model:`) are
  deleted, by the shell (`req/shell/ground-truth/old-stores`; `studies/vascular/web-tests/test_vessel_tagging_saga.py`).
  A tip dropped where
  it cannot attach, on its own vessel's next point, has only moved, and its action says so. The ring Edit History draws
  round an action's item is green (`groundTruth.ring`), not the shell's yellow: the depth palettes pass through yellow
  and the model's knots and set widths are amber, and green is the colour furthest from every palette and every mark
  the model draws. Its lines are green too since 2026-11-28, the one hue the palettes leave free; the ring, a circle
  shown while an action is pointed at, is told from them by its shape. A file keeps its point and
  segment ids, so a model read again counts on from its largest.
  Test: `studies/vascular/web-tests/test_gt_actions.mjs`, `studies/vascular/web-tests/test_model_page.py`,
  `studies/vascular/web-tests/test_vessel_tagging_saga.py`, `studies/vascular/web-tests/test_model_js.py`.
  </details>

- `req/vascular/model/damaged` The model leaves the damaged areas out of its measurements, and the scorer out of the score.
  <details>

  Set by the owner on 2026-11-19. Each version extracts on the whole stack; the study owner's damaged areas
  (`req/shell/data/damaged`) then join the model's `excluded_regions`, in µm, through every slice, so whatever lies in
  one is left out of the analysis as damaged sample is: the summary's lengths, counts and tissue volume, and the
  model's segment count. The summary also leaves out the damaged areas of the image open, whatever model is shown.
  The scorer leaves the steps of both models that lie in a damaged area out of the score, as it leaves the ground
  truth's excluded areas out. Test: `studies/vascular/algorithm-tests/test_vascular_damaged.py`, `studies/vascular/web-tests/test_vessel_summary.mjs`.
  </details>

- `req/vascular/model/edits-share` An edit returns a new model that shares every point and segment it did not change, and never writes the model it was given; a segment is replaced whenever a point at its end moves or changes width.
  <details>

  Set by the owner on 2026-12-11 (missingbulb/RaunTruth#1313): a trivial cost per edit, and layers easily reasoned
  about. An edit copies the lists that hold the points and the segments and the items it changes, so it costs what the
  edit touches rather than the size of the model, and the model given stays as it was, for the action log to keep. A
  segment is also replaced when a point its curve bends towards moves (one past a point inside its edge), so a drawing
  kept per segment is drawn again exactly when it changes. Every edit gave what it gave before it shared, the same
  model written out to the same bytes, proven once over 2000 seeded runs against the edits as they were (#1433); the
  proof was retired by the owner on 2026-12-16, once it held only that past behaviour still. A file whose point ids are
  not whole numbers is read and edited as before (owner, 2026-12-11). Test: `studies/vascular/web-tests/test_model_shares.mjs`,
  `studies/vascular/web-tests/test_vessel_model_edits.mjs`, `studies/vascular/web-tests/test_gt_actions.mjs`.
  </details>

- `req/vascular/model/every-width` Every vessel of the model has a width from the moment it exists, a drawn one too.
  <details>

  Changed by the owner on 2026-11-30, widths are on points (`req/vascular/model/point-widths`): a point a person
  adds takes the width the vessel has where it lands; a point drawn on the model, the radius of the vessel there; in the
  open, the other end's; with both ends in the open, the model's mean. Where what follows speaks of an edge's `r_a` and
  `r_b`, the points' `r` holds it.

  Set by the owner on 2026-11-18: "We don't 'give it width at submit' - the width exists from the first second the
  model exists. There's no vessel without width. If you're asking what the default is - we can talk about that (I
  assume that if the user adds a vessel by connecting to another one - you can take that width. Otherwise take the
  image average, or something like that)." A vessel a person draws (`req/vascular/model/correct`) takes its width as
  each segment is drawn: at an end on the model, the radius of the vessel there (a point's vessels averaged); at an
  end in the open, the other end's, so a vessel drawn on from one already drawn keeps its width; with both ends in the
  open, the mean radius of the model's vessels, each by its length. The width is in the file as any vessel's is (the
  edge's `r_a` and `r_b`, its points' `r`), beside `drawn`; a person's own word on it still goes in `width`
  (`req/vascular/truth/widths`), whose step shows a drawn vessel's "?" until they give it. Only a model with no width
  anywhere has none to give. The scorer reads a ground-truth vessel that carries no width by the same rule
  (`algorithm/vascular.py`, `docs/scoring.md`), so the files submitted before are scored as these are. **Tentative**:
  the default itself ("we can talk about that"). Test: `studies/vascular/web-tests/test_vessel_model_edits.mjs`,
  `studies/vascular/algorithm-tests/test_scoring.py`.
  </details>

- `req/vascular/model/graph` The model is a graph of points and links in the stack's pixels; what a person did on it is its history.
  <details>

  Changed by the owner on 2026-12-15 ([the model-hints design](https://github.com/missingbulb/RaunTruth/tree/7ee04c078097932eb1b322531ac97a73453022e1/docs/future-directions/model-hints)): a link is `[a, b]`, with no
  confidence: a third value, written before, is read as nothing, and the file keeps `vascular/4`. The algorithm's run
  is `{model, hints}`: every link it drew is in the model, and beside it, by the link's `a-b`, its `probability`, the
  share of its centerline inside the confident mask (`vessel_model.as_model`); a run also carries the stack's name and
  the dense areas the page marks. A run snapshot written before, the extractor's edges with a `state`, is read with
  the meaning it was written with: an edge not traced with confidence is in the model only where that history approves
  it. Test: `studies/vascular/algorithm-tests/test_hints_subset.py`, `studies/vascular/web-tests/test_gt_actions.mjs`.

  Set by the owner on 2026-12-08 ([the model-format design](https://github.com/missingbulb/RaunTruth/tree/7ee04c078097932eb1b322531ac97a73453022e1/docs/future-directions/model-format)). A model's file, `vascular/4`
  (`model.schema.json`), holds `nodes`, each `[id, x, y, z, width]`, and `links`, each `[a, b]` with the algorithm's
  confidence third where it is below 1; `excluded`, the damaged areas' outlines, where there are any; and in the file's
  `image` the stack's `size` (`[width, height, slices]`), `um_per_px` and `z_step_um`, the image's own numbers, kept as the
  image gave them (the owner, 2026-12-08: only the model's numbers are rounded). x, y and the width (a diameter: a person's where they gave one, else the algorithm's) are in
  pixels and z in slices, each rounded to the nearest thousandth where it is made. A point is on the list for every
  point a vessel passes, a curve point as a junction or a tip; junctions, tips, branch segments, caliber and length are
  computed from the graph and the calibration, so the Summary's counts are those of before and its other numbers within a ten-thousandth of them.
  `vessel`, `flow`, an edge's `state` and `proposed`, the width's `how` and day, `r` beside a width and every count or
  clock go. An id is a whole number, the point's or the segment's for good: one more than the largest its model has
  had, never given twice and never renumbered; a list keeps its order, a new item at its end. The algorithm runs only
  on a model with nothing on it yet, so its points are 1, 2, … and a person's follow; what a person drew while a run was
  under way keeps its ids and the run's come after them.

  Ground-truth work is the history's (`req/shell/ground-truth/history-file`), never the model's: a junction found right
  and vessels accepted are the shell's `approve`, of the junction's id or of the list of the vessels' segments; an area
  done or looked over for missed vessels its `checked`, of the box `[x0, y0, z0, x1, y1, z1]`; a vessel declined, a
  verdict taken back, a junction or a width nobody could tell, and whose a width is, each its own action. An action is
  recorded in the file's units, pixels and slices to the thousandth and a share of a segment's length to the millionth,
  one line of values; no action is folded into another. A file read back with a history that replays to it is the
  model its history made, with the work its history says; one read alone has every link a vessel nobody has judged.

  The page's controls are as before, but one: a width can no longer be put back to the algorithm's estimate, an action
  no key or button made any more; a history that holds one still replays. The stored files were migrated once, on
  2026-12-08: a file with a history kept it, each action said as now with the ids of now; a file with none got one
  session holding its model and the work done on it. Changed by the owner on 2026-12-13, every stored file being the
  graph: a file of before (`vessel-model/1`, `vessel-model/3`) is refused, and a segment named as before the numbers
  (`s1`) names none. The algorithm's own output and the scorer read the same form (`vessel_model.as_model`, `scorer.py`): the scorer
  matches a model to a model, a vessel running from a tip or a junction to the next through its points. Test:
  `studies/vascular/web-tests/test_model_file.py`, `studies/vascular/web-tests/test_gt_actions.mjs`,
  `web-tests/test_every_study_actions.py`,
  `studies/vascular/algorithm-tests/test_scoring.py`.
  </details>

- `req/vascular/model/ground-truth` The corrected model is the study's ground truth.
  <details>

  Changed by the owner on 2026-12-15 ([the model-hints design](https://github.com/missingbulb/RaunTruth/tree/7ee04c078097932eb1b322531ac97a73453022e1/docs/future-directions/model-hints)): a faint vessel is in the model
  like any other; one nobody kept is in the file unless a person rejected it, and its probability is the run's hint,
  never in the file. Where what follows says a faint vessel nobody kept is only a hint, this holds.

  Changed by the owner on 2026-12-08 (`req/vascular/model/graph`): the file is the graph of the vessels there, and
  `checked`, `checked_junctions`, `reviewed_regions` and a width's `{um, how}` are its history's; ids are plain numbers,
  none from 1,000,000 or `u1`. Where what follows says otherwise, this holds.

  Changed by the owner on 2026-11-30 (`req/vascular/model/point-widths`): a person's width is on each point it was set
  on, the point's `width`, and `unchecked` names the algorithm's `r` alone. Where what follows says a vessel's width or
  `r_a`, `r_b`, `taper_known`, this holds.

  Changed by the owner on 2026-12-07 (`req/shell/study/model-schema`): the file is a model of the study's
  `model.schema.json`, `vessel-model/3`, and holds what is there and nothing else.

  Save (`req/shell/extractions/save`), the last of the Analysis Tasks (`req/vascular/truth/tasks`), writes the model;
  it is off until the model carries a correction, and its checklist says what of each task is still open. The file
  holds the vessels there, each `checked` where a person accepted or drew it; the junctions found right in
  `checked_junctions`; each area done as a box in `reviewed_regions` (an area of the earlier three steps where its
  `lines`, `missed` and `junctions` boxes all cover it; a Missed step alone is no area done); a width a person gave as a
  point's `width`, `{um, how}`, beside the algorithm's `r`. A vessel declined, a junction or a width nobody could tell,
  the Missed step of an area not yet done and the day each was said are in the history alone; a faint vessel nobody kept
  is the review's hint, never in the file. The file keeps the ids of its junctions and tips; a curve point and a segment
  read back take ids of the page's own, so an action after a model read from its file names the ids the reading gave,
  a point a person adds from 1,000,000 up and a segment from `u1`, apart from the algorithm's. Each edge of the file
  reads back as one: two that meet at a point stay two. The file has no clock and no count of corrections. A file of a
  format before was read, and written as the model the next time it was saved, until 2026-12-13 (`req/vascular/model/graph`). Test:
  `studies/vascular/web-tests/test_model_file.py`, `studies/vascular/web-tests/test_gt_actions.mjs`,
  `studies/vascular/web-tests/test_vessel_tagging_saga.py`, `web-tests/test_every_study_actions.py`.

  Its GT actions say `MODEL_ONLY_VIEW` (`req/shell/study/model-schema`, owner, 2026-12-08): a model shown read-only is
  handed no work. Test: `studies/vascular/web-tests/test_vessel_tagging_saga.py`,
  `studies/vascular/web-tests/test_vessel_hints_page.py`.
  </details>

- `req/vascular/model/no-undecided` The ground-truth file leaves no vessel undecided.
  <details>

  Changed by the owner on 2026-12-15 ([the model-hints design](https://github.com/missingbulb/RaunTruth/tree/7ee04c078097932eb1b322531ac97a73453022e1/docs/future-directions/model-hints)), resolving the **Tentative**
  below: a vessel left alone is in the model, a doubtful one too; only one a person rejected is not. The model holds
  no state of a vessel: whether a person approved one is its history's, and in edit mode a vessel not yet approved is
  drawn as such (`req/vascular/model/view`). A history written before keeps its meaning: an edge its run held back is
  in only where that history approved it.

  Changed by the owner on 2026-12-08 (`req/vascular/model/graph`): a vessel in the file is a link, and whether a
  person accepted it is the history's `approve`, no `checked` of the file.

  Set by the owner on 2026-11-18: "GT UI should decide if it adds the vessel to the model or not. The GT cannot have
  'maybe approved' notion. Let's approve them in the UI." In the file the page writes (`req/vascular/model/ground-truth`)
  every vessel is in the model or not: one left as the algorithm drew it is there, `checked` false until a person
  accepts it (owner, 2026-12-07); a low-confidence one the tagger never took in is not, as an area found right already
  says of its own (`req/vascular/truth/tasks`); one declined is not; a vessel the tagger drew is there, `checked`. The
  model being tagged keeps its open vessels open, so the tasks still ask about them; a model read back from a file has
  its unchecked vessels open to a verdict, and a run after it carries every one of those verdicts
  (`req/vascular/model/correct`). The scorer reads a file of a format before the same way
  (`vessel_model.as_model`): `accepted` and `vessel` are vessels, `rejected` and an old run's held-back state are not, anywhere in the
  stack. **Tentative**: that a low-confidence vessel left alone is left out rather than kept. Test:
  `studies/vascular/web-tests/test_gt_actions.mjs`, `studies/vascular/web-tests/test_model_file.py`.
  </details>

- `req/vascular/model/point-widths` A vessel's width is set on its points and runs straight from one point to the next; from a vessel's last point to a junction it is that point's.
  <details>

  Set by the owner on 2026-11-30: "The width for the vascular studies should be defined on the points on the middle of
  the vessels. [...] there's a linear change in width between the points. [...] we'll consider the widths of a vessel
  between point A and junction B to have the width of point A." A width point is a curve point (an edge's `via`), a tip,
  or a point where only two vessels meet; a junction, where three or more meet, carries no vessel's width, so the
  stretch of a vessel from a junction to its nearest width point has that point's width throughout, and a vessel from
  one tip to another runs straight from one tip's width to the other's. Every vessel from a junction to a junction has a
  curve point of its own: the extraction gives each one, and the page adds one at its middle when a person draws one or
  sets its width. The algorithm's width at a point is its `r`, a radius in µm; a person's is the point's `width`
  (`req/vascular/truth/widths`), which counts over `r` where it says a width. An edge carries no `r_a`, `r_b` or
  `taper_known`. A junction's own `r` stays as the size it is drawn at, no vessel's width.

  Files from before are not read for widths (owner, 2026-11-30: "No need to support 'old files'"): the ground-truth
  files made so far hold only the widths the algorithm drew, which nobody approved, and they go. What they recorded of
  the algorithms is marked down instead: the precision measured against them (`docs/scoring.md`, v5 P .831) was
  scored on the algorithm's own widths, so it is too comfortable to be a bar a new version must pass.

  The points are where the vessel needs them (owner, 2026-11-30: "If you need to make a change in width gradient rate -
  add a point. The points are just a way to structure the widths detection"): the extraction measures the width across
  the vessel all along it, at half height, and keeps a point where the curve bends or where the width changes its rate,
  so that the width running straight between the points stays within a share of the width it measured; each point's
  `r` is the width that fits the measured one best. The scorer's tubes (`algorithm/vascular.py`) and every width the page
  draws or sums read a vessel's width by this rule. Test: `studies/vascular/algorithm-tests/test_scoring.py`,
  `studies/vascular/algorithm-tests/test_extraction_score.py`, `studies/vascular/web-tests/test_vessel_model_edits.mjs`.
  </details>

- `req/vascular/model/run` Processing says how the default extraction algorithm works and how well, and the shell's Run algorithm draws the vessel model in the browser.
  <details>

  Changed by the owner on 2026-11-29 (`req/shell/processing/runner`): Execute and the model's message line under it are
  gone; the shell's one Run algorithm button runs the algorithm with the stack's file and its spacing, and what the
  model view has to say is on the status line. Where Execute is named below, Run algorithm stands in its place.

  Set by the owner on 2026-11-04, the shell's Processing box (`req/shell/processing/algorithms`). The box lists the extraction lab's
  versions (`studies/vascular/algorithm/`, its `VERSIONS`), the default first; How the algorithm
  works shows the chosen version's own description; Execute, at the box's end, runs it in the
  page's Python on the stack open, as the lab runs it (scored, with the spacing between slices the
  page shows), and the model it draws opens over the stack. The study ships no drawn models: a
  stack opens with none until Execute, and no model file is loaded in its place: an image, then the
  algorithm (owner, 2026-11-07). What the model holds is in Summary (owner, 2026-11-07: the left bar
  is the shell's, `req/shell/left-bar/shells`); its edits are undone and redone in the Analysis Tasks box
  (`req/vascular/model/correct`). Draw a missed vessel is a ground-truth action, offered only by a
  right-click on the image in an area of the tasks (`req/vascular/truth/tasks`; owner, 2026-11-07). Changed by the owner on 2026-11-04: the box behaves as the shell's
  (`req/shell/processing/algorithms`). Each algorithm in the list carries its own icon and its name, and its
  precision and recall against the provisional labels (`lab/truth/`, a model's
  verdicts, not the owner's); How the <name> algorithm works gives its steps as a nested list
  (written as a Markdown outline), then "<Name> algorithm shows precision of X and recall of Y on
  N curves a model judged", in bold, the numbers the list shows, and that the judge is not the
  owner. The list and the note are the shell's (`req/shell/processing/algorithms`, owner, 2026-11-13), drawn from
  the study's data: `web/algorithms.json`, each version's name, icon and steps as its module states them, and
  `web/algorithm_metrics.json`, its numbers, made by `lab.py grade --json`. The list leaves out a version another one
  beats beyond noise on those labels (`lab.RETIRED`, each with its reason); the lab still runs it. Both ship with the
  page code, so the study's Python is ready, and a stack opens, without loading the versions or scipy; they load at
  the first Execute (owner, 2026-11-07). Test:
  `studies/vascular/web-tests/test_vascular_processing_box.py`, `web-tests/test_study_imports.py` (the real Python
  importing in Pyodide) and
  `web-tests/test_algorithm_choice_page.py`, `studies/vascular/web-tests/test_vessel_tagging_saga.py` (the page).

  Changed by the owner on 2026-11-30 (`req/shell/analysis/start`): Start makes the study's empty model, the stack with
  no vessel, and none where the stack records no µm per pixel, which only a run can give it.
  </details>

- `req/vascular/model/small-gaps` The default extraction joins an open end to whatever lies a small gap ahead of it: another vessel's side, an open end or a junction.
  <details>

  Set by the owner on 2026-12-08: "Small gaps between vessels should be considered to be connected. Also between
  junctions and unconnected vessel tips. [...] certainly if the connection is just a same-angle continuation of one of
  the sides that almost match." An open end away from the frame is joined, whatever signal the gap carries, to the
  nearest piece of another vessel within 1.5 of its own vessel's widths ahead and 60° of the way it ran; nearer and
  straighter targets first, a target's cost growing by its distance for every 30° off straight, so a same-angle
  continuation wins over a turn. A join that would close a short loop is not made: there the end runs beside its own
  network (one vessel traced twice, or a spur past its own junction), not across a gap. Longer gaps stay with the
  earlier versions' bridges, which ask the gap to carry signal. **Tentative**: 1.5 widths, measured on one stack
  (`lab/LEDGER.md`, L28): within it every join the truth checks is right, and at 2 to 3 widths joins appear where
  the truth ends. Test: `studies/vascular/algorithm-tests/test_small_gaps.py`.
  </details>

- `req/vascular/model/vessel-slab` The default extraction draws nothing from the depths beyond the slices that carry the vessels, unless a vessel lies very close to them.
  <details>

  Set by the owner on 2026-12-15, going back from the CD31 crops to the uncropped originals: "the area that was
  cropped out should not create any model elements (unless something very close to the cut is detected)". The
  slices that carry the vessels are measured on each stack: each slice's share of pixels as bright as a confident
  vessel, and the run of slices around the richest that keep at least half its share. On the four originals it gives
  the slices the owner kept by eye, or one to three more beyond the cut; the model's depths stay those of the whole
  stack. **Tentative**: half the peak share, measured on four stacks (`lab/LEDGER.md`, L33). Test:
  `studies/vascular/algorithm-tests/test_vessel_slab.py`.
  </details>

- `req/vascular/model/view` The toolbar's left shows the image, the model, or the model over the image, and how the model is drawn.
  <details>

  Since the study runs in the sandbox (`req/shell/study/sandbox/drawings/gltf`; missingbulb/RaunTruth#1879), the page draws the
  model in 3D from a glTF of the study's, lines, tubes and points in the stack's own space, and it looks as told below.
  **Tentative**, until the owner has seen it: what is under the pointer is ringed by the shell, thinly, in its ring colour
  (`req/shell/study/sandbox/picking`), and dashes lie along the vessel in the stack, so they turn with it and shorten as
  it turns away. Test: `studies/vascular/web-tests/test_vessel_gltf.mjs`, `studies/vascular/web-tests/test_vessel_drags.mjs`.

  Changed by the owner on 2026-12-15 ([the model-hints design](https://github.com/missingbulb/RaunTruth/tree/7ee04c078097932eb1b322531ac97a73453022e1/docs/future-directions/model-hints)): every vessel the algorithm drew
  is a vessel of the model, and every one is drawn alike, one colour at one strength: the model alone white at .8,
  over the stack the overlay's colour at .7; none is drawn fainter for being doubtful, and the model alone has one
  layer. In edit mode a vessel nobody has approved is drawn in orange, one stroke like any vessel (the owner's call:
  green reads as done): of the oranges, the one furthest from the channels alone and together, the overlay's colour
  over any palette, and the dense areas' amber, and no nearer a depth palette than to those but turbo, which runs
  through every orange; an approved one as the viewer draws it. How a vessel is drawn costs the same whatever its
  verdict or probability: the open vessel's dashes come with the frame its mark already asks for.
  On the vessels not yet approved of the open task, its vessel, else its area, the algorithm's probability shows as
  the line's dash: under a third dotted, from a third to two thirds short dashes,
  over two thirds long dashes, solid where it gave none. It changes nothing outside the open task, and a verdict ends
  it; the viewer never shows it. Where what follows says the low-confidence vessels show
  faded, this holds. Test: `studies/vascular/web-tests/test_vessel_gltf.mjs`,
  `studies/vascular/web-tests/test_vessel_hints_page.py`, `studies/vascular/web-tests/test_vessel_tagging_saga.py`.

  Changed by the owner on 2026-12-08: side by side is gone (`req/shell/image/views-2d`), and the model alone, coloured
  by depth, is coloured along each vessel by its depth there, in the colours the stack's own signal takes at that depth,
  across the slices shown; before, each vessel took one colour, of its mean depth. Test:
  `studies/vascular/web-tests/test_model_page.py`.

  Changed by the owner on 2026-12-08: over the image, a junction of vessels each drawn as a centerline and two rims
  read as a confusing knot of lines. Each vessel is now drawn by its width on screen: under 2 px of radius its
  centerline alone; from 2 px the outline of all the vessels together, which merges at a junction and never runs
  inside another vessel, with a faint centerline; from 6 px also a circle at its steps, as wide as the vessel is there
  (the owner chose this of four mock-ups). The model alone and side by side keep their filled tubes. Test:
  `studies/vascular/web-tests/test_vessel_gltf.mjs`.

  Changed by the owner on 2026-12-07 (`req/shell/image/views-2d`, `req/shell/study/viewer-choice`): 2D is the shell's 2D
  viewer, the stack's flattened planes in their channels' colours, in the place of the grey picture from straight above;
  the widths are the model view layer's layer of the 2D viewer, of the whole stack or of the area open, which the 2D
  viewer frames as it comes to show, and No markings hides them. Side by side in 2D is the 2D viewer's, and a drag pans
  it as it pans any image. A flat image opens in the 2D viewer with the widths over it, and has no key E. Where what
  follows says the grey picture, it reads so. **Tentative**: Model (1) in 2D shows the widths alone over black. Test:
  `studies/vascular/web-tests/test_vessel_tagging_saga.py`.

  Changed by the owner on 2026-11-30 (`req/shell/image/views-2d`): the view toggles on 1, 3 and 5, their legend rows and
  the Show menu's views are the shell's; the study tells the shell what each step opens with and draws the view on show.
  The grey picture from straight above is the shell's flat view; the study draws the widths over it.

  Set by the owner on 2026-11-04. The toolbar chooses what the main view shows: Image (the stack
  alone), Model (the model alone), Overlay (the model over the stack, in green) and Side by side
  (the stack and the model each in a half, turning together). While CD31 is coloured by depth
  (`req/shell/viewer-3d`) the model is painted by depth in CD31's palette, as the stack is; over the stack the model is drawn
  in that palette's own colour, the hue furthest from it and apart from the marks drawn with the lines: magenta over
  Turbo, red over Viridis, teal over Plasma, lime over Cool (owner, 2026-11-29); over a channel in its own colour it
  stays green, so it never vanishes into the signal it marks. Vessel widths draws each
  vessel as wide as the model says. Changed by the owner on 2026-11-07, everything that sets how the model shows
  is at the toolbar's left (`req/shell/image/toolbar`): Vessel widths and Everything, Detected and Missed, with the reach
  beyond the vessel wall while Detected or Missed is on (`req/vascular/model/correct`). Changed by the owner on 2026-11-07:
  all of them, the four views included, are in one Show menu at the toolbar's left. Changed by
  the owner on 2026-11-16, the views are on the number keys too, each listed in the image's keys legend
  (`req/shell/image/keys`) while a model shows, its row filled blue while its view is the one shown. Changed by the
  owner on 2026-11-16, every view is a number, held at any time a model shows, and each number means one thing
  wherever it is pressed: 1 the model alone; 2 no markings, the picture without the lines or widths drawn over it; 3
  side by side, the picture and the model each in a half; 4 the other of the two pictures, the stack in colour in 3D or
  grey from straight above in its own pixels, every slice flattened, with each vessel's width
  (`req/vascular/truth/widths`). A held number shows its view, the view as it was back on release, and clicking its
  label keeps it on or off; the last one switched on shows. With none held the step's own view shows, which no number
  names: on the whole stack the one the Show menu chose, in an area the model's lines over the stack in colour in 3D,
  in an area's widths step the grey picture with the widths. So 2 there is the grey picture alone, 3 the grey picture
  with the widths beside the model, and 4 the area in colour in 3D; on the whole stack or in an area 2 is the stack
  without the lines, 3 the stack beside the model, and 4 the grey picture with the widths. Changed by the owner on 2026-11-30, No
  markings has no effect on Side by side, held over it or kept with it: the view stays side by side. Changed by the owner
  on 2026-11-30, numbers held together show the same view whichever went down first: 4 and 5 held in an area show the
  whole stack in 2D in either order, a number held across the area's change still applying. The grey picture never turns,
  and letting go turns the view back as it was. Changed by the owner on 2026-11-18, each number is a shortcut for
  "behave, while held, as if its button were toggled", whatever the view: the views are four toggles, Model, No
  markings and Side by side (at most one of the three on; none on is the model over the picture) and 3D | 2D, the same
  four in the Show menu and in the keys legend, in that order, a click on either keeping one on or off for both. A held
  number flips its toggle over what is kept, so holding the number of a view already on turns it off until let go;
  numbers held together apply in the order pressed. Each toggle is filled blue while its view is the one on screen,
  3D | 2D as two halves with the one shown filled, and a toggle whose number is held carries a dashed ring, unfilled
  with a blue border when holding it turns its view off. In 2D, Model is the model alone from straight above, and a
  plain drag pans it, Panning shown on without being pressed (owner, 2026-11-29). With
  nothing toggled the step's own view shows: 3D on the whole stack and in an area, 2D in an area's widths step;
  each opens with nothing toggled, and the whole stack's toggles are back once an area is left. A digit is read by its place, on the number row or the number pad, never while typing in a field or with a menu or dialog open,
  never with Ctrl, Alt or ⌘. Vessel widths, Detected and Missed have no key. While an area of the
  Analysis Tasks is open, the shell's key T shows the whole stack while held, and its row clicked keeps it
  (`req/shell/analysis/area-key`), the Show menu kept. Changed by the owner on 2026-11-07, the low-confidence
  vessels always show, faded, with no option to hide them; hiding vessels to help ground truth belongs in the Analysis Tasks.
  Changed by the owner on 2026-11-29: 1 was the shell's Model, which hid the model and its glyphs to show the stack
  alone, and the model alone was the Show menu's Model alone, with no key. Changed by the owner the same day, correcting
  that: 1 is the model alone again, Model in the Show menu and the keys legend, as above; 2 is the shell's No markings
  (`req/shell/image/markings-key`), which hides the lines and the widths whichever view is on, the Show menu's Markings
  unticked, so No markings is no longer one of the study's own views; 3 and 4 stay as above.
  **Tentative**: with No markings on, Model and Side by side stay kept but the stack shows alone, as 2 held over 1 or 3
  showed it before. Changed by the owner on 2026-11-29, one numbering for the view keys in every study
  (`req/shell/image/keys`): 3D / 2D is on **5**, last, and the shell's Area on 4 (`req/shell/analysis/area-key`); where
  what is above says 4 for the other picture, it is now 5. Test: `studies/vascular/web-tests/test_model_page.py`,
  `studies/vascular/web-tests/test_vessel_tagging_saga.py`, `web-tests/test_image_layers_page.py`.
  </details>

- `req/vascular/model/width-growth` A vessel's width grows along it no faster than half a µm of radius per µm, a tip's too.
  <details>

  Set by the owner on 2026-12-08: "vessel widths should not expand dramatically. [...] a much looser expansion limit
  should help (either based on max growth per micrometer of distance, or a ratio of change between points, etc.)
  Specifically vessel tips that grow (end in a funnel shape) should be limited." Every version's widths
  (`req/vascular/model/point-widths`): going along a vessel, from either end, a width point's radius exceeds the one
  before it by at most 0.5 µm per µm between them (walls opening at about 27° each); a radius over that is cut down
  to it, and a narrower one is left as measured. A tip is a width point like any other, so a funnel at a vessel's end
  is cut the same way. A growth limit per µm, not a ratio: a ratio per width compounds over a long stretch and lets
  a funnel through. **Tentative**: 0.5, measured on one stack (`lab/LEDGER.md`, L29): the widths a person set break
  it between under 1% of neighbouring points, and the tips a person set are wider than the point before them often
  enough (12% by over 1.5×) that a tip gets no stricter rule than the vessel's. A person's own width
  (`req/vascular/truth/widths`) is never cut. Test: `studies/vascular/algorithm-tests/test_extraction_score.py`.
  </details>

- `req/vascular/stack-view` A z-stack opens in 3D in the owner's approved view; 2D shows it flattened.
  <details>

  Any multi-page TIFF (an ImageJ hyperstack or plain pages in depth) opens in the 3D viewer
  (`req/shell/viewer-3d`), every channel scaled by one window over the whole stack, so signal that fades with depth
  still looks faded; 2D shows its brightest-over-depth picture. The channels are in the file's order
  (`req/shell/image/open`; owner, 2026-12-30), so the owner's originals, DAPI then CD31, open DAPI first; which channel
  is shown and named CD31 is what the study file says of each place in the file. It opens in the view the owner approved
  on 2026-09-29: CD31 alone, coloured by
  depth, black point 0.63 of the window (161), slices 1 µm apart as the owner stated on 2026-10-29 (in `study.json` until
  2026-12-07, since then the study file's z-step, `req/setup/z-step`).
  Test: `studies/vascular/web-tests/test_stack_page.py`.

  Set by the owner on 2026-11-08 (`req/shell/image/open`): the `flattened` black-point method's window was set by eye
  on one of its stacks, `cd31_frontal_x20_r_1_slices1-12`: black 67, white 213.
  </details>

- `req/vascular/summary/levels` Summary shows the model at three levels, as pictures: the whole image, each sub-network and each branch.
  <details>

  Changed by the owner on 2026-12-11: sub-networks carry no number on the page, in the table, the map's tooltips or the
  share bar; the table opens longest first and each row's colour is beside its length. The CSVs name a sub-network by
  the smallest id of the model's points in it, which stays as long as that point stays in it, whatever other
  sub-networks become, and joins a branch's row to its sub-network's. Test:
  `studies/vascular/web-tests/test_vessel_networks.mjs`, `studies/vascular/web-tests/test_model_page.py`.

  Changed by the owner on 2026-12-08: nothing under the sub-networks' map changes as the pointer moves. A sub-network's
  figures are its tooltip on the map, and the line under the map is gone. Test:
  `studies/vascular/web-tests/test_model_page.py`.

  Changed by the owner on 2026-11-30: Summary shows the model on the image in edit mode as in view mode; it no longer
  empties while the owner tags. Test: `web-tests/test_every_study_page.py`.

  Asked by the study's researcher on 2026-11-27, as an initial direction only: **Tentative**, every definition below
  open to change, and none of it a choice about the analysis stage. A sub-network is a connected component of the
  confirmed branches counted (`req/vascular/summary/metrics`): branches joined where they share an end point, inside
  the imaged volume, so two that join outside it count apart. Below the whole image's numbers, as tiles:
  - a map of the counted network from straight above, each sub-network in its colour (the three longest their own,
    the rest grey), and the share of the vessel length each holds as one bar; pointing at one, on the map, the bar or
    the table, brings it forward with its longest shortest path dashed over it, and a click keeps it;
  - a table of the sub-networks, sorted by any column: length and share of all the length, junctions, tips and how
    many lie on the volume's border, branches, longest shortest path, median branch length, median diameter, mean
    tortuosity, junctions per mm of vessel, and whether it touches the border, at a side or only the top or bottom
    slice; and the longest shortest paths' histogram. A point is on the border within its radius (at least a pixel) of
    a side, or within half a slice of the first or last slice. The longest shortest path is the longest of the
    shortest routes along the vessels between two of its end points, in µm in 3D. Beside it, the longest trail, the
    longest route that uses no segment twice, as the researcher described it (owner, 2026-11-27: "do both", named apart):
    searched exactly up to 200,000 steps a sub-network, past them the longest found, shown "≥";
  - node degree, how many confirmed vessels meet at each of the model's points inside the tissue: 1, 2 (a point along a
    vessel, the model's own drawing), 3, 4 or more; and the 3D branching angle between each pair of branches leaving a
    junction, each branch's direction read 10 µm along it, or half its length if shorter;
  - the branch histograms of `req/vascular/summary/metrics`;
  - the nearest-vessel distance with its median, 90th and 95th percentiles marked, the share of the tissue farther
    than a distance a person types (30 µm at first), and vessel length density in 50 µm squares from above as a
    heat map, with its coefficient of variation over the squares at least half tissue.

  Sub-networks CSV and Branches CSV save a row per sub-network and per branch (its sub-network, end points and their
  kinds, length, span, tortuosity, diameter, middle); Download Summary adds the new image-level numbers. Test:
  `studies/vascular/web-tests/test_vessel_networks.mjs`, `studies/vascular/web-tests/test_model_page.py`.
  </details>

- `req/vascular/summary/mask` The shell's summary mask, lassoed on the stack from straight above, limits the summary to the tissue inside it, through every slice.
  <details>

  Set by the owner on 2026-11-16; the mask itself is the shell's (`req/shell/summary/mask`), turned to µm by
  the image's scale. Tissue counts where it lies from above, a junction where it lies, a branch and a piece of tube
  where their middle lies. Test: `studies/vascular/web-tests/test_model_page.py`,
  `studies/vascular/web-tests/test_vessel_summary.mjs`.
  </details>

- `req/vascular/summary/metrics` Summary gives the model's eight numbers over the tissue counted: the mask, else the whole field.
  <details>

  Changed by the owner on 2026-12-15 ([the model-hints design](https://github.com/missingbulb/RaunTruth/tree/7ee04c078097932eb1b322531ac97a73453022e1/docs/future-directions/model-hints)): over the model's vessels, every
  one but those a person rejected; a doubtful one still to judge is counted.

  Set by the owner on 2026-11-16. Over the confirmed vessels, the extractor's confident ones and those approved (a
  low-confidence one still to judge or declined is not counted),
  outside a ground-truth stage (`req/shell/left-bar/shells`). The tissue is the field the mask leaves, minus the damaged
  areas a model marks, through all its slices at the spacing the view shows. Guessed where the owner gave only a name
  (the owner: "if you don't understand something, guess"):
  1. Vascular volume fraction: the model's tubes, πr² along each vessel, over the tissue's volume, in %.
  2. Vessel length density: the vessels' length through the model's points, over the tissue's volume, in mm/mm³.
  3. Junction density: the junctions (owner, 2026-11-16: "# of junctions"), three or more vessels meeting, per mm³, and
     per mm of vessel length; named Branch point density until the researcher asked for Junction density (2026-11-27).
  4. Branch density: the branches, junction to junction or junction to a tip (`req/vascular/metrics`), per mm³.
  5. Mean branch length: junction to junction along the vessel (owner, 2026-11-16: not the model's own segments), in µm.
  6. Vessel diameter distribution: each branch's diameter, a person's width where one was set, else the model's.
  7. Vessel tortuosity: each branch's length through its points over its straight span, end to end.
  8. Nearest-vessel distance: from an even lattice of about 2,000 points in the tissue to the nearest vessel wall, any
     vessel, the mask's or not; a point inside a vessel has none.

  A branch counts where its middle lies, a junction where it lies, a piece of tube where its middle lies. 6, 7, 8 and
  the branch lengths show as histograms. 1 to 7 are sums and counts over the
  model's points and segments, under 5 ms on a whole stack's model (owner, 2026-11-16; 5 ms, not 1, set by the owner on 2026-11-17). The shell's Download
  Summary saves them, a row each, the four distributions with their statistics (`req/shell/summary/download`). Test:
  `studies/vascular/web-tests/test_vessel_summary.mjs`, `studies/vascular/web-tests/test_model_page.py`.
  </details>

- `req/vascular/truth/final` A model is Final once every area of the field is done, whatever the areas it was walked in.
  <details>

  Set by the owner on 2026-11-29 ([the analysis-modes
  design](https://github.com/missingbulb/RaunTruth/tree/7ee04c078097932eb1b322531ac97a73453022e1/docs/future-directions/analysis-modes)
  §4), the study's rule for `req/shell/ground-truth/final`: every area of the field done, whatever the areas it was
  walked in; a file from the earlier steps counts an area done where its three steps all are. How far a model has got (`req/setup/images-models/model-column`) is
  its tasks done out of all of them: a verdict on each low-confidence vessel and each junction, a width at every point of
  each vessel kept, and the field looked over for missed vessels and done, each of these two counted by the share of the
  field it holds for; all that lies where the field is done is done with it. Test:
  `studies/vascular/web-tests/test_model_js.py`.
  </details>

- `req/vascular/truth/keys` While an area is tagged, F and J give the box's two verdicts, U says can't tell,
  Space does the step; − + and ⌫ step the chosen point's width.
  <details>

  Changed by the owner on 2026-12-30: can't tell is on **U**; Q until then, which the shell took for Model
  (`req/shell/image/keys`).

  Changed by the owner on 2026-12-02 (`req/shell/ground-truth/selection`): there is no vessel chosen apart from the
  width card's, so − + and ⌫ are the card's buttons alone, on its chosen point or every point of its vessel.

  Changed by the owner on 2026-11-30, widths are on points (`req/vascular/truth/widths`): − + and ⌫ act on the point
  chosen on the image, or with none every point of the vessel chosen.

  Changed by the owner on 2026-11-30: the area walk has no Back or Skip, and S and B no key: the minimap moves between
  the areas, and Undo takes an answer back. "I'm not sure we get so much from back and skip for grid-area work."

  Changed by the owner on 2026-11-29: there is no slice to step, so `,` and `.` are no keys; and − and + make the width
  of the vessel chosen on the image 0.25 µm narrower or wider, and ⌫ puts it at its half-height width, whatever task is
  open (`req/vascular/truth/widths`), each one width set; with no vessel chosen they are the width card's buttons, as
  below.

  Set by the owner on 2026-11-15, one scheme for every study's ground-truth tasks, the keys read by their place on the
  keyboard so they work in any layout: F gives the verdict the box offers first, J the other. In the four steps of
  `req/vascular/truth/tasks` (owner, 2026-11-28): F is Keep, Junction or Agree, and J is Reject, They cross or Not a
  vessel; U is Can't tell, on a junction or a width; − and + make the vessel's width 0.25 µm narrower or wider
  and ⌫
  puts the algorithm's back; `,` and `.` step the slices in the Missed step; Space is the step's own button, Nothing
  else missing or Tile done, only while it is on, unless a button has the focus, which Space presses as anywhere; S is
  Skip; B is Back. The A and D keys over a faint line keep or decline it, as before (`req/vascular/model/correct`).
  A key
  acts only while GT tagging is on and an area is open, never while typing in a field or with a menu or dialog open,
  never when its button is hidden or off, and once per press, however long it is held; it does what its button does,
  and only a key that acted is kept from the page. None of them is a key the stack's view or the model already uses.
  Changed by the owner on 2026-11-16, they are the study's declared actions (`req/shell/image/keys`), each button
  showing its key and the image's keys legend listing each while it acts, its button shown and on, filled blue while
  the key is held; the number keys show the views as anywhere (`req/vascular/model/view`). Test:
  `studies/vascular/web-tests/test_vessel_tagging_saga.py`, `web-tests/test_keys_page.py`.
  </details>

- `req/vascular/truth/marks` While tagging, the current area is framed and its item marked; nothing done is cut out of the stack.
  <details>

  Changed by the owner on 2026-11-29, in place of the cut out of 2026-11-07 (an area done blacked out of the stack in
  the whole-image view, switched by the Show menu's Cut out what is done): the owner no longer needs it, so the stack
  is always whole and the Show menu has no such row. The current area is framed on the whole image, and the current
  junction is drawn white over a dark rim, which reads over any signal. Test:
  `studies/vascular/web-tests/test_vessel_tagging_saga.py`.

  Set by the owner on 2026-11-29 ([the analysis-modes
  design](https://github.com/missingbulb/RaunTruth/tree/7ee04c078097932eb1b322531ac97a73453022e1/docs/future-directions/analysis-modes),
  §1, phase B), its layers (`req/shell/image/layers`): the vessels, widths, dense and damaged regions and the hovered
  width are model, its points, the line being drawn and the task's item edit, the area frame, the axes and the slice
  note tools.
  </details>

- `req/vascular/truth/menu` In edit mode, the view's right-click menu also gives the answers only the tasks gave: Keep, Reject, Junction, Can't tell, Take back the verdict, the width card's Agree and Can't tell, Nothing else missing and Tile done.
  <details>

  Changed by the owner on 2026-12-19: an answer is on the menu only where it fits what was clicked: Keep and Reject on
  a low-confidence vessel, Junction, Can't tell and Take back the verdict on a junction of the area, the width's two
  answers on a vessel, Nothing else missing and Tile done on a place in an area. One that fits but does not apply now
  stays, greyed, saying why: Junction or Can't tell given already, Take back before a verdict, a width on a vessel
  declined or with no width yet, Nothing else missing said already, Tile done with a step open or done already. Where
  what follows says each that does not apply stays greyed, it holds for these alone. Test:
  `studies/vascular/web-tests/test_vessel_menu.mjs`.

  Changed by the owner on 2026-12-15 ([the model-hints design](https://github.com/missingbulb/RaunTruth/tree/7ee04c078097932eb1b322531ac97a73453022e1/docs/future-directions/model-hints)): Keep and Reject apply on a
  vessel not yet approved whose probability is under one half, as the Doubts card's do; Reject takes the vessel out of
  the model. The menu's Approve this vessel and Decline this vessel apply on any vessel not yet approved, and its note
  gives that vessel's probability (its words kept, "low confidence: 0.35"); a left click asks the verdict on a doubt
  alone, as before.

  Changed by the owner on 2026-11-30, widths are on points (`req/vascular/truth/widths`): Agree with this width records
  each of the vessel's points' half-height width, and Can't tell this width says so on each of its points.

  Changed by the owner on 2026-11-29: Agree with this width and Can't tell this width apply on any vessel not declined,
  whatever task is open, Agree recording its half-height width (the width card's own vessel as the card shows it); and
  Nothing else missing, one answer, on any point of an area whose look for what was missed is not yet given, at any time.
  Where what follows says the width's items apply only on the card's vessel, or Nothing else missing waits for every
  slice, it no longer holds.

  Set by the owner on 2026-11-29 (`req/shell/image/edits`): the walk guides the owner through the areas, and its answers
  can be given from the view too. While the owner tags, the menu on every vessel and point (`req/vascular/model/correct`)
  lists after its edits, in one order, worded as the cards word them: Keep and Reject, the Doubts card's decide, on a
  low-confidence vessel (its line, or a point that is one vessel's alone); Junction and Can't tell, the Junctions card's,
  on a junction of the area, and Take back the verdict, the cogwheel's, on one judged either way (They cross is the
  menu's Wrong junction already); and Tile done, the area's own button, on any point of an area whose every step is
  done. Then the width card's two answers, on the vessel it asks about (its line, or a point that is that vessel's alone):
  Agree with this width, the card's Agree, recording the width the card shows now, as it was got (at half height, or
  stepped), and greyed while the card has no width to give; and Can't tell this width, the card's Can't tell. And the
  Missed step's Nothing else missing, its own button, on any vessel or point of the area that step is looking over,
  greyed until every slice has been seen, saying how many are. **Tentative**: the width's two items are named for the
  width ("Agree with this width", "Can't tell this width") and not as the card words them, so that they are not read
  as the junction's Can't tell; and they apply only on the vessel the card asks about, since its width is the card's
  own, as it was measured and stepped there. As the menu's other items, each that does not apply stays, greyed, saying why. An answer on the walk's own item
  moves the walk on, as its card does; Tile done on the area open moves to the next. In view mode the menu lists none of
  them. Each is one GT action. Test: `studies/vascular/web-tests/test_vessel_tagging_saga.py`.
  </details>

- `req/vascular/truth/order` The areas come one after another, all of an area's work before the next.
  <details>

  The stack's field is cut into areas (`req/shell/ground-truth/areas`), never drawn on the stack, the rows of areas top to
  bottom, each row the way back from the last; all of an area's work, its lines, its missed vessels and its junctions,
  before the next area. Changed by the owner on 2026-11-07: how many areas is the person's to choose in the tasks
  box (from one area for the whole field to 10 × 10, 4 × 4 at first; the shell's Areas menu since 2026-11-19,
  `req/shell/ground-truth/areas`), since a bigger area is sometimes the better one to judge
  whole; an area done stays done in every area it covers whatever is chosen after. Test:
  `studies/vascular/web-tests/test_vessel_tagging_saga.py`.
  </details>

- `req/vascular/truth/tasks` Analysis Tasks, in the shell's box under Processing: the open area's row, then Submit.
  <details>

  Changed by the owner on 2026-12-15 ([the model-hints design](https://github.com/missingbulb/RaunTruth/tree/7ee04c078097932eb1b322531ac97a73453022e1/docs/future-directions/model-hints)): Doubts asks of each vessel of
  the area not yet approved whose probability is under one half (`DOUBT_BELOW`), lowest first: Keep approves it,
  Reject takes it out of the model. An area done approves what stands in it, a doubtful vessel left unanswered
  included: it is kept, not rejected. The card and the progress keep their words ("Low confidence · N µm"). Where what
  follows says an area done declines a low-confidence vessel not kept, this holds.

  Changed by the owner on 2026-12-08 (`req/vascular/model/graph`): an area done, and its Missed step, are the
  history's `checked` actions, of the area's box in pixels and slices, and no `reviewed_regions` of the file.

  Changed by the owner on 2026-12-08: no area open is a place of its own while annotating, as a finished model opens:
  the whole stack in view, the model edited there as anywhere. A click on the current area in the minimap leaves it for
  there, another click on any area opens that one. Test: `studies/vascular/web-tests/test_vessel_tagging_saga.py`.

  Changed by the owner on 2026-11-30, as the shell's areas read (`req/shell/ground-truth/tasks`): only the open area's
  row is listed, the bar keeping a part per area, and the area's four tasks at its head are the shell's steps. Where
  what follows speaks of a row per area, this holds.

  Changed by the owner on 2026-11-29, correcting what follows. Every task of the area is listed at the head of its work,
  Doubts, Junctions, Missed and Vessels, each with how far it has come, and each can be opened at any time, in any
  order: none is hidden or locked behind another. The walk opens the first not done. **Tentative**: after an answer it
  goes on in the task opened until nothing is left in it, then to the first not done; and each task's row reads its
  name and its answers given of those asked ("Junctions 2/5"), "none" where it has none, Missed "to do" or "done". An area is done once all four are, whatever
  order they were done in: Tile done is then on, on any of them. Missed has no slice-by-slice phase: the view shows the
  stack as anywhere, and Nothing else missing is one answer, given at any time, recording the area's `missed` box
  (with no slices seen or seconds; a file from before keeps them). Widths are set from the image in any task
  (`req/vascular/truth/widths`). Where what follows says otherwise, this holds.

  Set by the owner on 2026-11-07, replacing the three steps per area (Lines, Missed vessels, Junctions) set earlier
  that day, which replaced the vessel-by-vessel tasks of 2026-11-04. The tasks are the stack's areas
  (`req/vascular/truth/order`). Once a model is open the box's first row chooses how many areas, then come a bar split into a part per area, as wide as the area has items to answer in its four steps and filled as far as they are answered,
  a row per area in the walk's order, "Tile 1" to "Tile 16", a check once it is done, and Save last.
  Execute, while the user annotates (`req/shell/annotate/choice`), opens the walk on its first area not done
  (`req/shell/ground-truth/tagging`); the whole stack, as the Show menu sets it, is what the page shows outside annotation mode.

  While the user annotates, and only then, the areas show on the shell's minimap at the main view's top left
  (`req/shell/image/minimap`; the shell's own since the owner's change of 2026-11-29), on the whole stack and in an area alike: each area done, partly judged or not
  started, the current one marked; clicking one opens it (the shell's map of the areas, `req/shell/ground-truth/area-map`). Under the areas the map shows the stack, never in 3D but
  every slice flattened, each pixel its brightest, in the colours the image box paints it, so the person sees where to
  go next; an area's mark is a tint the stack shows through (owner, 2026-11-10).

  The open area's row holds its cogwheel (no Back or Skip since the owner's change of 2026-11-30, `req/vascular/truth/keys`), and under it the area's work in four steps, one item at a time,
  each answer moving on to the next by itself (owner, 2026-11-28, replacing the one pass of 2026-11-07; the brief, the
  design, the review and the trial behind it are in `studies/vascular/docs/gt-redesign/`). The step's name and how far
  it has come head the box: **Doubts**, then **Junctions**, then **Missed**, then **Vessels**, and an area is done once
  all four are.
  1. **Doubts**: each low-confidence vessel whose middle lies in the area, pictured in the box: Keep or Reject.
  2. **Junctions**: each junction in the area, ringed on the view and pictured in the box twice, grey and coloured by
     the slice each pixel is brightest in, each arm's depth in µm written where it leaves the picture: a real
     Junction, vessels that only cross at different depths (They cross, split then, its button neutral since a crossing
     is a finding, not a rejection; owner, 2026-11-28), or Can't tell, kept in the
     model's `unclear_junctions` and left out of the score. Clicking a junction on the view makes it the current one.
  3. **Missed**: a look over the area for what the algorithm missed. The model's lines are dimmed and drawn through every
     depth, and the slices are stepped one at a time with `,` and `.`, each stretched to its own low and high (owner,
     2026-11-28), the box saying how many of the stack's slices have been seen. "Nothing
     else missing" turns on once every slice has been seen, and records the area's `missed` box with the slices seen
     and the seconds spent (owner, 2026-11-28, replacing "no button saying no vessel was missed" of 2026-11-07).
  4. **Vessels**: each vessel whose middle lies in the area, its width asked (`req/vascular/truth/widths`). Once every
     vessel there has an answer, "Tile done" does the area.

  Throughout, the main view shows the area alone, opening from straight above, the model's lines over the stack with
  a handle on every point and a glyph on every junction, turning and panning in 3D as anywhere, and the item asked
  about drawn whole. Dragging a handle from straight above moves its point
  across the picture, never in depth; turned, across the screen at its depth; a tip dropped on another vessel attaches
  there, a junction made. The right-click menu deletes, adds a bend, connects or splits a junction into vessels that
  cross, as anywhere (`req/vascular/model/correct`); right-clicked on the image where no line is, it offers Draw a
  missed vessel, its first point there; while it is drawn, the line's end snaps onto the point or vessel under the
  pointer, lit as a dragged tip's target is, never onto the vessel being drawn, and the click joins it there (owner,
  2026-11-08). A vessel drawn in an area joins its Vessels step. Back returns to the item answered before, whose
  answer a new one replaces; Skip leaves the area for the next one not done. An area done accepts every confident
  vessel whose middle lies in it and declines every low-confidence one not kept.

  1 shows the model alone and 2, the shell's No markings, hides the lines over the stack (owner, 2026-11-29,
  `req/vascular/model/view`, `req/shell/image/markings-key`); Ctrl does nothing. The shell's key T (4 until the
  owner's change of 2026-12-30) leaves the area for the whole stack while held, its row clicked keeping it, and
  let go returns to the
  area alone (owner, 2026-11-29, `req/shell/analysis/area-key`, in place of the Back to image and Back to task button that
  took the Show menu's place); the Show menu stays. Each area
  done is kept in the model's `reviewed_regions` as the area's box, with its `step`, `area`; its Missed step as a box with
  the step `missed`, its `slices_seen` and `seconds`. In a file from the three steps, an area counts done where its
  `lines`, `missed` and `junctions` boxes all cover it. The file keeps the boxes of the areas done alone, each read back
  as an area done (`req/vascular/model/ground-truth`). Test:
  `studies/vascular/web-tests/test_vessel_tagging_saga.py`.
  </details>

- `req/vascular/truth/widths` The Vessels step asks every vessel's width, one card each, measured from the stack at half height; a vessel clicked on the image opens its card, its width set from the image there.
  <details>

  Changed by the owner on 2026-12-08 (`req/vascular/model/graph`): the file keeps one width a point, a diameter in
  pixels; how it was got (`measured`, `nudge`, `unclear`) is the history's `width` action, and no day is kept. The
  width put back to the algorithm's estimate is removed; ⌫ on the card still puts the card's own width at half height.

  Changed by the owner on 2026-12-07 (`req/shell/image/views-2d`): the widths view is a layer of the 2D viewer, over the
  stack's flattened planes in colour; where what follows says the grey widths view or the grey picture, it reads so.

  Changed by the owner on 2026-12-02 (`req/shell/ground-truth/selection`): nothing on the image is chosen apart from the
  tasks. A vessel clicked on the image, whatever step is open, opens its own task at it: its doubt while it is one not
  yet decided, else its width card in the Vessels step; a junction clicked opens the Junctions step at it, in any step.
  The vessel the card asks about is the one drawn with its rims and dots, and its dots dragged, − and + and ⌫ step its
  widths on the card, which Agree records. Where what follows says a vessel is chosen on the image apart from the
  card's, or its width set from the image as each change happens, it no longer holds.

  Changed by the owner on 2026-11-30, widths are on points (`req/vascular/model/point-widths`): "In the UI the widths
  should be defined on the points, so the fancy UI for vessel widths over the length seems redundant - only the width at
  the points matter", and "the on-image manipulation of width should likewise be on the dots, not the vessel. This allows
  the user to see and control the gradient of width change more easily." The vessel chosen, or the card's, is drawn with
  its two rims through its points' widths and a dot on each rim at each of its width points; dragging a dot sets that
  point's width, the other rim mirroring it, in 0.25 µm steps; clicking a dot chooses that point. − and + step the chosen
  point's width, with no point chosen every point of the vessel, and ⌫ puts it at its half-height width, measured across
  the vessel at that point. The card keeps one per vessel, without the vessel straightened or the brightness across it:
  Agree (F) records each of its points' half-height width, or the width a person stepped it to; Can't tell (U) records
  that on each of its points. Each change is one `set-width` GT action naming its points; a vessel from a junction to a
  junction with no point of its own is named by its segments, and the action adds the point at its middle. The grey widths view draws the rims through the points' widths and has
  no lens. Where what follows says a vessel's one width, the card's straightened vessel or profile, or a rim dragged, this
  holds.

  Changed by the owner on 2026-11-29: "all adjustments should be reachable from the image itself." In edit mode,
  whatever task is open, clicking a vessel on the image chooses it, drawn whole with its two rims at its width (its
  answer, else its half-height width, else the algorithm's); **Tentative**: clicking where no vessel is chooses none,
  and the width card's own vessel is never chosen apart from it. Its width is
  then set from the image: dragging a rim sets it where dropped, − and + step it 0.25 µm (`req/vascular/truth/keys`),
  ⌫ puts it at its half-height width, and the right-click menu's width items give their answers
  (`req/vascular/truth/menu`). Each change is one `set-width` GT action, as the card records it (`nudge`, or `measured`
  at half height), one row of Edit History. The width card stays the Vessels task's guide, and its own vessel is set
  by the card as below; no width change needs it. Test: `studies/vascular/web-tests/test_vessel_tagging_saga.py`.

  Set by the owner on 2026-11-28: every vessel gets a card (`req/vascular/truth/tasks`), replacing the area's widths
  step of 2026-11-16, whose "These widths look right" recorded every width nobody touched as looked at. The card shows
  the vessel straightened, from the slices at its depth read between slices, true to scale; the brightness across it,
  averaged over its middle 60%, with µm ticks and a line at half its height; and the two edges where the curve crosses
  that line, the **half-height width**, written beside the algorithm's, which is drawn too, dotted in another colour; the width the
  buttons record is named with where it starts and how far it was stepped. Where the two differ by more than 15% it says
  so; where the profile has a second peak inside its window it says that, draws no edges, and the width starts from
  the algorithm's. The main view draws the vessel whole, with its two rims at the width the buttons record; dragging either rim moves
  both, mirrored about the vessel's line, setting that width in the same 0.25 µm steps (owner, 2026-11-29). Agree (F) records the half-height width; − and + step it
  0.25 µm narrower or wider and Agree then records that; Not a vessel (J) declines it, or deletes one the person
  drew; Can't tell (U) records that; ⌫ puts back the algorithm's width. Widths are values in µm, never classes. Each
  point's `width` in the model is `{um, how, on}`: `how` is `measured` (Agree on the half-height width), `nudge` (stepped
  from it) or `unclear`, `um` on the first two; a vessel nobody said anything of has none, which never reads as
  agreement. The file (`req/vascular/model/ground-truth`) keeps `{um, how}` of a `measured` or `nudge` width, and of a
  `walls` width a file may carry; `unclear` and the day are the history's. The algorithm's `r` stays as it wrote it. **Tentative**: the edge convention,
  half height; the ground-truth files made so far hold no corrected width, so it changes none (owner, 2026-11-28).
  Test: `studies/vascular/web-tests/test_vessel_tagging_saga.py`, `studies/vascular/web-tests/test_gt_actions.mjs`.

  Set by the owner on 2026-11-30 (`req/shell/image/views-2d`): its widths step opens flat, through `shell.views`, the
  keys held still applying over it. Test: `studies/vascular/web-tests/test_vessel_tagging_saga.py`.
  </details>
