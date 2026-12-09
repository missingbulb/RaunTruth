---
name: improve-on-ground-truth
description: Improving the NoR finders when new ground truth is marked GT in the study file (its dataset SHA moved), or when asked to improve them on the ground truth.
paths:
  - "studies/nor/**"
metadata:
  body: workflow
  usage:
    expect: triggered
---

# Improving the finders on new ground truth

The order of work is the repo's
[refitting-on-new-ground-truth](../../../nor-finder/skills/refitting-on-new-ground-truth/SKILL.md)
skill. Each step below is its step of the same number, filled in with NoR's commands. The rules are
research-project's and `studies/nor/docs/requirements.md` R7, R9 and R10. Read
`studies/nor/lab/STATE.md` and `studies/nor/lab/ledger.md` first.

The files the study file's GT marks name (`lab/README.md`) are the best reference there is: a person marked each
label, where the lab's own labels (`studies/nor/lab/truth/`) are Claude's eye. The lab reads the study file through
`RAUNTRUTH_STUDY_NOR`, and `python3 lab/stage.py nor` says the stage: in Review or Public the ground truth and scores
are frozen, so stop. `--truth drive` scores on the GT marks alone; never re-weigh the two by hand.

## 1. See what moved

```
python3 lab/fetch.py nor && python3 lab/run.py nor --write && git diff studies/nor/web/algorithm_metrics.json
```

The metrics file holds each finder's precision and recall, at its own filters and each preset, and
its counts per ground-truth file; the diff against the committed copy is what moved. Which items
moved, finder by finder:

```
python3 lab/items.py nor table
```

A finder retired from the registry leaves `controls.FINDERS` (`studies/nor/algorithm/`) and the
page's list, with the lock re-accepted by the owner.

## 2. Missing candidates first

A true NoR no candidate lies near, failed ones included, is one no finder proposed, whoever marked it.
`truth.proposed` (`studies/nor/algorithm/truth.py`) counts the true NoRs left unpaired that a failed candidate lies on. For each
of the others, open the image on the page and look at
the region, find the detection step that lost it (no red seed, no green pair, a size or shape gate
before the checks), and ablate the change on every image:

```
python3 lab/items.py nor ablate tl 'tl:<setting>=<value>'
```

## 3. Then re-tune

Ledger §5 found the filter values are not finder-specific, and that fitting them per finder did not
survive held-out labels. Re-tune one shared set, and only once the ground truth can carry a fit.

## 4. Land it

```
python3 -m pytest web-tests studies dev/tools/trick_pool
```

A finder changed here is a new version (R9): `lab/items.py nor table` names every item that moved,
and `lab/run.py nor --write` writes its results. A loss is the owner's to accept, never yours. A finder changed here also gets its entry in
`studies/nor/web/development_history.json`, as [image-algorithm-development](../../../nor-finder/skills/image-algorithm-development/SKILL.md)'s development-history section says.
Commit `studies/nor/web/algorithm_metrics.json` (R11) with it, and update `STATE.md`. Keep a
speed-up's output bit-identical.
