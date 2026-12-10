---
name: screening-many-variants
description: Scoring many variants of a study's algorithm fast - cached stages and seeded crops screen, the full score decides. Use before a sweep, a random search or re-tuning past versions.
metadata:
  body: workflow
  usage:
    expect: judgment
---

# Screening many variants fast

A variant is judged only by the lab's full score on the ground truth, on the tuning part with the
held-out part scored once ([tuning-parameters](../tuning-parameters/SKILL.md) §2). This skill
makes a **screen** in front of that verdict cheap, so many ideas can be tried and only the
survivors pay for a full run. The screen only drops variants; it never keeps one, and a number it
gives is never reported as a gain.

Measured on vascular, 2026-12-10, on 25 variants of v6 over four stacks
(`studies/vascular/lab/LEDGER.md` L30-L31): a full run costs about 49 s of CPU per variant with
scoring; a screen on crops caught 5 or 6 of the 7 clearly worse variants and dropped at most one
of 17 ties, at a margin of .01 F1.

## 0. Ask first whether more variants can help

On thin labels most variants tie the incumbent within noise: 18 of those 25 sat within .005 F1
of v6 on the full stacks, and no number of attempts orders them. Take the study's noise floor
(image-algorithm-development, State 4, "Beat the noise") before searching. When the variants you
mean to try can only move the score by less than it, more ground truth is the faster route: say
so to the owner, and search only once it exists.

## 1. Cache what the variants share

Profile one run, and find the longest prefix of stages that the parameters you will vary do not
touch:

```
python3 lab/perf.py STUDY profile VERSION
```

Compute that prefix once per image, keyed by the parameters that feed it, and run only the
stages after it per variant. This screen is exact: its output is the full run's, bit for bit.
Vascular: v2's and v3's stages are 8.0 of v6's 8.6 s per stack, so a variant of v4-v6's own
cut-offs re-runs in under a second.

Hash every variant's output: a variant identical to another needs no score, and a parameter
whose values all give one output is dead (vascular's `SIGNAL_OVER_NOISE` from 1.0 to 2.5).

## 2. Screen on crops

When the stages after the cache are still slow, run them on crops, with the lab's screen once the
study's module has the hooks its docstring names (vascular has them):

```
python3 lab/screen.py STUDY prove VARIANTS.json
```

```
python3 lab/screen.py STUDY run VARIANTS.json
```

It applies every rule below; what it cannot know is which image-wide quantities a study's later
stages recompute, which its `seeds` hook must cover. A screen saves time only when most variants
are clearly worse: on vascular's 25, where most tie, the crops were 4.3× faster and the whole
screen no faster than the full score (L32):

- **Seed each crop from the full image**: cut every image-wide quantity from the full run (the
  normalised signal, the background and noise scale, masks, and the field medians and
  percentiles later stages compare against), never recompute it on the crop. A crop that
  recomputes them runs a different algorithm: on vascular a plain crop's answer agreed with the
  full stack's inside its core at F1 .76 whatever its halo, and a crop seeded with three of
  them, .92.
- **Score only the core.** Run on the core plus a halo, and exclude everything outside the core
  on both sides (the scorer's damaged areas). Vascular: a 48 px (26 µm) halo; 96 px added
  nothing. Make the core several times the longest reach of anything the variants change (a
  spur, bridge or island length); 256 px (141 µm) is vascular's starting size.
- **Weight the crops as the full score weights the truths.** Where one truth carries most of the
  full score's length or items, it carries as much of the screen's, or the screen ranks by the
  other truths. Vascular's one screen miss, `SPUR_WIDTHS=4`, was worse on the owner's stack's
  crops and better on the model-labelled tiles, which held half the crops' truth and a quarter
  of the full score's.
- **Choose the crops once, by seed**: the truth's own scope (its tiles) where it has one, and
  random cores elsewhere, three or more per image. A crop aimed at a known failure goes in only
  beside at least as many random ones: crops chosen from failures alone hide regressions where
  the incumbent is right.
- **Never downsample or drop images to screen.** A scale change moves every scale-tied rule, and
  one image of several turns the screen into single-input tuning.

Seeding costs the prefix once per image and per value of the parameters that feed it; a variant
that changes those (vascular's `BACKGROUND_UM`) pays more than a full run.

## 3. Prove the screen before trusting it

Run the screen and the full score on at least 20 variants of the family you will search: the
registered versions, and one-constant changes either way. Pick the drop margin m: a variant is
dropped when its screen score is below the incumbent's by more than m. The screen is fit at the
smallest m where it drops no variant the full score ties, while dropping most of those the full
score puts below the incumbent by more than the noise floor. Rank correlation is no test: the
full score cannot order the ties either. Write m and both counts in the ledger, and prove it
again when the base or the kind of variant changes.

## 4. Screen, then confirm

1. **Count every variant you score** across the whole search, on the screen and on the full
   images, as N, and write N in the ledger.
2. **Drop by the proven margin only**: every variant whose screen score is within m of the
   incumbent's, or above it, goes to the full score.
3. **Keep by the lab's keep rule on the full score**, against a chance bar that grows with N: the
   best of N variants with no real effect still gains about σ·√(2 ln N), σ being the noise
   floor's spread. Better, run the same search at least 20 times on labels shuffled within
   spatial blocks (or with the mutation sweep's null mutants), and keep a winner only above the
   95th percentile of their best gains.
4. **Prefer the plateau** to the best variant, as tuning-parameters §3 says.

## Synthetic images

Drawn images test a stage's mechanics and an invariance (research-project §3); they never rank
variants: a drawn image is built from the same assumptions as the algorithm.

## Record

In the ledger, one line per screen: the date, the base, N, the cached prefix, the crop set and
its seed, the margin and its proof (worse caught, ties dropped), the wall-clock of the screen and
of the confirmation, and the variants kept.
