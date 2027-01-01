# A study's page code: its layers and their render cost

## The layers in one picture

A study's page code (`studies/<id>/web/`, the test study's `web-tests/studies/teststudy/web/`) in three layers, and
the shell between them (`req/shell/study/layers`, `req/shell/study/watched`):

```
                 a click, a key, a drag
                          |
   +----------------------v------------------------+
   |  PARTS   one folder per slot of the page      |   draw their own corner of the page,
   |  model-view-layer   model-edit-layer          |   listen to the person there
   |  ground-truth-tasks summary-box  context-menu |
   +------+--------------------------------^-------+
          |  gt.act(action)                |  watch(name, select, draw)
          |  watched.set({selected: ...})  |  "tell me when THIS changed"
   +------v--------------------------------+-------+
   |  SHELL   the action log (undo, redo, save)    |   one frozen snapshot per event:
   |          the watched state                    |   { model, shown, ui, study, page }
   +------+----------------------------------------+
          |  run(model, action) -> new model       selectors(model) -> numbers, lists
   +------v----------------------------------------+
   |  MODEL   studies/<id>/web/model/              |   plain calculation: no page, no shell,
   |          actions, run, selectors              |   no clock, no network
   +-----------------------------------------------+

   services/ (engines, downloads)  <-- only the study's page module (studies/<id>/web/<id>.js) starts them
```

A study with `"page": false` in its `study.json` has no page module and no parts on the page: its `web/logic.js` draws
the layers over the image and its panels' modules draw the rest, all in the sandbox.

1. **The model changes in one way only**: a part calls `gt.act(action)`; the model layer's `run` returns a new
   model; the shell's log keeps it. Nothing ever edits a model in place. In a study with a `web/logic.js`, `run` runs in
   the sandbox, so `gt.act` answers with a promise: await it before reading what it made.
2. **What is on screen but not in the model** (selected, hover, task step, area, a drag's preview, and the keys a
   study declares) lives in the shell's watched state, written with `watched.set({...})`. Who may write each key is one
   table, `web/study/view_writers.js`; a write from the sandbox is seen once the page took it, never at once.
3. **A control learns of a change by watching**: it names what it shows (`select`) and how to show it (`draw`). The
   shell calls `draw` once, at the end of the event, and only if what was selected really changed. In the sandbox a
   part sees only the keys its module's `watches` lists; reading another throws.
4. **Parts do not call each other and do not share variables.** A part imports only its own folder and `model/`.
   `shared` is frozen: constants only.
5. **`model/` imports only `model/`** and touches no page, timer or network. That is what lets it be tested and
   timed without a browser.
6. **`services/` is started by the page module or the logic only**, the only study files that may listen to the log
   directly (`gt.on`).
7. **A drag shows a preview** of the model it would make: only the dragged item and its layer follow the pointer; the Summary and the task
   counts change on drop.
8. **A new study file goes in exactly one of**: a part folder, `model/`, `services/`, or a data folder holding no
   scripts. A check refuses anything else, and refuses an import that crosses these lines.
9. **What a study waits for is counted**: a promise nothing awaits (a digest, a decoded picture, a kept file, a
   worker's answer) goes through `shell.work.during(promise, "what it is")`, or `shell.work.counting` for a function
   called over and over. Uncounted, it lands after the page has said it is at rest, on whatever the person or a test
   does next. Any page test fails on one at its next rest, naming the line.

Every study's page module declares `export const viewState = {...}`, its own keys and their first values (`{}` where it
keeps none); the shell refuses a study whose page module declares none, with a warning, and opens it with no page code
of its own. Its page module and parts receive the shell narrowed: `shell.state` read-only, `shared` frozen, and for a
part no `gt.on`. Nothing acts without a model: the shell does not make one on a first action, and a study's add or menu
with no model does nothing.

## Drawing over the image from the logic

A logic in the sandbox draws no element itself: it says what a layer holds, and the shell checks that against a list and
draws it (`req/shell/study/sandbox/drawings`). In its `mount(shell)`:

- `shell.layer(name, kind)`, made once (at most 40), a layer of kind `"tools"`, `"model"` or `"edit"`. Each call says all of it:
  `.items([{ id, svg }])` elements by id, `svg` one element whose `data-id` is that id (only what changed is sent, so
  prefer it); `.svg(text)` a drawing with no ids; `.mask({ w, h, bytes, palette: [{ colour: "#rrggbb", alpha }] })` a
  picture of the image's own size, byte `k` the `k`-th of the palette, or `null`.
- `shell.svg(tag, attrs, inside)` writes an element as text and `shell.said(words)` escapes words in one. Write every
  value through them. An element, attribute or value not on the list has the whole drawing refused.
- A shape with no fill is under the pointer on its line alone; `"pointer-events": "all"` makes its inside pick too. A
  group with `"data-fixed": "x y"` keeps its size on the screen about that point.
- `shell.answers("picked", ({ id, open }) => …)` a click, or a double one, on the element of that `id`, `null` for
  nothing; the mark round what is hovered and what is `ui.selected` is the shell's.
- `shell.menu(({ id, at }) => items)` the right-click menu, `{ label, run }`, `{ label, why }` or `{ note }` each.
- `shell.answers("truth.show", ({ doc }) => ({ says }))` and `"truth.drop"`: an Analysis File shown read-only, and no more.
- `const g = shell.gesture(name, begin, { cancelled })`, made once, is a gesture over the image, in 2D and in 3D
  (`req/shell/study/sandbox/gestures`; the types are in `web/sandbox/inside/gestures.js`). `g.takes({ on, shape, … })`
  says which presses are it from now on, `null` for none: `on` a list of layers whose elements are its handles,
  `"image"` or `"bare"`; `shape` `"drag"`, `"stroke"` or `"click"`. `begin({ id, at, from, over, path })` answers
  `{ move(now), end(now) }`: `move` answers the model it would make, built from the model `begin` saw, and `end` the GT
  action, or `null`. Never listen for a pointer, and never write `ui.preview`, in a logic.
- `export const on3d = false` where the logic draws over no stack in 3D, whose stacks then open in 2D; and
  `shell.stack.watch((what) => …)` tells of `"image"`, `"depth"` and `"spacing"` (`shell.stack.now.spacing`).
- Watch `page.looks` for the colours and widths to draw in, `{ [key]: { colour, width } }`, and, with
  `export const zooms = [4, 8]`, `page.zoomed`, `{ past, zoom }`, which changes only as the zoom crosses one of them;
  `zooms3d` and `page.zoomed3d` are the same of the 3D view, in times the whole stack, `null` while it is not on show.

## The watched state in brief

`shell.watched` (`web/study/watched_state.js`; `req/shell/study/watched`):

- `get()` the snapshot `{ model, shown, why, action, ui, study, page }`: `shown` is the model as a drag previews it,
  `ui` the shell's keys (`selected`, `hover`, `task`, `area`, `preview`, `tagging`, `areas`, `mask`, `zoom`), `study`
  the keys the page module declared.
- `set(patch)` writes view-state keys; one nobody declared, or one the writer may not write, throws.
- `watch(name, select, draw, { same })` draws once at the end of the event, when `select(snapshot)` is no longer
  `same` as last time (`shallow` for an object of several values).
- `watchEach(name, list, idOf, { enter, update, exit, done })` draws a list item by item: only what entered, changed
  or left.
- `memo(fn)` caches a selector on its arguments; `flush()` draws now, for code that must measure or focus what a draw
  made in the same function.
- `stats` counts every draw by watch name, which the tests read.

## Where a new study's code goes

| it is | it goes in | it may import |
|---|---|---|
| the study's lifecycle: opening, running its algorithm, results; `viewState`; the only `gt.on` | `web/<id>.js` | everything below |
| the study's logic in the sandbox: `truth`, `viewState`, `watches`, what a run of its algorithm starts with and answers; `gt.on` too | `web/logic.js`, with `"logic": true` in `study.json` | `model/`, `web/services/` |
| a corner of the page it draws and listens to | `web/<part>/` (`model-view-layer`, `model-edit-layer`, `ground-truth-tasks`, `context-menu`, `summary-box`) | its own folder, `model/` |
| the tasks or the summary in a frame of its own (`"panels"` in `study.json`): `watches`, `mount(shell)`, its markup beside it | `web/ground-truth-tasks/tasks.js`, `web/summary-box/summary.js` | its own folder, `model/` |
| its own way to find an image, in the Open Image dialog (`"panels"`'s `browser`): `mount(shell)`, its markup beside it | `web/image-browser/browser.js` | its own folder, `model/` |
| actions, `run`, what is computed from a model | `web/model/` (`gt_actions.js` among it) | `model/` |
| an engine, a worker, a download, storage | `web/services/` | its own folder, `model/` |
| data, no script | any other folder | - |

A walk's Back, Skip and options' cogwheel are the page's, on the open task's row: the tasks' panel says what the step at
hand offers and hears the presses, and draws only the options themselves.

```js
shell.tasks.tools({ back: false, skip: true, options: { open: false, title: "Card options" } },
  { back() {}, skip() {}, options(open) {} });
```

`true` can be pressed, `false` cannot, one left out is not there, `null` takes them all away. `options(open)` asks: the
panel shows or hides its options, then says the tools again with `open` as it is. Options that are a few
choices are said as `options: { title, menu: [{ key, label }] }`: the page opens the menu and `option(key)` hears the
choice. Back's and Skip's keys are actions in `study.json`
whose `control` is `#task-back` or `#task-skip`.

The `study-layers-apart` check refuses a file or an import outside this table. Its list of allowed crossings,
`.claudinite/local/packs/nor-finder/study-layer-crossings.txt`, is empty and only ever shrinks.

## What a study gives the tests of every study

`web-tests/test_every_study_*.py` ask every study, by its id alone, what must hold of any of them
(`req/checks/every-study`): its algorithm's versions, its GT actions, its page. A study is held to them by
existing; it adds data, not tests:

- the module `states.json` names under `samples`: the drawn image its algorithm finds something in.
- `web-tests/actions.json`: an answer and a list of the study's own GT actions, every kind of them at least once.

A test of its own is for what only it does: its scorer, what a verdict means, its numbers, its drawing. What
another study would
have to test too goes into the tests of every study.

A test of its own that checks a place, a length or a width allows what the study's rounding can move it, written as
that rounding: a line kept to tenths of a pixel has its ends up to `Math.SQRT2 * 0.1` off, by where a drag ends.

## Rendering cost: the baselines and how they move

Each study's page is held to counts of what its actions redraw (`req/checks/render-cost`):
`web-tests/test_every_study_render_cost_page.py` plays the scenarios its `web-tests/render_cost.mjs` lists, on a
model of the
usual size and on one ten times larger, against its `web-tests/render_counts.json` (TestStudy's are
`web-tests/teststudy_render_cost.mjs` and
`web-tests/teststudy_render_counts.json`).
`web-tests/test_model_edit_cost.py` holds every study's GT actions to the `model_edit_counts.json` in that study's own `web-tests/` (the test study's is `web-tests/teststudy_model_edit_counts.json`). A count
above its baseline fails; a count below it passes and the run says `render cost improved`. A recording plays the
page three times and keeps each count's highest; a kind of count that differs between the plays (a frame's timing
decides whether two style changes share a recalculation) is named under `unsteady` and recorded, never compared, and
stays so until a person takes it out; no study's baseline has one now.

A baseline is rewritten only when asked. On a change that moves a count, record the study's counts and read the diff:

```
RENDER_COUNTS=update python3 -m pytest -q web-tests/test_every_study_render_cost_page.py -k <id>
```

```
MODEL_EDIT_COUNTS=update python3 -m pytest -q web-tests/test_model_edit_cost.py
```

The model-edit bench (`web-tests/model_edit_bench.mjs`) runs one GT action of each type on a frozen model 1, 10 and 40
times the usual size: `count` the items an action hands back as new objects (what the baseline holds), `time` their
medians in ms, never gated.

Each records from the run and fails, so the new file is read before the next run passes. Run it twice: the two
files may differ only in an `unsteady` kind's counts. A pull request that raises any count says why in its body; a scenario
whose count stays high by design says so in its `why` beside the count. `scales: true` on a scenario holds its
counts equal at both sizes, and is set by hand once the page earns it. Read a failure as `<scenario> <size>
<count>: now, above the recorded`; `mutations.<region>` names the part of the page that was rewritten.

Time and memory are never gated and never kept: the counts are the gate. To see them, on a change that claims or
fears a rendering cost, measure both sides on one machine and read the two prints side by side:

```
python3 web-tests/render_cost.py time
```

The watched state's own cost, apart from any drawing, on lists of 272 to 27,200 items: its counts are held by
`web-tests/test_watched_state_js.py`, and its times printed by

```
node web-tests/watched_state_bench.mjs time
```
