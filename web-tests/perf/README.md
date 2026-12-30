# What a study's page costs

`test_perf_page.py` plays each study's page (`perf_driver.mjs`, whose head says how it measures) on drawn inputs (each
study's `web-tests/perf_input.mjs`), prints a line a measure, and fails on one costing over 20% more than its
before-number in `before.json`. While that file is not there, nothing has been recorded: every measure is printed,
from two runs, and none can fail.

| Measure | The act |
|---|---|
| `open` | the study opened on a new device, until it is ready |
| `draw` | Run pressed, a stand-in answering at once, until the model is on the picture |
| `edit` | one change to the model, until the picture shows it |
| `zoom`, `pan` | a step of the 2D picture zoomed, or dragged, with the model on it |
| `turn` | a step of the 3D stack turned, with the whole model on it |

A measure has a `cost`, which may be gated, and beside it what is only told: `ms`, the processor time the cost is made
of; `wait ms`, the clock's time to the frame that shows the act; `spread`, the width of its samples' middle half, in
percent. `zoom-rate`, `pan-rate` and `turn-rate` are frames a second under a mouse moving without pause, at most the
screen's 60, and are only told.

## Why this one may assert a time

No other test here does, since the machine's load would fail it. This one gates processor time, not the clock's; over
that of a fixed job run just before; the middle of nine samples; and only a measure whose runs agree within 10%
(`band`). One over the line is measured twice more, and its lowest counts. A measure not gated says why in `before.json`
(`only told`); `pan` never is (`TOLD` in `guard.py`). What the guard cannot see is waiting that costs no processor
time: a message left lying longer shows in `wait ms` alone.

## Recording the before-numbers

From the log of a pull request's Tests run on the commit to compare with. The logs of more attempts of it go after it,
and three are worth having: a page's two runs in one log shared a machine and its load, so they agree more than the next
run will, and a machine alone gave up to 20% more than a busy one here:

```
gh run view RUN --log > before.log
```

```
python3 web-tests/perf/study_cost.py record before.log
```

## Seeing that the guard tells

Each study is measured twice for its before-numbers, then once more as it is, which must pass, and with its page made
30% slower, which must fail. A slowed page fails on most of its gated measures, not always on every one: a run is a few
percent off, and 30% is not far past 20%; those it missed are named. In the test image, since it needs its Chromium,
some ten minutes a study:

```
python3 web-tests/perf/study_cost.py prove nor
```

## A study's input

A study's `web-tests/perf_input.mjs` draws the image, and says what the stand-in answers and what the page is given; a
file there is all it takes for a study to be measured. A size there that stands for the largest real model's is a
stated one until that is read.
