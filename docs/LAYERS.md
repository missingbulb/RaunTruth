# Layers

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

1. **The model changes in one way only**: a part calls `gt.act(action)`; the model layer's `run` returns a new
   model; the shell's log keeps it. Nothing ever edits a model in place.
2. **What is on screen but not in the model** (selected, hover, task step, area, a drag's preview, and the keys a
   study declares) lives in the shell's watched state, written with `watched.set({...})`.
3. **A control learns of a change by watching**: it names what it shows (`select`) and how to show it (`draw`). The
   shell calls `draw` once, at the end of the event, and only if what was selected really changed.
4. **Parts do not call each other and do not share variables.** A part imports only its own folder and `model/`.
   `shared` is frozen: constants only.
5. **`model/` imports only `model/`** and touches no page, timer or network. That is what lets it be tested and
   timed without a browser.
6. **`services/` is started by the page module only**, which is also the only study file that may listen to the
   log directly (`gt.on`).
7. **A drag shows a preview**: only the dragged item and its layer follow the pointer; the Summary and the task
   counts change on drop.
8. **A new study file goes in exactly one of**: a part folder, `model/`, `services/`, or a data folder holding no
   scripts. A check refuses anything else, and refuses an import that crosses these lines.

A study is drawn this way once its page module declares `export const viewState = {...}` (`{}` where it keeps no key
of its own): then its parts receive the shell narrowed (no `gt.on`, `shell.state` read-only, `shared` frozen) and
`shell.watched`. Code that acts and then needs the page drawn in the same function (to focus or measure what the
draw makes) moves that work into the watch that draws it, or calls `shell.watched.flush()` first.

## Rendering cost: the baselines and how they move

Each study's page is held to counts of what its actions redraw (`req/checks/render-cost`): its
`web-tests/test_<study>_render_cost_page.py` plays the scenarios its `web-tests/render_cost.mjs` lists, on a model of the
usual size and on one ten times larger, against its `web-tests/render_counts.json` (TestStudy's are
`web-tests/test_teststudy_render_cost_page.py`, `web-tests/teststudy_render_cost.mjs` and
`web-tests/teststudy_render_counts.json`).
`web-tests/test_model_edit_cost.py` holds every study's GT actions to `web-tests/model_edit_counts.json`. A count
above its baseline fails; a count below it passes and the run says `render cost improved`. A recording plays the
page three times and keeps each count's highest; a kind of count that differs between the plays (a frame's timing
decides whether two style changes share a recalculation) is named under `unsteady` and recorded, never compared, and
stays so until a person takes it out.

A baseline is rewritten only when asked. On a change that moves a count, record the study's counts and read the diff:

```
RENDER_COUNTS=update python3 -m pytest -q studies/nor/web-tests/test_nor_render_cost_page.py
```

```
MODEL_EDIT_COUNTS=update python3 -m pytest -q web-tests/test_model_edit_cost.py
```

Each records from the run and fails, so the new file is read before the next run passes. Run it twice: the two
files may differ only in an `unsteady` kind's counts. A pull request that raises any count says why in its body; a scenario
whose count stays high by design says so in its `why` beside the count. `scales: true` on a scenario holds its
counts equal at both sizes, and is set by hand once the page earns it.

Time and memory are a trend, never a gate. After a change that claims or fears a rendering cost, append a row per
study to `dev/tools/perf/render_timings.json`, naming what was measured:

```
RENDER_WHAT="before layers" python3 web-tests/render_cost.py record
```

The watched state's own cost, apart from any drawing, on lists of 272 to 27,200 items: its counts are held by
`web-tests/test_watched_state_js.py`, and its times printed by

```
node web-tests/watched_state_bench.mjs time
```
