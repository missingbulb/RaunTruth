# The lab's requirements

What the lab (`lab/`) does with a study's Drive store: the one harness that fetches a study's images and ground
truth, runs its versions and scores them (`lab/README.md`). The lab's study file is the page's study file
(`req/shell/study/one-file`); the stages are those of `req/shell/study/stage`. Each requirement is named by a tag
under `req/lab` and cited by it, as in the shell's spec (`web-tests/test_requirement_tags.py`).

## `req/lab` The lab reads the study file

- `req/lab/dataset-sha` The dataset SHA is computed over the model-only form of each GT file, so Drive's copy and the committed one agree.
  <details>

  Set by the owner on 2026-11-22 (WP7 of `dev/requirements/study-stages-spec.md`). The model-only form of an extraction
  file (`lab/fetch.py` `model_only`, the one definition the Review freeze reuses) drops its `history`, `tagger`,
  `created` and `base`, any `tagger` or `email` key and the image's Drive id, and keeps the rest; the lab scores that
  form too, so what it scores is what the freeze commits. Two GT files differing only in what the form drops give the
  same dataset SHA; a changed label gives another. Decided by the owner on 2026-11-26 (issue 1100): a scorer compares the model with the results alone, so the form
  carries nothing read from the history (the rejected candidates it kept from 2026-11-23 are gone). Test: `lab/tests/test_lab.py`.
  </details>

- `req/lab/freeze` One lab command commits the study's GT, model-only, to `studies/<id>/gt/<freeze date>/` and writes the official scores with their stamp.
  <details>

  Set by the owner on 2026-11-22 (WP8 of `dev/requirements/study-stages-spec.md`). `python3 lab/freeze.py <study>` is the second of the three
  steps of entering Review (Study Setup's Freeze, this, then the sharing check) and refuses unless the study file's stage is Review. It
  writes each GT mark's file in its model-only form (`req/lab/dataset-sha`) as `studies/<id>/gt/<freeze date>/<image SHA-256>.json`, one per
  GT mark and none for official marks or the lab's own labels, with no `history`, `tagger`, `created` or email anywhere in the bytes (a file
  that still holds an email address stops the freeze, nothing written). The scores are measured on those committed files alone and written to
  the study's metrics file, whose every version carries a stamp `{version, dataset_sha256, frozen, commit}` (the page shows it from Review
  on, `req/shell/processing/stamp`); the metrics record, for each image, the algorithm and code version the GT file's history began with, since
  the model-only form drops that history. The commit cannot exist before the files are committed, so the stamp holds `commit: null` until
  `lab/freeze.py <study> --stamp` writes the commit that holds the files (it refuses while they are uncommitted or changed); a session commits
  the files, stamps, and commits the metrics. Test: `lab/tests/test_lab.py`.
  </details>

- `req/lab/gt-marks` The lab scores against GT marks only, reading each marked file's latest content.
  <details>

  Set by the owner on 2026-11-22. For each image the study file's marks give a GT mark, the lab downloads the
  extraction file the mark names afresh on each run, so an author's later edit counts at once and changes the dataset
  SHA. Official marks are never scored, a file naming another image than its mark's is left out with the reason, and the
  files of a study's own `lab/truth/` (made by a model, not annotations) are scored beside them as before. Test:
  `lab/tests/test_lab.py`.
  </details>

- `req/lab/gt-tasks-done` The lab scores only ground truth with every tagging task done, and says why it leaves one out.
  <details>

  Set by the owner on 2026-11-26 (issue 1100): scoring is model to model, the expected set against the answer's, so a
  file whose tagging is not finished is not ground truth yet. A study's module words the task a file left undone
  (its `undone(doc)`, NoR's in `studies/nor/algorithm/truth.py`); the lab leaves such a file out, from the GT marks
  and from the study's own `lab/truth/` alike, and prints the task. Test: `lab/tests/test_lab.py`.
  </details>

- `req/lab/pair-scores` The metrics keep each image and ground-truth pair's own precision and recall, beside the totals.
  <details>

  Set by the owner on 2026-12-06, when the studies' image lists were dropped: a pair's scores are an artifact of
  scoring the algorithm, so they sit in the metrics file under each version's `truths`, keyed by the ground truth's
  SHA-256, with its `tp`, `fp`, `fn`, `precision` and `recall`. Test: `lab/tests/test_lab.py`.
  </details>

- `req/lab/stage` The lab prints the study's stage from the study file, and unattended tasks stop on Review or Public.
  <details>

  Set by the owner on 2026-11-22. The stage is read from the study file only: a study file that names none is
  `unknown`, never a default stage. `lab/stage.py` prints it; `lab/fetch.py` and `lab/run.py` print it as they start.
  In Review and Public the study is frozen: `lab/run.py --write` exits with a message saying so, and the NoR
  mutation-sweep task ends its run clean with the same message, nothing changed. Test: `lab/tests/test_lab.py`.
  </details>

- `req/lab/study-file` The lab reads a study's study file by link, from the id in `RAUNTRUTH_STUDY_<STUDY>`, and lists no Drive folder.
  <details>

  Set by the owner on 2026-11-22. The id comes only from that environment variable (the study's id upper-cased), never
  from the repo and never into any output; without it the lab exits 2 with a message naming the variable. The lab
  downloads the files the study file names (each GT mark's file, and each image a mark is on by the id its index gives
  it, checked against the SHA-256 the index records), and the repo keeps no list of a study's images. Test:
  `lab/tests/test_lab.py`.
  </details>
