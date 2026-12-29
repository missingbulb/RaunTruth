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
  carries nothing read from the history (the rejected items it kept from 2026-11-23 are gone). Since 2026-12-08 the page writes
  a file as the shell's envelope (`req/shell/extractions/file`): the form of one is its `model` with its `image` beside it, as
  `lab/model_file.py` reads it, so the same model has the same SHA whichever way its file is written. Test: `lab/tests/test_lab.py`.
  </details>

- `req/lab/dictionary-from-source` Every row of the ImageJ dictionary is read from the Java before it is added;
  only a command a trained model file decides is left unverified.
  <details>

  Set by the owner on 2026-12-29, who had the rows resting on documentation raised all at once, not one a week. Test:
  `lab/recipe_book/test_recipe_book.py`.
  </details>

- `req/lab/freeze` One lab command commits the study's GT, model-only, to `studies/<id>/gt/<freeze date>/` and writes the official scores with their stamp.
  <details>

  Set by the owner on 2026-11-22 (WP8 of `dev/requirements/study-stages-spec.md`). `python3 lab/freeze.py <study>` is the second of the three
  steps of entering Review (Study Setup's Freeze, this, then the sharing check) and refuses unless the study file's stage is Review. It
  writes each locked model's file in its model-only form (`req/lab/dataset-sha`) as `studies/<id>/gt/<freeze date>/<image SHA-256>.json`, one per
  locked model and none for the marks of before or the lab's own labels, with no `history`, `tagger`, `created` or email anywhere in the bytes (a file
  that still holds an email address stops the freeze, nothing written). The scores are measured on those committed files alone and written to
  the study's metrics file, whose every version carries a stamp `{version, dataset_sha256, frozen, commit}` (the page shows it from Review
  on, `req/shell/processing/stamp`); the metrics record, for each image, the algorithm and code version the GT file's history began with, since
  the model-only form drops that history. The commit cannot exist before the files are committed, so the stamp holds `commit: null` until
  `lab/freeze.py <study> --stamp` writes the commit that holds the files (it refuses while they are uncommitted or changed); a session commits
  the files, stamps, and commits the metrics. Test: `lab/tests/test_lab.py`.
  </details>

- `req/lab/gt-marks` The lab scores against the models the study's owner locked only, reading each locked file's latest content.
  <details>

  Changed by the owner on 2026-12-15 (`req/shell/extractions/lock`): a lock promises the content the owner saw. A lock
  that records the model file's SHA-256 (`sha256`) is scored only while the file's content still has that SHA-256;
  otherwise it is left out with the reason that the model changed since it was locked. A lock with no `sha256`, as every
  lock before this change, follows its file's latest content as before. Test: `lab/tests/test_lab.py`.

  Changed by the owner on 2026-12-07 (issue 1320): GT and official marks merge into the owner's lock on an image's model
  (`req/shell/extractions/lock`), and the ground truth is the locked models alone. The GT and official marks of before are
  ignored: scoring starts afresh from what the owner locks.

  Changed by the owner on 2026-12-08: a locked model is "ok to use for algorithmic improvements, algorithm rating, and
  published study results", so the lab scores it whatever tagging task it left undone (`req/lab/gt-tasks-done`).

  Set by the owner on 2026-11-22. For each image the study file's marks give a GT mark, the lab downloads the
  extraction file the mark names afresh on each run, so an author's later edit counts at once and changes the dataset
  SHA. Official marks are never scored, a file naming another image than its mark's is left out with the reason, and the
  files of a study's own `lab/truth/` (made by a model, not annotations) are scored beside them as before. Test:
  `lab/tests/test_lab.py`.
  </details>

- `req/lab/gt-tasks-done` The lab scores a file of the study's own `lab/truth/` only with every tagging task done, and says why it leaves one out; a locked model it scores whatever its tasks.
  <details>

  Changed by the owner on 2026-12-08 (`req/lab/gt-marks`): the owner's lock says a model is right to use, so a locked
  model is scored with tasks undone; the check stays for the study's own `lab/truth/` files, which nobody locks.

  Changed on 2026-12-08 (the model's file, phase 3): a model holds no verdict and no check, so the tasks done are read
  from the file's history. The lab reads the history's `approve`, `unapprove`, `checked` and `unchecked` lines, from the
  last base on (`lab/model_file.py`, `work`); the scorer never sees them. A file with no history has no task done. A
  study whose elements a person gives verdicts names those that await one (its module's `awaits(model)`), and the lab
  alone says what was left undone (`undone`): one with no approval, or part of the image not checked for missed ones.

  Set by the owner on 2026-11-26 (issue 1100): scoring is model to model, the expected set against the answer's, so a
  file whose tagging is not finished is not ground truth yet. A task only a study knows of, its
  module's `undone(model)` words; the lab leaves such a file out and prints the task. Tests:
  `lab/tests/test_lab.py`, `web-tests/test_every_study_algorithm.py`.
  </details>

- `req/lab/null-mutants` A mutation sweep runs, in every slot, at least as many null mutants as the slot has real mutants and never fewer than 20, and flags a mutant only above the most its slot's nulls reached.
  <details>

  Set by the owner on 2026-12-10. A null mutant changes the image, or hands the verify stage a map, with no idea behind
  it (a random blur under a random illumination field; a random map), as strongly as a real trick does. What the best of
  them rescues or rejects is what luck alone does in that slot. The more real mutants a slot holds, the more of them
  beat a fixed number of nulls by luck, so the nulls grow with the slot: with as many nulls as real mutants, about one
  real mutant per slot clears the bar by chance. The sweep prints and records how many nulls each slot ran. Test:
  `lab/tests/test_mutate.py`.
  </details>

- `req/lab/pair-scores` The metrics keep each image and ground-truth pair's own precision and recall, beside the totals.
  <details>

  Set by the owner on 2026-12-06, when the studies' image lists were dropped: a pair's scores are an artifact of
  scoring the algorithm, so they sit in the metrics file under each version's `truths`, keyed by the ground truth's
  SHA-256, with its `tp`, `fp`, `fn`, `precision` and `recall`. Test: `lab/tests/test_lab.py`.
  </details>

- `req/lab/round-on-additions` The weekly improvement round runs only when a person added something to build on
  since the last one: a study's algorithm, scorer, lab file or article, a trick, a recipe, or a live-list item.
  <details>

  Set by the owner on 2026-12-29: the round was to "only add new things based on things that were meaningfully added
  between runs, and not just do random housekeeping", and to grow the shared tricks alone: it tries nothing on a
  study and changes no study's files. A task's own commits, the owner's merge of a task's pull request,
  tests, READMEs and re-worded list items start none. Test: `lab/improvement/test_round_gate.py`.
  </details>

- `req/lab/screen` `lab/screen.py` screens a study's variants on crops and scores in full only those the crops do not rule out, at a margin proven on that study's own variants.
  <details>

  Set by the owner on 2026-12-10, from the seeded-crop experiment in the screening-many-variants skill. A crop is one
  of the boxes a ground-truth file marks (the study's `boxes`) or a random core, run with a halo of context around it
  and scored only inside the core. The image-wide intermediates a study offers (`seeds`) are computed on the whole
  image, under the variant's own settings, and cut to the crop, so a crop sees the statistics the whole image gives.
  Each ground-truth file's crop counts are weighted so the incumbent's add up to as many items as its full ones, so
  every file counts on the crops as it does in full. `prove` scores at least 20 variants both ways and picks the smallest margin that drops no
  variant whose full F1 ties or beats the incumbent's (within .005); `run` refuses without a proof made on the study's
  current code, drops a variant whose crop F1 falls below the incumbent's by more than the margin, scores the rest in
  full, and says how many it ran each way. Test: `lab/tests/test_screen.py`.
  </details>

- `req/lab/stage` The lab prints the study's stage from the study file, and unattended tasks stop on Review or Public.
  <details>

  Set by the owner on 2026-11-22. The stage is read from the study file only: a study file that names none is
  `unknown`, never a default stage. `lab/stage.py` prints it; `lab/fetch.py` and `lab/run.py` print it as they start.
  In Review and Public the study is frozen: `lab/run.py --write` exits with a message saying so. Test: `lab/tests/test_lab.py`.
  </details>

- `req/lab/state` Every study with an algorithm says where it stands in its `docs/STATE.md`, the file a session reads first.
  <details>

  Set by the owner on 2026-12-16 (missingbulb/RaunTruth#1604): the studies had kept it under `lab/`, under `docs/`
  or as `STATUS.md`, and some had none. It names the default version, the ground truth and what is next; the stage
  the owner last gave is recorded there too (the study-stages map). Test: `lab/tests/test_lab.py`.
  </details>

- `req/lab/study-file` The lab reads a study's settings file by link, found by the id in `RAUNTRUTH_STUDY_<STUDY>` where that is set, else in the study's root, and its index file by the id that file names; the root's listing and its scored images' data folders are the only folders it lists.
  <details>

  Changed by the owner on 2026-12-17 (approved by the owner on 2026-12-17). An image's damaged areas are kept in its areas
  file, `<stem>_areas.json` beside it (`req/shell/data/areas-file`), which a tagger's page may make, so no file the study
  file names holds them: beside the root, the lab lists by link each data folder holding an image it scores, once a run,
  and downloads the areas file it finds there for each such image, handing on the outlines alone. The index file's tags
  are no longer read for areas. A data folder that cannot be listed stops the lab with a message naming no id, rather than
  score without its areas. An image whose name another image of its folder shares once the extension is dropped has none
  (`req/shell/extractions/unique-names`). Test: `lab/tests/test_lab.py`.

  Changed by the owner on 2026-12-10 (missingbulb/RaunTruth#1406). The release no longer holds a secret for each study's
  settings file (`req/shell/study/directory`), so where `RAUNTRUTH_STUDY_<STUDY>` is unset the lab finds the settings file
  by listing the study's root, the one its `study.json` names, by link, with its own Drive transport, taking the file of
  that name that is not a folder. A study with no root, a root that cannot be listed or one with no such file leaves the
  lab as it was: exit 2 naming the variable. The variable stays as an override, which wins where it is set (the cloud
  environment of a Claude Code session sets it). Test: `lab/tests/test_lab.py`.

  Changed by the owner on 2026-12-09 (missingbulb/RaunTruth#1370). The images index is a file of its
  own (`req/shell/data/index`): the lab reads the settings file by the id the variable gives, then the index file by
  the id the settings file names, both by link, and still lists no folder. Nothing it reads after the settings file
  waits on another read's contents (`req/shell/study/reads`). An index or tags held in the settings file
  itself are not read (set by the owner on 2026-12-13, no study's file holding them since). A locked model is read by the id its lock names, wherever in Drive the file
  now sits (`req/shell/extractions/layout`).

  Set by the owner on 2026-11-22. The id comes from that environment variable (the study's id upper-cased) or the root's listing, never
  from the repo and never into any output; with neither the lab exits 2 with a message naming the variable. The lab
  downloads the files the study file names (each locked model's file, and each image a lock is on by the id its index gives
  it, checked against the SHA-256 the index records), and the repo keeps no list of a study's images. Test:
  `lab/tests/test_lab.py`.
  </details>
