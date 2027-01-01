# A study's page code: its layers, what it is lent, and its render cost

## The layers in one picture

A study's page code (`studies/<id>/web/`, the test study's `web-tests/studies/teststudy/web/`) runs in the
page's sandbox alone: the logic in a worker, each panel in a frame, and messages between them and the page
(`req/shell/study/sandbox`, `req/shell/study/layers`, `req/shell/study/watched`):

```
   a click, a gesture, a key over the image      a click, a key in a panel
                 |                                          |
   +-------------v--------------+        +------------------v-------------------+
   |  LOGIC   web/logic.js      |        |  PANELS   ground-truth-tasks         |
   |  draws over the image,     |        |           summary-box  image-browser |
   |  runs the ground truth     |        |  draw their own corner               |
   +------+--------------^------+        +------+-----------------------^-------+
          |              |                      |                       |
          |  gt.act(action), watched.set({...}) |   watch(name, select, draw)
   +------v--------------+----------------------v-----------------------+-------+
   |  PAGE    the action log (undo, redo, save), the watched state, the image,  |
   |          the store, the sign-in, every control but the panels              |
   +----------------------------------------------------------------------------+

   MODEL     web/model/      plain calculation the logic and the panels import: actions, run, selectors
   SERVICES  web/services/   engines, which only the logic starts
```

1. **The model changes in one way only**: `shell.gt.act(action)`. The page has the logic's `truth.run` make the
   new model and keeps both in its log. Nothing ever edits a model in place. `gt.act` answers a promise, whether
   it was taken: await it before reading what it made.
2. **What is on screen but not in the model** (selected, hover, task step, area, a drag's preview, and the keys
   the logic declares in `viewState`) lives in the page's watched state, written with `watched.set({...})`. Who
   may write each key is one table, `web/study/view_writers.js`; a write is seen once the page took it, never at
   once.
3. **A control learns of a change by watching**: it names what it shows (`select`) and how to show it (`draw`).
   `draw` is called once, at the end of the event, and only if what was selected really changed. Each part sees
   only the keys its module's `watches` lists; reading another throws.
4. **The logic and the panels do not call each other and share no variable**: each runs apart. A panel imports only its
   own folder and `model/`.
5. **`model/` imports only `model/`** and touches no page, timer or network. That is what lets it be tested and
   timed without a browser.
6. **`services/` is started by the logic only**, the only file that may listen to the log directly (`gt.on`).
7. **A drag shows a preview** of the model it would make: only the dragged item and its layer follow the
   pointer; the Summary and the task counts change on drop.
8. **A new study file goes in exactly one of**: `logic.js`, a panel's folder, `model/`, `services/`, or a data
   folder holding no scripts. A check refuses anything else, and refuses an import that crosses these lines.
9. **What a study waits for is counted**: a promise nothing awaits (a digest, a decoded picture, a worker's
   answer) goes through `shell.work.during(promise)`. Uncounted, it lands after the page has said it is at rest,
   on whatever the person or a test does next. Any page test fails on one at its next rest.

Nothing acts without a model: the page does not make one on a first action, and a study's add or menu with no model does
nothing. A study of another version of the messages, or one that fails or stops answering, costs the user its own parts
alone; the page goes on.

## What a module exports

| export | whose | what it says |
|---|---|---|
| `mount(shell)` | each | called once, with what the page lends; the logic may answer its run's hooks from it, below |
| `watches` | each | the keys it may read, under its part: `{ runtime: [...] }` in the logic, `{ tasks: [...] }` |
| `truth` | the logic | its GT actions, `model/gt_actions.js` as it is |
| `viewState` | the logic | the study's own view-state keys, each at its first value |
| `on3d` | the logic | `false` where it draws over no stack in 3D, whose stacks then open in 2D |
| `zooms`, `zooms3d` | the logic | the zooms it draws otherwise from, heard in `page.zoomed` and `page.zoomed3d` |

The keys a part may watch:

- of the model: `model`; `shown`, the model as a drag previews it; `read`, one shown read-only; `result`, what a summary
  counts; `why` and `action`, which `gt.on` needs; `blank`, no run yet; `edits`, how many the log counts.
- `ui.` the page's own view state: `selected`, `hover`, `task`, `area`, `preview`, `tagging`, `areas`, `mask`,
  `zoom`; and `study.` the keys the logic declares.
- `page.`: `image` (its name and measures), `modelShown`, `imageView`, `flat`, `framed`, `analysis`; `looks`,
  the colours and widths to draw in, `{ [key]: { colour, width } }`; `toggles` and `choices` of the Model menu;
  `algorithm`, `{ key, title }`; `mask`, what the Summary counts; `zoomed`, `{ past, zoom }`, changing only as
  the zoom crosses one of `zooms`, and `zoomed3d`, the same of the 3D view in times the whole stack, `null`
  while it is not on show.

## What every part is lent

`shell` holds these in the logic and in the panels alike:

- `manifest`, the study's `study.json` as the page completed it; `role`; `signal`, aborted as the study leaves.
- `watched`, `gt` (`act`, `model()`, `on` for the logic), and `work.during`.
- `step(key, done)` a step of the study's `phases` done or not; `status(text)` the status bar's line;
  `busy(on, text)` the cover over the view while a step runs.
- `memory([{ name, what, size }])` what it holds of the image in memory now, for the Resources dialog.
- `areas.place(a)`, `areas.areaAt(fx, fy)`, `areas.box(a, W, H)` where the areas the ground truth is walked through lie.
- `answers(kind, fn)` what the page asks of it, by the message's kind (`web/sandbox/protocol.js`).

## Drawing over the image, from the logic

A logic draws no element itself: it says what a layer holds, and the page checks that against a list and
draws it (`req/shell/study/sandbox/drawings`). In its `mount(shell)`:

- `shell.layer(name, kind)`, made once (at most 40), a layer of kind `"tools"`, `"model"` or `"edit"`. Each call
  says all of it: `.items([{ id, svg }])` elements by id, `svg` one element whose `data-id` is that id (only
  what changed is sent, so prefer it); `.svg(text)` a drawing with no ids; `.mask({ w, h, bytes, palette: [{
  colour: "#rrggbb", alpha }] })` a picture of the image's own size, byte `k` the `k`-th of the palette, or
  `null`.
- `shell.svg(tag, attrs, inside)` writes an element as text and `shell.said(words)` escapes words in one. Write every
  value through them. An element, attribute or value not on the list has the whole drawing refused.
- A shape with no fill is under the pointer on its line alone; `"pointer-events": "all"` makes its inside pick too. A
  group with `"data-fixed": "x y"` keeps its size on the screen about that point.
- `shell.answers("picked", ({ id, open }) => …)` a click, or a double one, on the element of that `id`, `null` for
  nothing; the mark round what is hovered and what is `ui.selected` is the page's.
- `shell.menu(({ id, at }) => items)` the right-click menu, `{ label, run }`, `{ label, why }` or `{ note }` each.
- `shell.answers("truth.show", ({ doc }) => ({ says }))` and `"truth.drop"`: an Analysis File shown read-only,
  and no more.
- `const g = shell.gesture(name, begin, { cancelled })`, made once, is a gesture over the image, in 2D and in 3D
  (`req/shell/study/sandbox/gestures`; the types are in `web/sandbox/inside/gestures.js`). `g.takes({ on, shape, … })`
  says which presses are it from now on, `null` for none: `on` a list of layers whose elements are its handles,
  `"image"` or `"bare"`; `shape` `"drag"`, `"stroke"` or `"click"`. `begin({ id, at, from, over, path })` answers
  `{ move(now), end(now) }`: `move` answers the model it would make, built from the model `begin` saw, and `end` the GT
  action, or `null`. Never listen for a pointer, and never write `ui.preview`, in a logic.

## Over a stack in 3D, from the logic

`shell.stack` is the stack open and the 3D view (`web/sandbox/inside/stack3d.js`):

- `now`, `{ image, W, H, Z, C, volume, spacing }` or `null`; `depth`, the channel coloured by depth, or `null`; and
  `watch((what) => …)`, told of `"image"`, `"depth"` and `"spacing"`.
- `voxels(c)` a promise of a channel's voxels, slice after slice, kept until the image goes, `null` where it went first.
- `colourAt(z)` the colour a slice is shown in where the stack is coloured by depth.
- `show(mask, side)` only the voxels marked 255 (`"inside"`) or the rest (`"outside"`); `null` for all. The mask
  is handed over and is the study's no more.
- `layer(name, kind)`, made once: `.whole(file)` all it holds, `.patch(file, gone)` only the elements changed and those
  gone. A file is `shell.glb([{ id, colour, … }])`, each element a mesh, `lines` or `points`
  (`web/sandbox/inside/glb.js`); `shell.tube(line, radii, { depth, sides })` makes a line with radii the mesh of one.
- `light(names)` marks these elements as the selected one is; `look(at, { half, along })` turns the view to the
  side of a point; `near(at, reach)` dims all but about a place; `note(text, colour)` a line at the view's
  corner.

## Running the algorithm, from the logic

`mount` answers, where the study runs one: `starting(action, { key, title })` what to add to the call of its
Python; `result(action, meta, bytes)` the run that answer makes, `{ output, params }`, or nothing; and `blank()`
its document with nothing marked, before any run.

## What a panel is lent

Beside what every part is lent (`web/sandbox/inside/panel.js`):

- its markup: `$`, `el`, `html`, `attrs`, `setHTML`, `nodeOf`, `svg`, `template(name)` a fresh copy of its markup's
  `<template data-template="name">`; and to draw again only what changed, `put`, `redraw`, `redrawHTML`,
  `replaceChanged`, `replaceChangedHTML` and `kept` (`web/base/redrawn.js`, `web/base/kept_children.js`).
- `menu(at, items)` a menu, and `data-help` on an element its hover help: the page draws both, outside the frame, which
  would cut off a popup of the panel's own.
- `tasks`: `list(tasks, hooks)`, `count`, `open`, `steps`, `tools`, `ready`, and `areas.map` (the walk's tiles on the
  minimap) and `areas.current` (the tile worked in) (`web/sandbox/inside/panel_tasks.js`).
- `submitTruth({ count, items, empty })` the Upload dialog's checklist, once its button was pressed.
- `actions.handle({ [id]: fn })` what the keys `study.json` declares do, and `actions.report({ [state]: on })`
  the states they and the cursors wait on.
- `summary.set({ over, rows })` the numbers Download Summary saves; `tables.set([…])` tables of the study's own beside
  it, and `tables.save(key)` one of them, on the user's press; `isCounted` whether a point is in the Summary's mask.
- `crop(box, { w, h, smooth })` a picture of a part of the image as it is drawn.
- `view.frame(box, fill)`, `view.focus(x, y)`, `view.fit()` and `view.plain()` bring the image to a place.
- `settings.get()` and `settings.set({…})` its settings between visits, under `study.json`'s `keeps.settings`.
- `drag(el, down, does)` a pointer's drag inside the panel, given up by Escape; `algorithm`, the one chosen.
- `browser.link`, `browser.show` and `browser.up`, the image browser's alone.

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

## The watched state in brief

`shell.watched` (`web/sandbox/inside/state.js`; `req/shell/study/watched`):

- `get()` the snapshot, `{ model, shown, …, ui, study, page }`, of the keys the part watches.
- `set(patch)` writes view-state keys; one nobody declared, or one the writer may not write, is refused whole.
- `watch(name, select, draw, { same })` draws once at the end of the event, when `select(snapshot)` is no longer
  `same` as last time (`shallow` for an object of several values).
- `watchEach(name, list, idOf, { enter, update, exit, done })` draws a list item by item: only what entered, changed
  or left.
- `memo(fn)` caches a selector on its arguments; `flush()` draws now, for code that must measure or focus what a draw
  made in the same function.
- `stats` counts every draw by watch name, which the tests read.

## Where a new study's code goes

- `web/logic.js`: what is drawn over the image, gestures, the menu, `truth`, `viewState`, a run's start and answer, and
  the only `gt.on`. It may import `model/` and `services/`.
- `web/ground-truth-tasks/tasks.js`, `web/summary-box/summary.js` and `web/image-browser/browser.js`: the panels
  `study.json` names in `panels`, their markup beside them. Each may import its own folder and `model/`.
- `web/model/`: the GT actions (`gt_actions.js`), `run`, what is computed from a model. It may import `model/`.
- `web/services/`: an engine. It may import its own folder and `model/`.
- any other folder: data, no script.

The `study-layers-apart` check refuses a file or an import outside this list. Its list of allowed crossings,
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
model of the usual size and on one ten times larger, against its `web-tests/render_counts.json` (TestStudy's are
`web-tests/teststudy_render_cost.mjs` and `web-tests/teststudy_render_counts.json`).
`web-tests/test_model_edit_cost.py` holds every study's GT actions to the `model_edit_counts.json` in that
study's own `web-tests/` (the test study's is `web-tests/teststudy_model_edit_counts.json`). A count above its
baseline fails; a count below it passes and the run says `render cost improved`. A recording plays the page
three times and keeps each count's highest; a kind of count that differs between the plays (a frame's timing
decides whether two style changes share a recalculation) is named under `unsteady` and recorded, never compared,
and stays so until a person takes it out; no study's baseline has one now.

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
files may differ only in an `unsteady` kind's counts. A pull request that raises any count says why in its body;
a scenario whose count stays high by design says so in its `why` beside the count. `scales: true` on a scenario
holds its counts equal at both sizes, and is set by hand once the page earns it. Read a failure as `<scenario>
<size> <count>: now, above the recorded`; `mutations.<region>` names the part of the page that was rewritten.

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
