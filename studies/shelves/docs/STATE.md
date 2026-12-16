# Bookshelf Reader — state

Read this first, then [WARMUP.md](WARMUP.md) (the map, the pipeline, every iteration). Update this file in the PR
that changes the state.

_Last updated 2026-12-16._

## Where things stand
- **Stage:** the study file's; `python3 lab/stage.py shelves` reads it.
- **Default version:** `r9`, the text-guided finder (`web/algorithms.json`); `r8` and `r5` stay runnable beside it.
- **Ground truth:** six photos tagged on the page, the files the study file's GT marks name, fetched by
  `python3 lab/fetch.py shelves`; `16w5nW` is held out, scored once per iteration and never tuned on. Every one is
  title-only, so the fields (F1) are not scored yet.
- **Scores:** each version's precision and recall are in `web/algorithm_metrics.json`, written by
  `python3 lab/run.py shelves --write`.

## Refitting on new ground truth
The order of work is the pack's `refitting-on-new-ground-truth` skill. Most of R8's and R9's gains rest on one photo,
`1zktX1`, so read a move there against the other photos before keeping it.

## Next
The open items are [WARMUP.md](WARMUP.md#open-items)'s.
