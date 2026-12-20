# lab - how a study's algorithm is improved

The home for the repo's way of improving a study's algorithm against its ground truth: the rules
below, and beside them the skills and the weekly task that carry them. The harness itself lives in
`lab/`; what is one study's lives in that study's folder.

## A version's quality

- **Guarding a study algorithm's quality** - record it once per version, in the effort that makes
  the version (its precision, recall and dataset SHA), never in a test that re-scores it on every
  pull request; here this replaces research-project's guard-wins-regression. (quality-per-version)

## Ending an algorithm cycle

- **Ending an optimization cycle on a study's algorithm** (a new version, a retune, a limit, before
  asking to merge) - show the owner the old and the new version's answers over one whole image,
  every difference circled and numbered, each with a close-up and your verdict, and wait for their
  read: the scores do not replace it. The `image-algorithm-development` skill says how.
  (visual-version-review)
