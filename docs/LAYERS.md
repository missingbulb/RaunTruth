# Layers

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
