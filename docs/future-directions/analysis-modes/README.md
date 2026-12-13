# The analysis as a layer: view, edit, final (built)

The owner's review of 2026-11-29 separated three things the page had folded together:

1. **Having a model on the image**, whatever its maturity: loading one or making one, then viewing it.
2. **Editing the model**: an explicit mode with its own glyphs and controls.
3. **The model being final**: not a button. A model is final once the approvals recorded in its history cover
   everything the study's tasks require.

Phases A to E are built (#1226, #1229) and are requirements in
[`dev/requirements/requirements.md`](../../../dev/requirements/requirements.md), each with its test; the spec takes
precedence over this file. The screen-space layers followed in their own pull request (`req/shell/image/screen-layers`).
Its production review is #1238. Evidence for "today" was read in the repo on 2026-11-29 **[repo]**.

## Today, in short [repo]

- The Analysis box offers Start, Open saved analysis and Continue. A file that is opened shows read-only, and
  Edit this analysis enters annotating mode. "Annotating" (`shell.annotating`) controls at once whether the model
  is editable, whether the tasks show, and whether undo/redo/Edit History show (`makesTruth`, shell.js).
- Drive holds **one file per person per image**: `x_<hash of email>.json` in `<extractions>/<stem>__<sha8>/`,
  plus one `run_<alg>__<version>.json` per batch run (truth_folders.js).
- A save does not read the file it replaces: it overwrites it by name and sends no version check
  (truth_folders.js `save`, drive.js `replace`). The file's `base` field is recorded but never checked.
- The history is already a log of logical actions (`rauntruth-gt-history/1`): `open`, `run` (with its output
  deflated), `base` snapshots and the study's actions, each with only `at`. Who made an edit is stored once for the
  whole file (`tagger`).
- Edits can be made from the viewer in some places but not others:
  - **Vascular:** context menu, drags and A/D keys.
  - **NoR:** context menu add/remove.
  - **Shelves:** nothing outside the task card. Its spine text is never drawn on the image.
- "Back to image / Back to task" is Vascular's own button (`#vm-focus`), which switches between the focused area
  and the whole image.
- The left bar's three boxes are drawn as one joined panel (`web/study/study.css`, `#left > .box.foldable`). An open box carries
  a blue inner edge that says only "open".

## 1. The viewer's layers and the page's analysis states

The viewer draws up to four layers:

| Layer | Drawn when |
|---|---|
| Image | an image is open |
| Tools (ruler, minimap) | the user turns them on |
| Model (outlines, labels, text) | a model is loaded and Show has it on; key **1** toggles it |
| Edit glyphs (handles, corner dots, editable text, the area frame) | edit mode only |

**Today the layers are barely standard** **[repo]**:
- The 2D viewer's `layer(name)` is a named SVG group with no fixed order and no meaning.
- NoR draws straight into the overlay; open PR #1210 moves it into a layer of its own.
- The 3D viewer has no layers: Vascular paints its whole model, glyphs included, in one canvas through `onDraw`.
- Hints ("Esc cancels"), the keys legend, the minimap, Edit History and a study's `over-image` slot are placed over
  the image area each on its own terms.

**The owner's call (2026-11-29): split.**
- **In this change, phase B:** the image-space layers, image → tools → model → edit glyphs.
  - The shell owns their order and their show/hide, in the 2D and 3D viewers alike.
  - A study draws only into the model and edit-glyph layers it is handed.
- **Its own pull request, right after:** the screen-space layers.
  - One shell-owned hint line, with Esc.
  - The indicators.
  - Panels docked to named corners: the minimap, Edit History and a study's item card.
  - The menus.
  - The `over-image` slot retired, and a check that nothing is drawn over the image area outside a named layer.

The analysis has one state, held in page state (`req/shell/page-state`). Every analysis control in the left bar and
the viewer's toolbar is drawn from that state as a whole, never toggled one control at a time:

| State | What the user has |
|---|---|
| `none` | an image and no model |
| `view` | a model drawn on the image. Show, the model's shortcuts and the Summary are on. |
| `edit` | `view`, plus the edit glyphs, the viewer's edit actions (context menu, keys), undo / redo / Edit History, the tasks and the area map |

`final` is not a state of its own. It is a property of the model, derived from its history (section 4).

## 2. Getting a model: Load from Drive, Load from file, Start from algorithm

- These three actions sit first in the Analysis box, as peers of the same weight:
  - **Load from Drive**: the image's model on Drive.
  - **Load from file**: a model file from this computer.
  - **Start**: run the study's default algorithm.
- Any of them moves the analysis to `view`. The page does not enter edit mode by loading.
- With a model loaded, the box shows a compact row like the Image box's: which model is loaded (where it came from,
  who saved it last, when), and **Unload analysis** on the box's header, like
  Unload image. Unload returns to `none`. When the model has unsaved edits it asks first; it never touches Drive.
- Continue (this device's draft) stays. It loads the draft into `view`, at the same level as the other three.
- The Summary box shows the numbers of the model on view, in `view` and `edit` alike.

## 3. Editing the model

### Entering and leaving

- **Enter Edit Mode** in the toolbar enters `edit`, and **Back to View Mode** leaves it. These two buttons replace
  Vascular's Back to image / Back to task button.
- Edit mode shows:
  - the edit glyphs (corner handles in place of a plain box; editable text in place of a label);
  - the viewer's edit actions;
  - undo, redo and Edit History;
  - the tasks and the area minimap.
- The whole-image / current-area switch becomes a plain view toggle on key **5**, in edit mode. It changes what is
  framed, never the mode.

### Every edit reachable from the viewer

- Each study lists its model edits (its `gt_actions` already do).
- Each edit must also be reachable from the image itself, at least from the context menu. The tasks guide the user
  through the edits, but no edit is available only in a task.
- First gaps to close:
  - **Shelves:** the spine fields (title, author, publisher, volume, library), approve and delete, from right-click
    on a spine.
  - **Vascular:** decide, the junction checks and area-done.
  - **NoR:** approve / undecide, and Check area.
- **Shelves draws each spine's text on the image.** The model layer draws the read fields over the spine, on an
  opaque backing so they stay legible:
  - in `view`, as a label;
  - in `edit`, as editable text, opened by a double-click;
  - key **1** hides the text and the outlines together, to show the original.

### Permissions

A user may always edit a model, whether or not they may write to Drive.
- A user who may write saves locally (draft) or **Submit to Drive**.
- A user who may not sees a red line in the Analysis box: "You can edit, and save on this device, but not submit to
  Drive." Download stays available.

### Someone else's model

- When the model's last save on Drive was made by another person, entering edit mode first says so once: "X saved
  this model last, on <date>. Make sure you are not working over their edits." The user may go on or stay in view.
- The Analysis box's edge shows this case in red (section 5).

## 4. Final: the approvals add up

- Every approval is an edit, recorded in the history like any other: approving a candidate, a book or a vessel, a
  junction check, and "nothing missed in this area".
- A session that changes nothing but approves 50 items is therefore a change worth saving, and the unsaved count
  includes it.
- **Final** is computed and never set by hand. The study decides when its model is complete; the shell's tasks
  already ask each study this through `ready()` and the task counts.
- An algorithm's output saved without approvals is not final, and neither is a model with any open task.
- The tasks remain the guide to reaching final.
- A study may refuse to count a model that is not final, but that is the study's choice. Submitting a model that is
  not final stays possible.
- The page says **Final** (not "ground truth", not "verified": a second person may verify a final model later).

**Built (phase D).** The spec is `req/shell/ground-truth/final`. Each study's `gt_actions.js` exports `final(model)`,
and its tasks use the same function, so the two cannot disagree:
- NoR's rule (`tally` and the pixel cover) moved out of `nor.js`.
- Vascular's per-point test of a kept box moved out of `tasks.js`.
- Shelves and TestStudy state theirs in one line.

The Analysis box's edge asks the shell's session, which asks the study about the log's model, or about the model it
loads from a file shown read-only. Where an area-by-area rule was counted per area, `final` asks instead whether every
pixel (NoR) or every point of the field (Vascular) is covered, so the Areas menu cannot change the answer. A test
confirms that a session of approvals alone counts as unsaved.

## 5. The left bar

**Three separate boxes again** (Image, Analysis, Summary), each with its own border and gap, as before the joined
panel.

**Each box's left edge carries its state.** No edge colour means no state; the open-or-folded blue goes:

| Box | Green | Orange | Red | No colour |
|---|---|---|---|---|
| Image | an image of the study, from Drive | | an image from this computer | no image |
| Analysis | the model is final | the model is not final | in edit mode on a model another person saved last | no model |
| Summary | no area mismatch | | the area counted differs from the study's setting | no model |

- View mode and edit mode differ by a second mark, an "Editing" tag on the Analysis header.
- A folded box keeps its edge, so the state stays readable with every box folded.

## 6. One model per image on Drive, its history, and safe saves

### One model per image

- Each image has **one model file**, which everyone edits.
- The person who made each edit is recorded in the history, not in the file's name.
- A batch run writes the model only where the image has none. Where a model exists, the run leaves it alone unless
  the owner chooses to override it.

**The layout (the owner's call, 2026-11-29).** With one model per image, the per-image subfolder goes. In a study's
Analysis (extractions) folder:

| Path | What it is |
|---|---|
| `Analysis/<stem>__<sha8>.json` | the image's model; the stem and sha8 as the subfolder's name was built |
| `Analysis/Runs/<stem>__<sha8>.<alg>__<version>.json` | a batch run's record of the image; `Runs` is made the first time a run is written |
| `Analysis/Earlier/` | where the owner moves the files of before by hand when migrating; the page never moves, writes or reads anything there |
| `Analysis/<stem>__<sha8>.needs_gt` | the Needs GT marker, as before |

The layout of before, `<stem>__<sha8>/` holding `model.json`, the `x_` and `gt_` files and the `run_` files, is still
read until the owner migrates it. A model in the Analysis folder wins over a subfolder's `model.json`; every other file of
before, and the image's records in `Runs`, show in Load as earlier files, read-only. The spec is
`req/shell/extractions/layout`.

Drive calls as an image opens: one request before (the subfolder looked up by name), and one now (the model, the
subfolder of before and `Runs` asked for by name at once). Starting to annotate then lists nothing where the image has
a model; before, it listed the subfolder. Load's press lists the subfolder of before and `Runs`, each only where there is
one. No new kind of call was added: a name lookup is the listing the page already made, narrowed to the names.

### A history that names each edit's author and stays small

Today each action carries a full ISO time and nothing about its author. The history becomes a list of **sessions**:

```json
{ "format": "rauntruth-gt-history/2",
  "people": ["a@x.org", "b@y.org"],
  "sessions": [
    { "by": 0, "from": "2026-11-29T10:00:00Z", "actions": [[0, "approve", {"cand": "c87"}], [1.4, "delete", {"cand": "c88"}]] },
    { "by": 1, "from": "2026-11-30T08:12:00Z", "parent": "<hash of the history before this session>", "actions": [...] }
  ] }
```

- Each author is written once, in a people table, and each session points into that table.
- Within a session, each action's time is the seconds since the session began. A compact
  `[seconds, type, fields]` replaces `{at, type, ...}`.
- Each session records the hash of the history before it (`parent`), which is what a safe save checks.
- The whole `history` key is deflated and base64-encoded, as the run's output already is.
- `base` snapshots stay the exception: they are used only where a replay does not reproduce the stored model.
- Version-1 histories are read and rewritten as version 2 on their next save.

**Built (phase D).** The spec is `req/shell/ground-truth/history-file`. As built, `format` and `replay` stay readable
outside the deflated part: `history: {format, replay, deflate}`. A device's draft keeps its log in the same form.
The first session's `parent` is null. In memory each action carries `by` and `session` (when its session began), so
undo, replay and the carry over a remount are unchanged; the format changes only where a history is written or read
(`writeHistory`, `readHistory` in `web/models/truth_actions.js`).

**Size, before and after** **[measured]**. Each history was written both ways from the same actions, by a throwaway Node
script (`writeHistory` against version 1's `pack`) on 2026-11-29. The script was not kept. Bytes are of the JSON of
`history`.

| Log | Version 1 | Version 2 | Ratio |
|---|---|---|---|
| Vascular: the CD31 fixture (`studies/vascular/web-tests/fixtures/cd31_frontal_x20_r_1_slices1-12.vessels.json`, 246 points, 212 segments) as the run, then 50 vessels decided and 20 junctions checked | 25,917 | 20,488 | 0.79 |
| NoR: a synthetic run of 300 candidates with lines, then 50 approvals and 25 areas checked | 36,928 | 32,048 | 0.87 |
| NoR: the 50 approvals alone, with no run | 3,258 | 588 | 0.18 |

How far to trust these numbers:
- The run's output dominates both versions, and version 1 already deflated it, so a file shrinks by 5–20%.
- The actions themselves shrink about five-fold. That ratio is the one that grows with a long session of approvals.
- The NoR run is synthetic (made-up places, one line shape repeated) and deflates better than a real one would. No real
  NoR run could be made here, as the container has no SciPy.
- The times were spaced 2–5 s apart, and one author's email was used throughout.
- Each figure is a single run on one machine. Read them as an order of magnitude, not as a benchmark.

### A save adds to the file and never replaces newer work

1. Before writing, the page reads the model file on Drive and its revision.
2. If that file's history is a prefix of the one being saved (every session it holds is also in ours), the page
   writes. Drive keeps the replaced revision, as today.
3. If the file has moved on (someone saved after this model was loaded), the page does not overwrite it: it loads
   the newer model, replays this session's edits on top, and lets the user review before saving.
4. The page reads the revision again just before writing, to narrow the window between steps 1 and 3. Drive has no
   conditional write for file content, so this narrows the race without closing it.

**Built (phase E).** The specs are `req/shell/extractions/model`, `req/shell/extractions/save-safe`,
`req/shell/analysis/others-model`, `req/shell/extractions/migration` and the change to `req/setup/batch`. As built:
- The file was `model.json` in the image's subfolder; it is now `<stem>__<sha8>.json` in the Analysis folder (the layout
  above). Its revision is Drive's `modifiedTime`, which the lookup asks for; no new kind of call was added.
- Besides the prefix rule, the page writes where the model on Drive is the one it last loaded or saved, so that undoing
  an edit already uploaded still saves.
- The edits replayed are those of ours that the newer history lacks, the image's opening and any base set aside.
- A save waiting on the device that finds Drive moved ahead is dropped from the outbox unwritten. The device's draft keeps
  it, and Continue then Upload replays it.
- Load lists the earlier files under "Earlier files". The offer as annotating starts names the model ("Load the model").
- A batch run's override is a Replace models checkbox in the selection's bar.

## Phases, landed in one pull request

Built so far:
- **A** is built.
- **B1** is built: the modes, the toolbar's mode button, and Open file. The mode changes in place, with no remount and
  no run again, on a model shown read-only too. Its Tentative call is in `req/shell/analysis/modes`: edit mode is offered from Start on.
- **B2** is built: the image-space layers by kind (tools, model, edit) in 2D and 3D, key 1 for the model and key 5 for
  the area.
- **C** is built:
  - Shelves draws each book's text on the photo.
  - Every study's task edits are on the right-click menu in edit mode, and view mode offers none.
- **D** is built: history v2 names each edit's author, and final is derived from the model.
- **The screen-space layers** (hint line, docked panels, the menus, the check against stray drawing) followed in their
  own pull request: `req/shell/image/screen-layers`.
- **E** is built: one model per image, the safe save, someone else's model, batch runs and the migration proposal. The
  moves and renames on Drive into the layout above are the owner's, image by image
  (a migration tool, since replaced, printed them as a table).

| | Phase | Needs |
|---|---|---|
| A | Left bar: three boxes, state edges, Unload analysis on the header | nothing new; Analysis green/orange waits for D |
| B | The image-space layers (model, edit glyphs) in 2D and 3D; analysis states `none / view / edit` in page state; the toolbar drawn from them; Load from Drive / Load from file / Start as peers; Enter Edit Mode / Back to View Mode; keys 1 and 5 | A |
| C | Every edit from the viewer, starting with Shelves' text on the spines and its context menu, then NoR and Vascular | B |
| D | History v2 (people, sessions, deflate), final derived from approvals, the green/orange edge | B |
| E | One model file per image, the additive save with replay, the "someone else's model" prompt, batch runs writing only a missing model, the per-image migration | D |

## The owner's calls (2026-11-29)

- **Today's per-person files.** Their renames are proposed per image, and the owner decides each one. The task ends
  with the new layout in place on Drive.
- **The layout.** The per-image subfolder goes: the model is `<stem>__<sha8>.json` in the Analysis folder, a batch run's
  record is in `Runs/`, and the owner moves the old per-person files to `Earlier/` by hand. The page never moves anything.
- **Batch runs.** A batch run writes the image's model when it has none. Where a model exists, it is left alone by
  default, and the study's owner may choose to override it.
- **A save that finds Drive moved ahead** loads the newer model and replays this session's edits on top of it.
  Edits whose target is gone are skipped and shown greyed, as replay already does. The user reviews the result,
  then saves.
- **Recently viewed models:** later, not in this work.
