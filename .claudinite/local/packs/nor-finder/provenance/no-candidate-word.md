## 2026-12-15 · born · nothing in a model is a "candidate"
- **Source:** the owner's approval of the model-hints design
  (docs/future-directions/model-hints/, section 7.5, as of 7ee04c07).
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-5
- **Mechanism:** a declared line check over web/, studies/, lab/ and web-tests/, blocking; a generic
  use waives its own line. the same regex, its NoR exclusion narrowed to the two files.
- **Retire when:** never in full; its exclusions of studies/nor, bbb, microglia and shelves, the
  studies' docs, dev/requirements and the skills go as those steps of the same change land.
- **Reason:** the owner approved scanning studies/nor, its ledger.md and history.md excluded like
  Vascular's LEDGER.md. the fix ran past 32 words.

## 2026-12-20 · scope-changed · the site moved to web/www/ and the lab's tooling into lab/
- **Reason:** the owner moved the site under web/; the check keeps its old reach by leaving web/www/
  out, as it left site/ out before. the trick pool, recipe book and improvement census moved under
  lab/; the check leaves them out, as it left dev/tools/ out before.
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-5
- **Mechanism:** a path exclusion in the check's file scope.
