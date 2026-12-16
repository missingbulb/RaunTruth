# The model file: one envelope, plain history, git-ready

Approved by the owner on 2026-12-08 and being built in phases; a part is a requirement once it is in
[`dev/requirements/requirements.md`](../../../dev/requirements/requirements.md).

| Phase | What | State |
|---|---|---|
| 1 | The shell: the envelope, the plain history with its snapshots, the one writer; the lab reads it | Built (`req/shell/extractions/file`, `req/shell/ground-truth/history-file`). Each study's model inside it is still its own of before |
| 2a | The shell's actions by position and its standard `approve` and `checked`, the work handed with a stored model (`req/shell/ground-truth/history-file`, `req/shell/study/model-schema`); Shelves on them: `shelves/2`, numeric ids, its six stored files migrated, to be uploaded by the owner | Built |
| 2b | Vascular: the model of part 2 on the same actions, `vascular/4` (`req/vascular/model/graph`); an action kept as its study records it (`req/shell/ground-truth/history-file`); its four stored files migrated, to be uploaded by the owner | Built; as built, below |
| 3 | NoR: `nodes`, the line and its rectangle, `nor/2` (`req/nor/model/nodes`); its scorer compares a model with a model, the tasks done read from the history (`req/lab/gt-tasks-done`); Microglia as it was | Built; as built, below |

The files stored in Drive were written anew outside the page, once the page that reads them was released, and the
owner put them in place. On 2026-12-13 every model file in every study's store was read as the envelope with a plain
history, and the page and the lab stopped reading the files and histories of before, and the tool that wrote them
anew was removed (`req/shell/extractions/file`, `req/shell/ground-truth/history-file`).

The stored file of part 2, 287 KB before, is 120 KB as phase 2b writes it: 38 KB of model, 40 KB of history (951
lines), 22 KB of the run's snapshot, the rest the lines' own indentation; part 2 guessed about 90 KB without the
snapshot measured.

**Phase 3 as built**, where it parts from part 2 below:

- The page's controls are the same, three lines a person drags, so the page keeps its own ids (`c…`, `u…`) and lines
  while a session lasts and says numbers and shapes to the file and the history (`recorded`).
- A freely drawn set of lines has no exact rectangle: the shape keeps the red line's middle and length and the width
  line's length, laid along the length line; where the width line stood is not kept.
- A move is recorded as the node's whole new shape, with the line dragged beside it (`line`); a reset as the id alone.
- A candidate the filters failed and a person approved takes its run number, so it stands in the list by number, not
  at the end.
- Every node a model lists is scored as a NoR; before, one nobody approved was left out of the expected set
  (`studies/nor/docs/scoring.md` lists the four ways the scoring moved). No NoR score was on record to re-measure.
- No NoR file was in the store; the migration was tested on files made in its test.

**Phase 2b as built** **[measured]**, where it parts from part 2 below:

- A width is recorded one action an answer, `[seconds, "width", [[point, px], [point, px, how], …]]`, since one answer
  on the card sets every point of its vessel together and Undo takes it back whole; `how` is left out where it is
  `measured`, and a can't tell is `[point, null, "unclear"]`.
- Vessels accepted together are one `approve` of the list of their segments' ids; a junction found right is an
  `approve` of its point's id. A vessel declined is `decline`, a verdict taken back `undecide`.
- The run's snapshot is the algorithm's output as it was, `vessel-model/2`; the model form of it is made on reading.
- A file with no history keeps the work done on it beside its base's model, not as actions: an area done, replayed as
  an action, would accept again every vessel its box holds, which the file does not say.
- The Summary's 27 numbers of the four stored files, each read by the page of before and its migrated file by the
  page of now: every count the same; unrounded, 18 or 19 of the 27 move, the largest by 0.0094 % (the shortest branch's
  length), the step's doing alone. One number reads otherwise in the box, in one file: a mean branch length of
  53.444978 µm is 53.445002, shown as 53.44 before and 53.45 now.
- The scorer reads a vessel from the graph, from a tip or a junction to the next through its points, where it read an
  edge as its file cut it: two edges meeting at a point no third joins are now one curve. On the stored file with a
  history, its run (v5) scored against it: precision 0.87124 before and 0.87050 now, recall 0.81773 and 0.81683, the
  truth's length 9,864.8 µm and 9,868.4; the migrated file scores as the stored one does, to every digit. The metrics
  recorded before this phase (`studies/vascular/web/algorithm_metrics.json`) are of the reading of before and were not
  measured again here.
- The stored file with a history holds one vessel (two links) as accepted that its own history does not accept, under
  the page of before this phase too; its migrated file says what its history says, the model being the same.

The owner's goals, set on 2026-12-08:
less storage, forward compatibility, easy reads and writes of the generic fields, human readability, one change
touching one part of the file, and a file that diffs well.

Part 1 says what the files are today, read in the repo on 2026-12-08 **[repo]**. Part 2 is the proposed common
schema, part 3 the hard rules for a study's schema, part 4 the guidelines for a future study's format, part 5 the
calls that are the owner's.

## 1. Today

### The file

One JSON file per image, `<stem>__<sha8>.json` in the study's extractions folder, written with
`JSON.stringify(doc, null, 1)` (`web/models/truth_folders.js`). The same format serves an algorithm's output, ground truth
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

The shell's keys have no schema. They are a deny-list, `SHELL_KEYS` in `web/models/truth_actions.js`, and prose in the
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

As the owner set it on 2026-12-08, over two rounds. One envelope, the shell's:

```json
{
 "format": "rauntruth-model/2",
 "study": "vascular/4",
 "image": {"name": "cd31_frontal_x20_r_1_slices1-12.tif", "sha256": "cd07…48a8", "size": [1200, 1200, 12], "um_per_px": 0.55, "z_step_um": 1, "drive_id": "1wNx…"},
 "model": {
  "nodes": [
   [3, 521.5, 1.5, 5, 42.7],
   [440, 516.4, 2.3, 8.5, 3.8]
  ],
  "links": [
   [3, 440],
   [440, 441, 0.8]
  ]
 },
 "history": [
  ["2026-12-02T15:18:19Z", "a@x.org"],
  [0, "run", "v5", {"z_step": 1}, {"site": "0.11201.194", "code": "c1b8a372"}, "5f0c2a91"],
  [60, "draw", [99.4, 114.4, -0.5], 463],
  [2, "move", 1000000, 104.7, 111.3, 1.9],
  [1, "width", 1000003, 8.2],
  [8, "approve", 463],
  [4, "checked", "missed", 0, 0, 0, 300, 300, 11]
 ],
 "snapshots": {"5f0c2a91": "eJzt…"}
}
```

| Key | What | Changes when |
|---|---|---|
| `format` | The envelope's version. A reader refuses to write a file of a major it does not know. | Never, for a given file |
| `study` | The study's id and its model's version, `<id>/<n>`. | A migration |
| `image` | What the file is about: `name`, `sha256`, `size` (`[W, H]` or `[W, H, slices]`), `um_per_px`, `z_step_um`, `drive_id`. A calibration not known is absent. | Calibration corrected |
| `model` | What is there, and nothing about how anyone came to say so. Its identity is `sha256(canonical(model))`. | An edit |
| `history` | Plain, one line per action, appended. Everything a person did. | Every edit: lines added at the end |
| `snapshots` | A run's output or a base, deflated, keyed by the first 8 hex of its SHA-256. Written once, never changed. | A run or a base |

**The model holds only the model.** Not its source (the algorithm, its repairs, its score: those are the run's, in the
history's `run` line and its snapshot), and not the ground-truth work: that a person approved an item, checked an
area, or set a value is history. A model carries nothing of the algorithm's doubt: its probability per item is a hint,
in the run's snapshot beside the model (changed on 2026-12-15, `docs/future-directions/model-hints/README.md`).

What goes from today's files: `created`, `tagger`, `accepted`, `base`, `checked` on every item, `checked_areas`,
`none_missed`, `reviewed_regions`, `checked_junctions`, the history's `replay`, its `open` action, its `people` table
and its sessions' `parent` hashes, and both deny-lists.

**The history.**

- A session line, `[when it began, who]`: the only absolute time, and the only place an author is named.
- An action is a tuple, `[seconds since the line before, type, …]`, the seconds a whole number.
- Three types are the shell's, the same in every study:
  - `run`: `[dt, "run", algorithm, params, version, snapshot]`.
  - `approve` (and `unapprove`): `[dt, "approve", id]`, a person saying this item is right.
  - `checked` (and `unchecked`): `[dt, "checked", kind, box…]`, a person saying they looked through this area for
    that kind of omission or error. The box is `x0, y0, x1, y1`, or `x0, y0, z0, x1, y1, z1` in a stack. Shelves' "no
    book missed" is a `checked` of the whole photo for `missed`.
- The rest are the study's. Its common actions are tuples with their columns named in its schema; a rare one may keep
  an object.
- An action type a reader does not know is skipped with a reason and kept. Actions are not collapsed.

Whether every ground-truth task is done is read from the history by one function of the shell, written once for the
page and once for the lab: the items approved, and the boxes checked per kind. A scorer compares a model with a model
and reads nothing else (the owner, 2026-12-08), as `req/shell/study/scorer` already says. What goes is the partial
truth the four scorers score today: an item the truth leaves unchecked counted neither way, and only what lies in the
checked areas counted. A truth is the whole model; the done-tasks assessment says whether it is ready to be one.

**Snapshots.** A run's output is `{model, hints}`: a model of the study's schema, every item the algorithm emitted, and
beside it each item's `probability` and `reason`, by its id (changed on 2026-12-15). A base
is a model. Both are immutable, so the one opaque line each adds never appears in a later diff.

**The writer.** One function in the shell writes every file, and one in the lab: the envelope's keys in the order
above, each item and each action on one line, a newline at the end. Saving a file nobody changed writes the same
bytes.

**Numbers.** A value is rounded where it is made (the algorithm's output, the action as it is recorded), to the
nearest step, never cut: `0.59999999` is `0.6`. The step is the study's, declared in its schema: 0.1 pixel for NoR,
which has no stored ground truth; 0.001 pixel for Vascular, the step that keeps the stored files' summary numbers,
measured below. A step per study is the owner's call (2026-12-08).
Time is to the second. What describes the image is not the model's to round (the owner's call, 2026-12-08: "Model
number should be rounded. Original image numbers should keep the original precision."): the stack's calibration
`0.5500002475001113`, which is the TIFF's rational `1000000/1818181`, is written as it is. The writer prints the
shortest decimal that reads back the same, and no trailing `.0`.

### The four studies' models

**NoR** (`nor/2`). The collection is `nodes`. A node is its whole-length line and its red rectangle, which is
parallel to that line and given by two opposite corners:

```json
"model": {"nodes": [
 [1, 47, 60, 73, 60, 55, 57.5, 65, 62.5]
]}
```

Columns: `id, x1, y1, x2, y2, rx1, ry1, rx2, ry2`. Length is the line's; the red length is the rectangle's extent
along the line, the width its extent across. Today a node is three free segments (`length`, `red`, `width`), and the finder
emits them so. The page's controls do not change (the owner, 2026-12-08): the same handles set the ground truth, and
what a drag of a red or width handle stores is the rectangle. The finder's output and the scorer read the new node.
The owner approved the picture of it that day. An id is a number; whether a person or the finder made the node is in the history.

**Microglia**: in flux; not designed here.

**Shelves** (`shelves/2`, built): objects, not tuples, as the text is most of a book. `W` and `H` (now the file's
`image.size`), `checked`, `none_missed`, `next`, `reader` and the model's own `format` go. A book's id is one more
than the largest the model has had: the finder's are 1, 2, …, and one a person adds comes after them. Where a book
was added on the photo alone before the finder answered, the finder's books are numbered after it. The books are
written in the model's own order, the finder's and then each added one, and the page derives the order along the
shelf where it shows it. An old `b3` is 3, and an old `u2` the second id after the finder's last. `turn` goes too
(the owner, 2026-12-08): a book's `corners` are listed clockwise from the one at the top left of its text as it reads,
so their order says the reading direction, and `regions` are shares of the book as it reads. The finder's and the
reader's output say a book the same way; Flip lists the corners from the opposite one. In the history a `read` still
says the `turn` it read the book at, and a `move-corners` gives four points whose order says nothing: the book keeps
the turn it had from the photo's top left.

```json
"model": {"books": [
 {"id": 1, "corners": [[100, 600], [100, 50], [160, 50], [160, 600]], "text": "Dune"},
 {"id": 2, "corners": [[170, 610], [170, 60], [230, 60], [230, 610]], "fields": {"title": "Dune Messiah", "author": "Frank Herbert"}}
]}
```

Open, for the owner: a book whose text is a title alone still writes `text` and no `fields`, never both. The scorer
reads that as "one box held every field", and a book with `fields` as "only the fields shown or filled are known";
writing `fields: {title}` for every book would change what those books are scored on, so it waits for a re-measure.

**Vascular** (`vascular/4`): a plain graph in pixels and slices. Every point is a node, `id, x, y, z, width`; a link
is `a, b` (a third value, the algorithm's confidence written before 2026-12-15, is read as nothing). A vessel's curve runs through its chain of
nodes. Junctions, tips, branch segments, calibre and length are computed from the graph and `image`. `state`,
`proposed`, `segment_ids`, `vessel`, the width's `how` and `on`, `r` beside `width`, `_about`, `status`, `algorithm`,
`repairs`, `score` and `unchecked` go.

### Measured on the real Vascular file

The file of "A real file" below, in the proposed form **[measured]**:

| Part | As stored | Proposed |
|---|---|---|
| Nodes and edges | 217,827 bytes, 14,427 lines | 876 nodes 23,567 + 833 links 9,992 = 33,559 bytes, 1,709 lines |
| 949 actions | 118,677 plain | 43,804 as tuples (1,569 lines: a `width` line per point) |
| The file | 287,307 | about 90,000, the run's snapshot not re-measured |

**The summary numbers** **[measured]**. The four Vascular files on Drive, each read by the page's own model code,
written as the graph, read back, and summarized both times by the Summary box's `summarize` (27 numbers), on
2026-12-08 with a throwaway Node script, not kept.

| Step of the graph's numbers | Numbers that move, of 27 | Largest move in any file |
|---|---|---|
| None (the graph form alone) | 6 to 9, in the 14th digit | 6e-14 % |
| 0.001 px | 18 or 19 | 0.009 % (the shortest branch's length) |
| 0.01 px | 18 or 19 | 0.07 % |
| 0.1 px | 18 or 19 | 2.2 % (the shortest branch), 0.4 % on a median diameter |

So dropping `vessel`, `flow`, `state`, `proposed` and the edges, and keeping one width per node, changes nothing: the
summary already reads the graph. The step is what moves numbers, because the stored places are hundredths of a
micrometre and a pixel is 0.55 of one. Bytes of the 876 nodes: 23,567 at 0.1 px, 27,140 at 0.01; 0.001 not measured.

### Earlier measurements

**The synthetic NoR file under the first proposal** **[measured, same caveats]**:

| Part | Today | Proposed |
|---|---|---|
| The model | 71,133 (4,787 lines) | 24,435 (147 lines: one per NoR, places at 0.01 px) |
| The run's output | 77,436 deflated | 20,676 deflated (rounded, nothing derived) |
| 139 actions | 1,808 deflated | 5,590 plain |
| The file | 150,751 | about 51,000 |

The actions grow threefold by being readable. In this synthetic file they are a tenth of the file; in the one real
file measured below they are the larger part.

**A real file** **[measured]**: Vascular's one locked model on Drive (`cd31_frontal_x20_r_1_slices1-12`, saved
2026-12-02 as `vessel-model/2`, 286 nodes, 240 edges, 644 via points, 949 actions by one author in one sitting), read
on 2026-12-08.

| Part | As stored | Proposed |
|---|---|---|
| The file | 287,307 bytes, 15,106 lines | about 190,000, or about 95,000 with the tuples below |
| Nodes and edges | 217,827 (14,427 lines) | 92,445 one item per line (495 lines); 52,533 with points as tuples |
| The run's output | 21,964 deflated | the same, immutable |
| 949 actions | 36,504 deflated with the run; 23,184 once rounded | 102,610 plain and rounded; about 108 bytes an action |

What the real file corrects in the synthetic one: the run's output is a third of this history, not 95%; a person
drew, moved and measured for an hour and a half, and those actions carry places. `set-width` is 57% of the action
bytes (326 actions, 180 bytes each), `move-node` 20%. The plain history costs about 80 KB here over the deflated one.
One file, one study, one tagger: an order of
magnitude.


## 3. Hard rules for a study's schema

Each is checkable, by the schema or by `web-tests/test_study_models.py`.

1. **The schema describes `model` and nothing else.** No envelope key appears in it.
2. **The model holds what is there.** Nothing of where it came from, who approved it, what was checked, or how a value
   was set, and no confidence: the algorithm's probability per item is a hint in the run's snapshot (changed on
   2026-12-15, `docs/future-directions/model-hints/README.md`).
3. **Geometry is in image pixels, depth in slices.** Physical units are computed at read time from `image`.
4. **A common item is a tuple, one per line, its columns named in the schema** (`prefixItems`). An item that is
   mostly text stays an object.
5. **Every item has an `id`, a whole number, stable, never reused, never renumbered: one more than the largest the
   model has had.** No ranges and no prefixes. An id is an identifier, not an index: deleting 2 leaves 3 as 3. The
   algorithm runs once, on a clean model; where a person's items came first (added on the empty model, or while the
   run was under way), the run's items are numbered after them.
6. **An item keeps its place; a new one is appended; nothing is moved or renumbered.** A deleted item's line goes, and
   no other line changes. Items are not ordered by id.
7. **Nothing derived is stored.**
8. **Unknown is absent** in an object; a tuple's column that can be unknown is its last, left off.
9. **Numbers are rounded where they are made,** to the schema's step, to the nearest.
10. **A common action is a tuple, its columns named in the schema, naming items by `id`.**
11. **A person's approval is the shell's `approve`; an area looked through is the shell's `checked` with a kind the
    schema lists.** A study defines no action of its own for either.
12. **A change that only adds a trailing optional column or an optional key keeps the version.** Anything else raises
    `<id>/<n>` and comes with a migration, a pure function from the document of `n - 1`, tested on a stored file.

## 4. Guidelines for a future study's format

- **Start from the smallest thing a person would point at.** That is an item. Where items connect, prefer the plain
  graph: points, and pairs of points.
- **Ask whether a fact is about the image, about what is there, or about what someone did.** `image`, `model`,
  `history`. If removing every person from the story leaves the fact true, it is the model's.
- **One fact, one place.** Before adding a column ask what else must change when it does.
- **Describe a shape by the fewest points that fix it,** and let a constraint (parallel, closed, clockwise) be part of
  the description, not something a reader checks.
- **Choose the step from what the measurement supports,** not from the float.
- **Name a GT task by what the person did:** approved this, checked here for that.
- **Keep time and authorship out of actions.** A session says who and when; an action says how many seconds later.
- **Write the example first and read it as a diff:** approve one item, add one, delete one, correct the calibration.

## 5. The owner's calls

Made on 2026-12-08:

1. Plain history; the run's output as a snapshot in the file; `model` as its own key; `created` and `tagger` dropped.
2. Coordinates in pixels.
3. Tuples for common items and common actions; not for Shelves' books. Actions are not collapsed.
4. Ground-truth work is history, never the model: approvals, areas checked, who set a width and when.
5. An action's time is whole seconds after the one before; a session's start is the only absolute time.
6. NoR: `nodes`, numeric ids, a line and a parallel red rectangle. Vascular: nodes and links, no `confidence` (changed
   on 2026-12-15: the algorithm's probability is a hint, `docs/future-directions/model-hints/README.md`).
7. The stored files are migrated once, by Claude: 4 of Vascular and 6 of Shelves on Drive, read on 2026-12-08, all
   in formats before the schema. NoR has none there.

8. A scorer matches a model to a model; approvals serve only "were all GT tasks done".
9. `vessel` and `flow` go, as the summary numbers do not move without them. The page's reset of a width to the
   estimate is removed.
10. Claude makes the migrated files; the owner uploads them.

11. **A rounding step per study:** 0.001 pixel for Vascular, 0.1 pixel for NoR.
12. **Ids are plain numbers in every study, Shelves included,** in the file and in the history; identifiers, never
    indexes, so never renumbered; no range apart for a person's, as the algorithm runs only at the start of work on a
    clean model (hard rule 5).
13. **Items are not ordered by id and lines are never shuffled:** an item keeps its place in the list, a new one goes
    at the end, a deleted one's line goes (hard rule 6).
14. **Shelves keeps no `turn`:** the order of a book's `corners` carries the reading direction, clockwise from the
    one at the text's top left.

## 6. Pixels or real-world units: what others do

Read on 2026-12-08. **[web]** marks what a source confirmed that day; **[memory]** what was not looked up.

| Format or tool | Stores | Calibration |
|---|---|---|
| QuPath GeoJSON export **[web]** | Pixels of the full-resolution image, origin top left | In the image; a reader converts |
| OME-NGFF / OME-Zarr **[web]** | The array's own index space | `coordinateTransformations`: a `scale` to physical, kept beside the data |
| napari layers **[web]** | Data coordinates | The layer's `scale`, `translate`, `affine` map them to world |
| Neuroglancer precomputed skeletons **[web]** | An arbitrary "stored model" space | A `transform` to nanometres; a radius is in stored units, so the scaling must be uniform |
| DICOM SR **[web]** | Both: `SCOORD` in one image's pixels, `SCOORD3D` in millimetres of a frame of reference | The image's spacing and position |
| SWC neuron morphology **[web]** | Micrometres, radius too | None: the file stands without its image |
| ImageJ ROI, COCO, OME-XML ROI **[memory]** | Pixels | In the image's metadata |
| GIS: vector layers against rasters **[memory]** | Vectors in world coordinates; a raster in pixels with a geotransform | The raster's transform |

The pattern: **an annotation of one image is stored in that image's pixels, with the scale beside it; an object meant
to stand without its image, or to be laid over other acquisitions, is stored in physical units.** The newer formats
(NGFF, Neuroglancer, napari) do the first and carry the transform, so a reader gets either.

Why pixels, as their authors give it: the marks stay exactly on the raster they were drawn on; a calibration is
metadata that is sometimes wrong or missing and is corrected without touching the marks; anisotropy (a z-step unlike
the pixel size) is a scale, not a property of every point. Why physical units: a file that leaves its image (SWC in a
morphology database, a DICOM structure laid over a second scan) must mean the same without it.

Here: a model is always of one image, by its SHA-256, and travels with `image` in the same file. Vascular's z is
already in slices because `z_step_um` can be unknown, so its points are µm across and slices in depth today, two
systems in one point. Its stored `um_per_px` is `0.5500002475001113`, read from the stack, and a z-step is set by the
owner in Study Setup: both are the kind of fact that gets corrected. Recommendation: pixels and slices in the file,
`image.um_per_px` and `image.z_step_um` as the transform, and a study that wants a standalone physical file (an SWC
of the vessels, in µm) offers it as a download table, computed. The caveat Neuroglancer names applies: a radius in
pixels is an in-plane radius.

Sources: [QuPath, exporting annotations](https://qupath.readthedocs.io/en/0.6/docs/advanced/exporting_annotations.html),
[OME-NGFF coordinate transformations](https://ngff.openmicroscopy.org/specifications/dev/schemas/coordinate_transformations.html),
[napari Layer](https://napari.github.io/api/napari.layers.Layer.html),
[Neuroglancer skeleton format](https://neuroglancer-docs.web.app/datasource/precomputed/skeleton.html),
[DICOM PS3.3 C.18.9](https://dicom.nema.org/medical/dicom/current/output/chtml/part03/sect_C.18.9.html),
[SWC specification](https://swc-specification.readthedocs.io/en/latest/swc.html).
