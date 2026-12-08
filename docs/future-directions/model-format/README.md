# The model file: one envelope, plain history, git-ready (proposed)

A proposal, not built. Nothing here is a requirement until the owner approves it and it moves to
[`dev/requirements/requirements.md`](../../../dev/requirements/requirements.md). The owner's goals, set on 2026-12-08:
less storage, forward compatibility, easy reads and writes of the generic fields, human readability, one change
touching one part of the file, and a file that diffs well.

Part 1 says what the files are today, read in the repo on 2026-12-08 **[repo]**. Part 2 is the proposed common
schema, part 3 the hard rules for a study's schema, part 4 the guidelines for a future study's format, part 5 the
calls that are the owner's.

## 1. Today

### The file

One JSON file per image, `<stem>__<sha8>.json` in the study's extractions folder, written with
`JSON.stringify(doc, null, 1)` (`web/truth_folders.js`). The same format serves an algorithm's output, ground truth
and a saved analysis (`req/shell/study/model-schema`). Its top level mixes two owners:

| Key | Owner | Written by | Read by |
|---|---|---|---|
| `format` and the study's own keys | study | the study's `document(model)` | the study's `load(doc)`, its `scorer.py` |
| `image` | both | the study puts its calibration there; Upload adds `name`, `sha256`, `drive_id` | the study, the lab |
| `history` | shell | `fileDoc()` on Upload, Download Analysis and a batch run | load (replay check), save-safe, the listing's "who saved last" |
| `created` | shell | Upload and a batch run: the time of that save | the listing, a base's label |
| `tagger` | shell | Upload: the email signed in; a batch run writes none | Setup's results ("by hand"), a base's label |
| `base` | shell | Upload, where the model was edited from another extraction: that file's id | nothing in `web/` |
| `accepted` | shell | nothing | nothing; it is only stripped |

The shell's keys have no schema. They are a deny-list, `SHELL_KEYS` in `web/truth_actions.js`, and prose in the
requirement. The lab keeps a second list, `NOT_MODEL` in `lab/fetch.py`, and the two already differ: the lab's has
four keys, the shell's six.

The model's identity is `sha256(canonical(doc without SHELL_KEYS))`, keys sorted. `image` is left out of that hash,
yet kept in a `base` snapshot.

### The four study schemas

| | NoR | Microglia | Shelves | Vascular |
|---|---|---|---|---|
| `format` | `nor-model/1` | `microglia-model/1` | `shelves-model/1` | `vessel-model/3` |
| Items | `nors` | `cells` | `books` | `nodes`, `edges` |
| Ids | `c1`/`u1`, string or integer | same | `b1`/`u1` | integers; edges renumbered `1…n` at every save |
| Units | image pixels | image pixels | photo pixels | µm across, slices in depth |
| Image size | `image.width/height` | `image.width/height` | `W`, `H` | `size_px`, `slices`, `source` |
| Calibration | `image.um_per_px` | `image.um_per_px` | none | `um_per_px`, `z_step_um` at the top |
| Approval | `checked` per item | `checked` per item | `checked` per item | `checked` per edge, `checked_junctions` |
| Coverage | `checked_areas` `[x0,y0,x1,y1]` | same | `none_missed` boolean | `reviewed_regions` `{x:[..],y:[..],z,on}` |
| Counters | derived from the largest id | derived | `next: {b, u}` stored | none |
| Derived, stored too | `x,y` beside `lines`; `length/red/width` | none | `text` beside `fields`; `W/H` | none |

What they share in spirit and not in form: an item list, a stable id, a per-item `checked`, and "where a person
looked for missed items". That last one, the task-based field, has three spellings, and the code that asks "is the
whole image covered" is written four times (NoR and Microglia `covered`, Vascular `final`, NoR's Python `_covered`).

Decisions the studies made that the proposal keeps: a model holds what is there and nothing else (no candidates, no
rejections); a person's no lives in the history; an absent optional field is absent, not null or zero.

### The history blob

`history: {format: "rauntruth-gt-history/2", replay, deflate}`. `deflate` is one base64 line holding the deflated JSON
of `{people, sessions}`; a session is `{by, from, parent, actions: [[seconds, type, fields]]}`
(`req/shell/ground-truth/history-file`). Three shell actions sit among the study's:

- `open`: the image and the study. It repeats `image`.
- `run`: the algorithm, its version and its **whole output**, every candidate with its geometry, rejected ones
  included.
- `base`: a stored model the log starts from, embedded whole. Written when a replay does not reproduce the file.

`replay` (`verified`, `mismatch`, `none`) is the outcome of the last check. It is computed again on every load.

What the history is for: undo and Edit History across visits, who made each edit, the safe-save check (theirs must be
a prefix of ours, by the `parent` hash chain), the replay check, and the only record of a person's no.

### Measured

A synthetic NoR file: 300 candidates with lines, 123 of them NoRs, each approved, 16 areas checked, one author. Made by
a throwaway Node script over the study's own `document` and the shell's `writeHistory` on 2026-12-08; the script was
not kept. **[measured]**

| Part | Bytes |
|---|---|
| The file as written | 150,751 |
| The model, indent 1 | 71,133 (4,787 lines for 123 NoRs) |
| The `history` key | 79,540 |
| History inflated: the run's output | 143,328 |
| History inflated: the other 140 actions | 5,691 |

How far to trust them: the places are random doubles, which deflate worse than a real finder's, so the history's
share is overstated; the proportions (the run's output is nearly all of the history; indentation is 40% of the model)
are the finding, not the bytes. One run, one study.

### What that costs against the goals

1. **Diffs.** Any edit rewrites the one `deflate` line, so a diff of the history says only "changed". Indent 1 puts
   each coordinate on its own line: a NoR is 39 lines.
2. **Storage in git.** Git delta-compresses text that grows by appended lines. A fresh base64 deflate stream per save
   defeats that: every version is stored nearly whole.
3. **Generic reads.** A reader outside the page must inflate the blob to learn anything. `lab/freeze.py`
   `started_from` reads `history.actions`, which version 2 does not have, so it returns `None` for every file the page
   writes now; its test builds the version-1 shape.
4. **One change, many places.** Approving one item changes its line, the history blob, `created` and `tagger`. In
   Shelves, typing one field changes `fields` and `text`. In Vascular, declining one vessel renumbers every edge after
   it. A corrected `um_per_px` in Vascular would invalidate every coordinate, as they are stored in µm.
5. **Forward compatibility.** Study and shell keys share one namespace, so a new shell key can collide with a study's.
   `document(load(doc))` keeps only the keys this version knows, so an installed page of an older version saving a
   newer file drops what it does not know.
6. **Storage.** The run's output is 95% of the history and repeats most of the model. `base` repeats the model again.
   Coordinates carry up to 17 digits.

## 2. The common schema

One envelope, the shell's, with the study's content under a single key:

```json
{
 "format": "rauntruth-model/2",
 "study": "nor/2",
 "image": {"name": "Slice1_up_left2.tif", "sha256": "1267…9f29", "size": [2048, 2048], "um_per_px": 0.11, "drive_id": "1Hf…"},
 "model": {
  "nors": [
   {"id": "c1", "checked": true, "lines": {"length": [[47, 60], [73, 60]], "red": [[55, 60], [65, 60]], "width": [[60, 57.5], [60, 62.5]]}},
   {"id": "u1", "checked": true, "lines": {"length": [[127, 140], [153, 140]], "red": [[135, 140], [145, 140]], "width": [[140, 137.5], [140, 142.5]]}}
  ]
 },
 "coverage": {
  "missed": [[0, 0, 1024, 2048], [1024, 0, 2048, 2048]]
 },
 "excluded": [],
 "people": ["a@x.org"],
 "history": [
  {"session": "2026-12-01T10:00:00Z", "by": 0},
  [0, "run", {"algorithm": "fill", "version": {"site": "0.11208.202", "code": "abcdef01"}, "snapshot": "9c9ee12e"}],
  [2.1, "approve", {"id": "c1"}],
  [4.8, "add", {"id": "u1", "lines": {"length": [[127, 140], [153, 140]], "red": [[135, 140], [145, 140]], "width": [[140, 137.5], [140, 142.5]]}}],
  [9, "cover", {"task": "missed", "box": [0, 0, 1024, 2048]}]
 ],
 "snapshots": {"9c9ee12e": "eJzt…"}
}
```

| Key | What | Changes when |
|---|---|---|
| `format` | The envelope's version. A reader refuses to write a file of a major it does not know. | Never, for a given file |
| `study` | The study's id and its model's version, `<id>/<n>`. | A migration |
| `image` | What the file is about: `name`, `sha256`, `size` (`[W, H]` or `[W, H, slices]`), `um_per_px`, `z_step_um`, `drive_id`. A calibration not known is absent. | Calibration corrected |
| `model` | The study's content, and only it. The model's identity is `sha256(canonical(model))`. | An edit |
| `coverage` | Per task key, the boxes a person finished: `[x0, y0, x1, y1]`, or `[x0, y0, z0, x1, y1, z1]` in a stack. | A task step done |
| `excluded` | Areas left out of the analysis and the score: `{polygon, reason}`. | Rarely |
| `people` | Each author once; the history names them by index. | A new author |
| `history` | Plain, one line per action, appended. | Every edit: lines added at the end |
| `snapshots` | A run's output or a base, deflated, keyed by the first 8 hex of its SHA-256. Written once, never changed. | A run or a base |

What goes: `created` and `tagger` (the last session's start, author and last action say both; a file with no history
keeps `origin: {by, at, note}`), `accepted`, the history's `replay` and its `open` action, the sessions' `parent`
hashes (a history that only appends is checked by comparing lines), and both deny-lists.

**The history.** A session header line, then `[seconds since the session began, type, fields]` per action. The
study's action types and fields are its own; three are the shell's: `run`, `base` and `cover`. `cover` replaces each
study's `check-area`, `none-missed`, `missed-checked` and `area-done`, so the shell can answer "is this task done
everywhere" once, for every study and in Python. An action type a reader does not know is skipped with a reason and
kept.

**Snapshots.** A run's output is a model of the study's schema plus `hints`, the items the algorithm rejected, with no
field the model derives. A base is a model. Both are immutable, so the one opaque line each adds never appears in a
later diff.

**The writer.** One function in the shell writes every file, and one in the lab: the envelope's keys in the order
above, each item and each action on one line, coordinates rounded as the study declares, a newline at the end. Saving
a file nobody changed writes the same bytes.

**The same synthetic file under this proposal** **[measured, same caveats]**:

| Part | Today | Proposed |
|---|---|---|
| The model | 71,133 (4,787 lines) | 24,435 (147 lines: one per NoR, places at 0.01 px) |
| The run's output | 77,436 deflated | 20,676 deflated (rounded, nothing derived) |
| 139 actions | 1,808 deflated | 5,590 plain |
| The file | 150,751 | about 51,000 |

The actions grow threefold by being readable. They are a tenth of the file, and the part a person most wants to read.

## 3. Hard rules for a study's schema

Each is checkable, by the schema or by `web-tests/test_study_models.py`.

1. **The schema describes `model` and nothing else.** No envelope key appears in it; it may `$ref` the shell's
   definitions of `point`, `segment`, `box` and `polygon`.
2. **Geometry is in image pixels, depth in slices.** Physical units are computed at read time from `image`. A
   corrected calibration then changes one line.
3. **Every item has an `id`: a string, stable across saves, never reused, never renumbered.** `<letter><number>`, the
   letter saying who made it (`u` a person, any other the algorithm). Where an item can be deleted, the model keeps
   the next number per letter.
4. **Items are written in id order.** The order a person reads them in (shelf by shelf, top to bottom) is computed.
5. **Nothing derived is stored.** Not a text joined from its fields, a point that is the middle of a line, a length
   beside its segment, or a size the image block has.
6. **A person's approval of an item is `checked`, a required boolean.** Undecided is `false`; a person's no removes
   the item and stays in the history.
7. **Where a person looked is `coverage`, never a field of the model.**
8. **Unknown is absent.** No null, zero or empty string stands for "not measured".
9. **Numbers are rounded as the schema declares** (`multipleOf`), in `document`, before the model is hashed.
10. **An item keeps the keys this version does not know.** `load` carries them and `document` writes them back.
11. **No `additionalProperties: false`** on an item or the model.
12. **A change that only adds an optional field keeps the version.** Anything else raises `<id>/<n>` and comes with a
    migration, a pure function from the document of `n - 1`, with a stored file of `n - 1` as its test.
13. **An action's fields name items by `id` and hold the least that says what happened.**

Against today: Vascular breaks 2 and 3, Shelves 4, 5 and 11, NoR 5, all four 7 and 10.

## 4. Guidelines for a future study's format

For calls the rules do not settle.

- **Start from the smallest thing a person would point at.** That is an item. If two kinds of item reference each
  other (nodes and edges), each gets its own list and references go by id.
- **One fact, one place.** Before adding a field ask what else must change when it does. If anything, store the
  source and derive the rest.
- **Ask whether it belongs to the image, the model, the work or the history.** A fact about the acquisition is
  `image`; what is there is `model`; how far a person got is `coverage`; what was once thought is `history`.
- **Prefer a list of flat objects to nesting,** and a short key to a long one only where it repeats per item
  (`x`, `y`, `r`), never at the top.
- **A closed vocabulary is an `enum`; an open one is a string.** Adding to an enum is a version change, so close a
  vocabulary only when a reader must act on every value.
- **Choose the precision from what the measurement supports,** not from the float: 0.01 px for a place a person
  dragged, more only with evidence.
- **Before taking a new top-level idea into a study's model, ask whether a second study would want it.** If so, it is
  the envelope's, proposed to the owner as such.
- **Write the example in the schema first and read it as a diff:** approve one item, add one, delete one, correct the
  calibration. Each should touch the lines it names and no others.
- **Keep the algorithm's doubts out.** Scores, confidences and near misses are a run's `hints`.

## 5. The owner's calls

None of these is decided.

1. **Plain history** against the deflated blob: readable and diffable, at about 40 bytes an action in place of 13.
2. **Snapshots in the file** against a sidecar per run in the `Runs` folder (a smaller file, but one more read to undo
   back to the run, which is a new network call).
3. **`model` as its own key** against today's flat top level.
4. **Vascular in pixels** (`vessel-model/4`), which rewrites every stored coordinate once.
5. **Dropping `created` and `tagger`** where a history says both.
6. **Migrating the stored files once** against reading every old format for ever. Each study's `load` and `scorer.py`
   carry the old formats today, twice.
7. **Emails in the clear** in `people`. `tagger` is in the clear today; the history's authors are only obscured by the
   deflate.
