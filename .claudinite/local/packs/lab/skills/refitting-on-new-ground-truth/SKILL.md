---
name: refitting-on-new-ground-truth
description: The order of work when new ground truth joins a study. Use when ground truth is added or a study's GT marks move (its dataset SHA), or to improve algorithms on new labels.
metadata:
  body: workflow
  usage:
    expect: judgment
---

# Refitting on new ground truth

New ground truth changes what every version's score means, so everything is re-measured before
anything is changed. "The lab", "the ledger" and "the registry" (every version the lab keeps
runnable; [fusing-algorithms](../fusing-algorithms/SKILL.md) §4) are the study's own. Read the study's
`STATE.md` and its ledger first; what this refit means for that study's own versions is in its
`STATE.md`. Below, `STUDY` is the study's id.

The files the study file's GT marks name are the best reference there is: a person marked each label,
where the lab's own labels (`studies/STUDY/lab/truth/`) are Claude's eye. `--truth drive` scores on the
GT marks alone; never re-weigh the two by hand. In the Review or Public stage the ground truth and
scores are frozen, so stop:

```
python3 lab/stage.py STUDY
```

## 1. See what moved

1. Take the held-out split from the ledger, or fix one now as
   [tuning-parameters](../tuning-parameters/SKILL.md) step 2 says, before reading any score.
2. Re-score **every version in the registry** on the tuning part of every ground-truth input, not
   only the default. The ranking can change under a better reference. Compare against the scores
   recorded on the base branch; that difference opens the report:

   ```
   python3 lab/fetch.py STUDY && python3 lab/run.py STUDY --write && git diff studies/STUDY/web/algorithm_metrics.json
   ```

   Which items moved, version by version:

   ```
   python3 lab/items.py STUDY table
   ```
3. A version that is now terrible by fusing-algorithms §4 leaves the registry, and its ledger line
   says when it left.

## 2. Misses at generation first

An object the ground truth marks and no version ever proposed is the cheapest win and the clearest
signal:

1. Render its region with the study's standard render and look before theorising.
2. Find the step of generation that lost it (no seed, a size gate before the checks, a merge with a
   neighbour). Measure the fact a fix would rest on.
3. Change generation, never a filter, as a switch, and ablate it on **every** tuning input. A change
   that recovers the miss but floods the other inputs with candidates is a loss:

   ```
   python3 lab/items.py STUDY ablate VERSION 'VERSION:<setting>=<value>'
   ```

When no change to generation recovers a class of misses, that class is a wall. Run a mutation sweep
([mutating-an-algorithm](../mutating-an-algorithm/SKILL.md)) and read its `rescued_never` for
those items before giving up on them.

## 3. Then re-tune, on the larger set

With more graded items, a parameter that could not carry a fit before may now carry one.
[tuning-parameters](../tuning-parameters/SKILL.md) decides that, and owns the keep rule. A rule that
helps one input only is overfitting.

## 4. Land it

- No item the base branch's recorded scores found may be lost. Check it with the study's quality
  lock where it has one, and otherwise with the lab's score against the base branch's record. A loss
  is the owner's to accept, never yours: say in the PR which items it would lose, and why the change
  is still worth it.
- Report the held-out part once, here.
- Commit the scores recorded against the new ground truth (`studies/STUDY/web/algorithm_metrics.json`), and
  anything generated from them, and update the study's `STATE.md`. Keep a speed-up's output
  bit-identical. Log
  every attempt in the ledger, as
  [image-algorithm-development](../image-algorithm-development/SKILL.md)'s ledger section says.
- A version this refit makes or changes gets its entry in the study's development history, as [image-algorithm-development](../image-algorithm-development/SKILL.md)'s development-history section says.
- The PR body leads with the score table (per version, per input, before and after), then the
  misses recovered and those still missed.
