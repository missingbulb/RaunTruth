## 2026-12-13 · born · one base rule hides whatever carries hidden
- **Reason:** 71 rules, one per part, each hiding its own part when hidden, because the browser's
  rule loses to any display an author rule sets; a part left without one shows while hidden.
- **Actor:** @missingbulb (owner), in the web/ restructure plan (G4, blocking by Q6).
- **Model:** claude-opus-5-5
- **Mechanism:** a regex over the page's stylesheets for a rule whose selector ends in [hidden] and
  whose only declaration is display: none; [hidden] inside :not() or :has() is logic and is not
  matched, nor is a rule that sets more than display.
- **Rejected:** exempting the base stylesheet - its own per-part copies are as redundant as any
  other's.

## 2026-12-20 · scope-changed · the site's own pages moved from site/ to web/www/
- **Reason:** the owner moved the site under web/; the check keeps its old reach by leaving web/www/
  out, as it left site/ out before.
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-5
- **Mechanism:** a path exclusion in the check's file scope.
