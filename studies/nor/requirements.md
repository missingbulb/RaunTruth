# The NoR Finder page's requirements

What a person using the NoR Finder page sees and can do beyond the shell, which
[the shell's requirements](../../dev/requirements/requirements.md) state with the conventions this spec
follows too: tags, their order, **Tentative** and **Undecided**. Its research requirements, which no user sees, are [docs/requirements.md](docs/requirements.md).

## `req/nor` The NoR Finder page: the algorithm proposes NoRs, the tagger corrects them, in the browser

Set by the owner on 2026-09-28: the shell running the NoR study with no backend. Its engine is
[`studies/nor/algorithm/nor_finder.py`](algorithm/nor_finder.py), tested by
[`studies/nor/algorithm-tests/test_algorithm.py`](algorithm-tests/test_algorithm.py).

- `req/nor/candidates/add-missed` In edit mode, right-clicking the image adds a NoR the finder missed.
  <details>

  Changed by the owner on 2026-11-29 (`req/shell/image/edits`): adding a NoR is an edit, so Add a NoR Here and Remove
  Added NoR are offered in edit mode alone. In view mode, and in a stage with no edit mode (Review, Public), a
  right-click on the image offers nothing of the study's and leaves the browser's own menu. Test:
  `studies/nor/web-tests/test_gt_actions_page.py`, `studies/nor/web-tests/test_ground_truth_page.py`.

  Right-clicking the image offers "Add a NoR Here" (the shell's menu, `req/shell/image/menu`): a NoR the finder proposed nothing for. It is not
  drawn as a mask; it gets measuring lines (level, centred where clicked, as long and wide as the
  image's median finalist) that the user corrects on its card, which is selected at once. It lists
  among the finalists, marked by an icon rather than text; thumbing it down removes it, as its
  card's Remove does (as can right-clicking it), and Undo brings it back. On the image it shows its lines
  and, until the user gives a verdict, a dashed yellow circle glowing between 0.8 and 0.3 opacity.
  Like any candidate it enters the ground truth only once the user approves it. Added NoRs are kept
  as GT actions, whatever the finder (`req/nor/candidates/remembered`).
  </details>

- `req/nor/candidates/decide` One selected candidate, decided on its card with a thumbs up or down.
  <details>

  Clicking a candidate selects it (a thin white ring) and clicking it again deselects it, as does
  clicking the image where there is no candidate (set by the owner on 2026-11-04). Changed by
  the owner on 2026-10-31: its card alone, with no title, hovers over the image's top right corner
  while a candidate is selected, and only then; buttons to the previous and next candidate by number
  hover over the bottom of its crop. Decisions are
  made on cards, not by clicking the image, with a thumbs up (a real NoR, with the lengths shown)
  and a thumbs down (not one) at the card's top, each saying what it does in its tooltip; pressing
  the chosen one again undoes it. Pressing either also selects that
  candidate. Cards the user voted up or down have their own border colours. Changed by the owner on
  2026-11-19: the item views are gone (missingbulb/RaunTruth#740), so double clicking a candidate on
  the image selects it, as a click does. Changed by the owner on 2026-11-03: while the study makes ground truth no card hovers over the image; the
  selected candidate is the current task's, its card in the Analysis Tasks box
  (`req/nor/truth/tasks`), and clicking or double clicking a candidate on the image makes it the
  current one there. Test: `studies/nor/web-tests/test_ground_truth_page.py`.
  </details>

- `req/nor/candidates/derived-not-mirrored` What the page lists of a model (its candidates, their order and numbers, what is checked) is computed from the model, never kept as a second copy.
  <details>

  Set by the owner on 2026-12-11 (missingbulb/RaunTruth#1313). Each candidate's verdict, the lines the tagger moved, the
  NoRs added and the areas checked are read from the log's model each time the page draws them. The finder's own
  answer, its outlines and lines, is the run's and not in the log; where the model holds other candidates than the run
  (a draft, a stored model), the model's own are listed, numbered as it numbers them. Test:
  `studies/nor/web-tests/test_nor_model_js.py` (`test_candidates.mjs`, and `test_mirrors_equal.mjs` against what the
  page kept beside the model before).
  </details>

- `req/nor/candidates/numbering` Each candidate keeps one number for as long as a detection lasts.
  <details>

  Numbered top to bottom. Added
  NoRs are numbered after the finder's candidates, in the order added (set by the owner on
  2026-10-07). The image, the cards and the Candidates CSV name a candidate by that number, and the
  ground-truth file by its id (`studies/nor/web-tests/test_ground_truth_page.py`).
  </details>

- `req/nor/candidates/remembered` Decisions, lengths, added NoRs and checked areas are GT actions; a tagger saves them with Save Draft.
  <details>

  Each of them is one of the shell's GT actions (`req/shell/ground-truth/history`; owner, 2026-11-17, with the Edit
  History): approving a candidate, rejecting it (which deletes it from the candidates that remain), taking a verdict
  back, a length, red length or width end dropped (one action at the drop, none while it is dragged or when Escape
  cancels it) or a reset of its lengths (Reset measurements on a task's card until the owner removed it on 2026-11-29,
  Undo taking a change back; a file holding one still reads), adding a NoR, and "No missed NoRs here". They live in the page until Save Draft
  (`req/shell/ground-truth/save-draft`), not in the browser per file name. A candidate keeps its id from the run
  (c87), and a run again from Find Candidates gives each candidate at the
  same place the same id and carries the tagger's actions over, skipping any whose candidate has gone; an added NoR's
  id (u3) is never reused. What the five older browser keys hold for a file (decisions, lengths, added NoRs, a
  pre-v1 list of missing marks and checked areas) is offered once, after Find Candidates, as Load earlier edits
  (`req/shell/ground-truth/legacy`): the GT actions they imply on the run's candidates, an old thumbs down a delete of
  its candidate, recorded when the tagger loads them and undone like any other; the keys go when a draft holds them,
  and until then Manage storage lists them under their image, as earlier work, to see and delete
  (`web-tests/test_storage_page.py`). A draft whose candidates are not the page's, each by its id at its place, takes
  the page's place whole: no candidate the model does not hold is shown as decided. The candidates' pixel masks are not in the log, so a draft loaded with no
  Find Candidates draws each candidate from its box, with no outline, until the finder runs again. Edit History's
  window keeps its top below the selected candidate's card at the top right, which shows outside tagging only, and its
  ring is mint (`#00ff96`), the one colour apart from the channels' and the rest of what the page draws (yellow, pink and
  blue included); mint being still a green beside the image's own, the ring has a dark casing under it. Tentative: outside annotation mode nothing is kept across visits.
  A run's candidates take the ids c1, c2, … in the finder's order. A `/2` file read again gives a candidate marked wrong back as a rejected
  one, and its lines as the tagger's; a `/3` file keeps `next`, the ids it will give next, so one given up is not given again.
  Test: `studies/nor/web-tests/test_gt_actions.mjs`, `studies/nor/web-tests/test_nor_gt_actions.py`, `studies/nor/web-tests/test_gt_actions_page.py`, `studies/nor/web-tests/test_ground_truth_page.py`.
  </details>

- `req/nor/cards/adjusters` A card's adjusters correct its lengths and width by dragging.
  <details>

  The adjusters are the ends of the green-to-green length, the red length and the width, each
  draggable anywhere. The four length and red ends stay on one straight axis, in order. A red end
  only slides along the axis, changing the red length. A green end drags anywhere: the axis turns,
  through it, about the other green end, and the other ends keep their distances from that end. A
  width end sets where along the axis the width is measured and, mirrored, how wide it is. On
  release the crop turns level with the new axis. The new measurements show on the image, the card,
  the summary and the downloads.
  </details>

- `req/nor/cards/options` A candidate's card shows it cropped, with the cards' options.
  <details>

  Each candidate cropped on a card: its number, state and decision buttons on top, the crop below
  (on the selected candidate's card, with a faint go-to button in its corner that shows it on the
  image), and the rest; nothing says its lines were moved, for Undo takes a move back (a task's card's Reset measurements
  removed by the owner on 2026-11-29, the selected card's "Lengths adjusted · reset" on 2026-11-30). A card the user rejected
  says so. The options set the crop's context padding, turn each crop so the NoR lies level,
  and show or hide the NoR borders, the measurement bars, the lengths on the crop, the lengths on
  the card and the measurement adjusters. They open with a 4 px padding and everything on but the
  lengths on the card. Changed by the owner on 2026-11-20: one set of options for every card, the
  rejected's gone with the filters (`req/nor/find/nors-only`). A task's cogwheel holds them.
  Changed by the owner on 2026-11-19: the item views that listed the cards, each with its own sort
  and Options menu, are removed (missingbulb/RaunTruth#740); the cogwheel is the only place the
  options are set.
  </details>

- `req/nor/downloads` The shell's Download Summary gives the summary as a CSV and its Download Analysis the analysis and the candidates' table; Upload writes the Analysis File.
  <details>

  Moved by the owner on 2026-10-07; changed by the owner on 2026-11-24, who put the shell's Download Analysis
  (`req/shell/extractions/save`) in the place of Download Candidates, and on 2026-11-25, who kept the candidates' CSV
  beside it: Download Analysis opens a menu of "Analysis (JSON)" and "Candidates (CSV)", the table the study hands the
  shell once candidates are found, as Download Candidates gave it: one row per candidate inside the mask, the added
  ones first, with its number, its place in pixels, the user's decision, its lengths and each measurement, saved as
  `<image name>_candidates.csv`. The shell's
  Download Summary gives the summary (owner, 2026-11-16: the shell's one CSV, `req/shell/summary/download`): the
  NoRs, their density and the area counted, and each measurement's statistics. Upload, the last of the Analysis Tasks (`req/nor/truth/tasks`, moved there by the owner on
  2026-11-03, and shown only while annotating is open, `req/shell/study/stage`), gives the ground truth
  (`nor/2`, the study's model, `req/nor/model/nodes`): the image (its SHA-256, and where it was loaded from: its
  Google Drive id and link, or "local"), the model's `nodes`, and the history that says what the tagger did. A candidate
  the finder's filters failed is a hint for the review, a node only once the tagger approved it; one the tagger rejected
  is absent, and is read from the file's history. Files saved before (`nor-model/1`, `norfinder-ground-truth/4`, `/3`
  and `/2`) still open, a `/3` file's `areas`, each an area of its `grid`, read as their boxes
  (`studies/nor/web-tests/test_nor_model.py`).
  </details>

- `req/nor/find/blue-mask` The blue mask is only a filter: no finder blanks nuclei before finding.

- `req/nor/find/damaged` The finders analyse no pixel of a damaged area, and the scorer counts no NoR in one.
  <details>

  Set by the owner on 2026-11-19. The study owner's damaged areas (`req/shell/data/damaged`) join the pixels each
  finder leaves out of its colour thresholds and its green and red segments, as a finder that blanks the blue mask
  does, so no candidate is made of their pixels. A NoR that crosses the line keeps only its outside part, and is
  found only if that part is still a red between two greens. The blue mask stays a filter (`req/nor/find/blue-mask`):
  a damaged area is never reported as "in nucleus". The scorer leaves out the ground truth's elements and the answer's
  candidates whose centre lies in a damaged area. Test: `studies/nor/algorithm-tests/test_nor_damaged.py`.
  </details>

- `req/nor/find/finders` All finders are offered; Traffic light is the default.

- `req/nor/find/nors-only` The algorithm gives the page a list of NoRs, and nothing else; the page has no filters, settings or presets.
  <details>

  Set by the owner on 2026-11-20. The tagger goes over every NoR the algorithm proposes anyway and then marks the
  missed ones, so filters, finder settings and presets have no part in the workflow: the page shows none of them, and
  no rejected candidate or rejection reason. Python runs only to find the NoRs (Find Candidates). The finder runs with
  its filters off but one, "not stick-like": while the study makes ground truth, recall comes before precision, since
  a NoR missed costs the tagger a search and a false one a thumbs down, but not at any price, and that filter buys
  much of the precision back for almost no recall (changed by the owner on 2026-11-20, every filter off having cost
  too much precision; [lab/ledger.md](lab/ledger.md) §7). The
  filters stay in the algorithm, the lab's to tune ([docs/requirements.md](docs/requirements.md) R11). Test:
  `studies/nor/web-tests/test_processing_box.py`, `studies/nor/algorithm-tests/test_algorithm.py`.
  </details>

- `req/nor/find/one-slow-step` One image, one slow step: the finder runs only on the shell's Run algorithm.
  <details>

  Changed by the owner on 2026-11-29 (`req/shell/processing/runner`): Find Candidates is gone; the shell's one Run
  algorithm button runs the finder, and the rest stands with it in Find Candidates' place.

  Loading an image only reads it. The finder runs when the user presses Find Candidates, and that
  button shines while the finder differs from the last run's. Everything else
  (forced markings, the list, the summary) redraws from the stored candidates without
  finding again.
  </details>

- `req/nor/lab-parity` The page runs the lab's code, and shows the NoRs its default answer gives.
  <details>

  The Python it runs is the study's `algorithm/` as it is, the code the lab runs, so the finder stays
  malleable. The page shows the NoRs the lab scores as the finder's default (`req/nor/find/nors-only`).
  </details>

- `req/nor/layout` The left bar holds the shell's Load, Analysis and Summary, the study's runner and its tasks inside Analysis.
  <details>

  Changed by the owner on 2026-11-24: the boxes are the shell's three (`req/shell/left-bar/shells`), and what is said
  below of Processing and of Analysis Tasks as boxes is of those parts of the Analysis box.

  Changed by the owner on 2026-10-30, 2026-10-31 and 2026-11-02. Below the Image box
  (`req/shell/left-bar/folding`) the left bar holds Processing, the candidates finder (its "how the
  algorithm works" folds away, and starts folded), open
  from the image's opening until Find Candidates and, folded once Find Candidates has run with the finder
  now chosen, titled "<finder> executed"; and Summary, which opens once the candidates are
  found, keeping its name whatever is done. Changed by the owner on 2026-11-20: Processing holds no settings and no filters
  (`req/nor/find/nors-only`). Test:
  `studies/nor/web-tests/test_processing_box.py`. The main area has a toolbar over two views: the image and the
  items, a card for each candidate, with the shell's switch between them at its left (`req/shell/views/second`).
  Changed by the owner on 2026-11-03: while the study makes ground truth, Analysis Tasks
  (`req/nor/truth/tasks`) takes Summary's place, and the main area is the image alone, with no
  switch and no item view: the image's markings are the tasks' (`req/nor/truth/marks`), switched by
  the Show menu's task-named rows (`req/nor/show-menu`).
  Changed by the owner on 2026-10-31: there is no right bar (`req/shell/left-bar/width`).
  Changed by the owner on 2026-11-04: the item view is shelved (`req/shell/views/second`), so in
  every mode the main area is the image alone, with the Show menu above it (`req/nor/show-menu`);
  removed by the owner on 2026-11-19 (missingbulb/RaunTruth#740).
  </details>

- `req/nor/metrics` On the released site each finder shows its precision and recall.
  <details>

  The finder list and the finder's note read the study's measured
  quality (`studies/nor/docs/requirements.md` R11), so that file ships with the page part
  (`studies/nor/web/`), like everything else the page fetches. Test:
  `web-tests/test_published_site.py`, which checks that every file a study's page module fetches is
  published.
  </details>

- `req/nor/model/nodes` A NoR model is its `nodes` alone: each a number, the line of its whole length and its red rectangle, to a tenth of a pixel.
  <details>

  Set by the owner on 2026-12-08 (the model's file, call 12 of
  [`docs/future-directions/model-format/README.md`](../../docs/future-directions/model-format/README.md)), in place of
  `nor-model/1`, with "this does not change the UI controls the user has to set the GT, just the model". A node is
  `[id, x1, y1, x2, y2, rx1, ry1, rx2, ry2]` (`model.schema.json`): the line of its length, and its red rectangle by
  two opposite corners, lying along that line; the rectangle's side along the line is the red length, its side across
  the width, its middle the node's place. Every number is rounded to the nearest 0.1 pixel where the node is made
  (never cut). A node known by its place alone has all four points there. An id is a number never given to another
  node: a run's candidate keeps its run number after the nodes a person carried over the run, a node a person adds
  takes the largest plus one, and the list is never renumbered or reordered. The finder's output
  (`nor_finder.model`), the page's file and the scorer's two sides are all of this form, and the model says nothing of
  who made a node, how sure a finder was (an optional `confidence` by id apart) or what a person did with it.

  The controls still draw three lines, and a node's three lines are read back from its shape: the red and the width
  lines cross at the rectangle's middle. A line a person drags is kept as drawn while the session lasts and saved as
  the shape: the red line's middle and length and the width line's length are kept, the width line's own place is not.

  What a person did is the file's history, in the shell's actions (`req/shell/ground-truth/history-file`): `approve`
  and `unapprove` of a node's id; `checked` and `unchecked` of kind `missed` with the box checked for a missed NoR;
  and the study's own `add` and `move` (a node's id and its shape), `reset` and `delete` (its id). Whether every node
  has a verdict and the whole image was checked is asked of the history, never of the model
  (`req/lab/gt-tasks-done`, `undone` in `algorithm/truth.py`), and the scorer compares model with model
  ([`docs/scoring.md`](docs/scoring.md)). A file of before is written as one of now by
  `dev/tools/model-migration/nor.mjs`; the store held none on 2026-12-08. Tests:
  `studies/nor/web-tests/test_gt_actions.mjs`, `test_nor_model.py`, `test_nor_migration.py`,
  `studies/nor/algorithm-tests/test_truth.py`.
  </details>

- `req/nor/show-menu` The Show menu switches each kind of marking on and off (remembered).
  <details>

  Changed by the owner on 2026-11-04: a menu above the image in every role, its rows named as the
  ground-truth tasks name them. Outside ground truth: Finalists and those the user rejected, each with
  its own line width and colour, the candidate numbers and the measuring lines. While the
  study makes ground truth, the tasks' own markings (`req/nor/truth/marks`): Finalists
  (each waiting one's outline and cross), Added NoRs and Frame the area, all on
  at first. Test: `studies/nor/web-tests/test_truth_tasks_page.py`.
  </details>

- `req/nor/submit/progress` The submit button's icon says how finished the work is; its popup lists what is left.
  <details>

  Changed by the owner on 2026-10-06, twice on 2026-10-07 and on 2026-11-03. A small icon beside the Save button's text says how finished the work is: a green check when every task before it is
  done (every finalist has the user's verdict, and every area is
  checked for missed NoRs), an orange warning when some candidates have a verdict but a task is not done, and a red
  error when no candidate has one yet or a candidate the user added still waits for a verdict; the
  warning and the error pulse gently. Any animation scrolled out of view is paused, since Chrome
  would keep drawing it. The button itself stays plain. Its popup (`req/shell/extractions/save`) carries a checklist of
  short instructions (approve or reject the NoRs you added, vote on at least one candidate, vote on
  every finalist, check every area for missed NoRs, only
  images from Google Drive can be exported), each done one crossed out with a
  green check; the added-NoRs line shows only when the user added some. The issue names the image (name,
  SHA-256, Drive link, finder, what was marked). With nothing marked the popup says how to mark and
  exports nothing (`studies/nor/web-tests/test_ground_truth_page.py`). What happens to a submission is
  the study's R10.
  </details>

- `req/nor/summary/density` The summary gives the finalists' density, in NoRs per mm² when the file has a scale.
  <details>

  Like all of Summary, shown only while the study does not make ground truth (`req/nor/layout`).

  Set by the owner on 2026-10-06. The summary and the Summary CSV give the finalists' density over
  the area counted (the mask, else the whole image) in NoRs per mm², from the scale in the file, or
  per million square pixels when the file has none (`studies/nor/web-tests/test_ground_truth_page.py`).
  </details>

- `req/nor/summary/histograms` The summary shows one histogram per measurement of the finalists.
  <details>

  Changed by the owner on 2026-10-07: a count axis, the mean drawn as a line with one SD either side
  shaded, and the mean, SD and n written above it, with no separate table.
  </details>

- `req/nor/summary/mask` The shell's summary mask limits the summary and the CSVs to the candidates inside it.
  <details>

  Set by the owner on 2026-10-06; the mask itself is the shell's since 2026-11-16 (`req/shell/summary/mask`). The
  summary counts only the candidates whose centre is inside the mask, and the Candidates and Summary CSVs hold only
  those; the ground truth ignores the mask (`studies/nor/web-tests/test_ground_truth_page.py`). Set by the owner on
  2026-11-04: the mask shows only while the summary does, so before a model it is neither drawn nor listed in the submit
  popup, and comes back with the summary; changed on 2026-11-21: the summary shows beside the tasks while the user
  annotates (`req/shell/left-bar/shells`), so the mask is drawn then too (`studies/nor/web-tests/test_truth_tasks_page.py`).
  </details>

- `req/nor/truth/keys` While tagging, a key gives the open item's verdict, so the hands stay on the keyboard.
  <details>

  Set by the owner on 2026-11-15, one scheme for every study. F is a NoR (the thumbs up), J is not
  (the thumbs down), Space is the area's "No missed NoRs here", Backspace is Back and S is Skip. R was
  Reset measurements until the owner removed it on 2026-11-29, with its button. A key is read by where it sits on the keyboard, so it works in any layout
  (Hebrew too), and does just what clicking its button does, and nothing while that button is not
  shown or is off. Keys act only while tagging (`req/shell/ground-truth/tagging`) with an item or an
  area's check open, never while typing in a field, holding a key down, with Ctrl, Alt or Cmd held, or with a
  menu or dialog open; a key that does nothing there keeps its usual effect. Each button shows its key
  in a small chip beside its label. Changed by the owner on 2026-11-16: the keys are the shell's
  (`req/shell/image/keys`), declared in the study's `study.json` and listed in the keys legend at the image's
  bottom left while they act, the study listening to no key itself; and, changed by the owner on
  2026-11-24, the legend holds one view alone, the one that changes the whole image: NoRs, on 1, which shows and hides
  the NoRs drawn over the image, the finalists and the added ones together, its row filled blue while they show. The
  Show menu's other ground-truth row (Frame the area) is in the menu only, with no key and no
  row in the legend. Changed by the owner on 2026-11-29: 1 was the shell's Model, which showed and hid the whole model
  over the image, the NoRs among it; changed by the owner the same day, that is the shell's No markings on 2
  (`req/shell/image/markings-key`), and NoR, with no view of the model alone, has no 1. The study declares no key of its
  own for it, and the Model menu's Finalists and Added NoRs still show or hide each apart. Test:
  `studies/nor/web-tests/test_truth_tasks_page.py`.
  </details>

- `req/nor/truth/marks` While the study makes ground truth, the tasks' own markings replace those of what was found.
  <details>

  Set by the owner on 2026-11-03. The markings that look at what was found (pink and blue, numbers,
  measuring lines) give way to the tasks' own. A candidate waiting for the
  user's verdict is only a thin white outline, and the current
  one has a yellow ring. Changed by the owner on 2026-11-24, the outline at 30% having been "much too subtle": the
  outline is 80% opaque at the same one-pixel width, and the cross of the candidate's length and width measurements is
  drawn over it in white, with no number or other glyph and without the red line; an added NoR waiting shows its
  cross too. Once the user decides a candidate, up or down, its outline goes. The area being worked on
  (`req/nor/truth/order`) is framed in yellow. The Show menu switches each of these markings
  (`req/nor/show-menu`). The ring and the frame show only while tagging (`req/shell/ground-truth/tagging`; owner,
  2026-11-07). Changed by the owner on 2026-11-29: nothing decided or done is cut out of the image any more (the cut
  out of 2026-11-04, each decided candidate and each area done blacked out, is gone), so the page fetches no picture
  for it. Test: `studies/nor/web-tests/test_truth_tasks_page.py`.
  </details>

- `req/nor/truth/menu` In edit mode, right-clicking a candidate offers its verdicts, and right-clicking in an area its check, each the GT action its card or the task makes.
  <details>

  Set by the owner on 2026-11-29 (`req/shell/image/edits`): the walk guides the tagger, and its edits can be made from
  the image too. In edit mode, beside Add a NoR Here (or Remove Added NoR on an added one), a right-click on a
  candidate offers Approve #n while it is not approved (its card's thumbs up), Reject #n while it is not rejected (its
  thumbs down; on an added NoR its Remove is that), and Undecide #n once it has a verdict (taking it back, as a pressed
  thumb pressed again does). A right-click anywhere in an area not yet checked offers No missed NoRs here, the same
  check-area action as the area's own button, while no NoR added there waits for a verdict, as that button waits. A
  verdict or a check on the walk's own step moves the walk on, as the card and the button do; on another, the walk
  stays where it is. In view mode the page offers no menu at all, Add a NoR Here included
  (`req/nor/candidates/add-missed`). Each is one GT action, one row of Edit History. Test:
  `studies/nor/web-tests/test_gt_actions_page.py`.
  </details>

- `req/nor/truth/order` The candidates come area by area, so the review fills the image one area after another.
  <details>

  Set by the owner on 2026-11-03. The image is cut into areas taken row by row, each row
  the way back from the last (so the next area always borders the one just done). Changed by the owner on
  2026-11-19: how many is the tagger's, from the shell's Areas menu (`req/shell/ground-truth/areas`), 10 by 10 at first;
  an area is checked once all of its pixels are, by checks made under any count. Changed by the
  owner on 2026-11-04: the tasks are one walk through the areas, so after a number of verdicts a
  whole region of the image is done rather than candidates scattered over it. In each area its
  finalists, then the NoRs the user added there, each top to bottom, and last
  the area's check for missed NoRs; then the next area. The grid is not drawn on the image; the area being worked
  on is framed (`req/nor/truth/marks`). Set by the owner on 2026-11-24: while the user annotates, the minimap shows the
  areas (`req/shell/ground-truth/area-map`): an area is done once each of its steps is, its check included, and begun
  once any is; clicking one goes to its first step not done, else to its check. Test: `studies/nor/web-tests/test_truth_tasks_page.py`,
  `studies/nor/web-tests/test_nor_model_js.py` (`test_walk.mjs`).
  </details>

- `req/nor/truth/tasks` Analysis Tasks shows the open area, its steps at its head; the open step shows one item at a time.
  <details>

  Changed by the owner on 2026-11-30, as the shell's areas read (`req/shell/ground-truth/tasks`): the tasks are the
  image's areas, "Area 1" to "Area 100", the bar a part per area, and the open area's row alone is listed. At its head
  its two steps, "Finalists 2/5" (its candidates with a verdict, "none" where it has none) and "Missed" ("to do" until
  its check, then "done"), each opened by a click at its first item not done. An area is done once its candidates
  are decided, its added NoRs too, and it is checked. Where what follows speaks of the Finalists and Areas rows, this holds.

  Set by the owner on 2026-11-03. In the left bar while the user annotates (`req/shell/annotate/choice`), counting
  once the candidates are found; the walk opens with annotation mode, as soon as the candidates are found
  (`req/shell/ground-truth/tagging`). A bar split into one part per task, each as wide as the task is
  long and filled as far as it is done, heads one row per task, each counting only once and never
  repeating that it is a review: "13/47 Finalists", "0/100 Areas" (the areas
  checked for NoRs the finder missed), and Save (`req/nor/downloads`); a done task
  is marked done with a check (no marks on the others). The rows count; the work is one walk
  (`req/nor/truth/order`), and the row of the current item's task is the open one. Clicking a task
  goes to its next item not done along the walk. The open task's row carries a
  cogwheel that opens the cards' options as a popup (`req/nor/cards/options`), a small Back link and
  a small Skip link; under it, its candidate's card (`req/nor/candidates/decide`),
  no number, state, separator or go-to button: the crop across the box's whole width, with big
  thumbs up and down side by side under it. A verdict or a skip slides the next card in over the last one (no motion with the page's animations off,
  `req/shell/resources-dialog/animations`, or reduced motion asked for): the walk's next item not done, and once none is left Submit. Back, set by the
  owner on 2026-11-04, returns to the item the user was on before, as often as they like, to change
  a verdict, a skip or the measurements; it slides the other way. Entering an area frames it on the
  image, filling 0.6 of the view (`req/shell/image/frame`); inside an area the image pans to
  the candidate when it is out of the middle of the view. An area's check says to right-click where
  the finder missed a NoR there; an added NoR's card waits for its verdict, and "No missed NoRs
  here" marks the area checked. The Areas task is done once every area is checked and every added
  NoR decided. The added NoRs
  and the checked areas are kept per file name. Test: `studies/nor/web-tests/test_truth_tasks_page.py`.
  </details>
