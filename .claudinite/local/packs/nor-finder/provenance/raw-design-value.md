## 2026-12-13 · born · a colour, type size or stacking rung written as a literal in the page's sheets
- **Reason:** 239 lines of the shell's stylesheets wrote hex colours, px type sizes and z-index
  rungs as literals, so a palette, scale or layering change meant finding each copy by hand.
- **Actor:** @missingbulb (owner), in the web/ restructure plan (G5, advisory by Q6).
- **Model:** claude-opus-5-5
- **Mechanism:** a declared line check over web/'s stylesheets but the tokens sheet, advising; an id
  selector spelt in hex letters is told from a colour by the brace or comma ending its line.
- **Rejected:** scanning the studies' sheets - a value one study uses stays in that study, so it
  would advise forever on what is meant to stay.
- **Retire when:** never while the page has a stylesheet; raise it to block once the advisories
  reach zero.

## 2026-12-20 · scope-changed · the site's own pages moved from site/ to web/www/
- **Reason:** the owner moved the site under web/; the check keeps its old reach by leaving web/www/
  out, as it left site/ out before.
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-5
- **Mechanism:** a path exclusion in the check's file scope.
