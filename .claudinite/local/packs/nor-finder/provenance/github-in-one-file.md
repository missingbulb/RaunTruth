## 2026-12-09 · born · GitHub's hosts are named in one file (#1370)
- **Reason:** the repo read for a study's model format and scorer needed one place that knows
  GitHub's addresses, as Drive's has.
- **Mechanism:** a declared check, blocking, scanning page code; a regex, since the rule is a
  token's absence outside one file.
- **Actor:** Claude on the owner's approved plan (#1370).
- **Model:** claude-sonnet-5-5
- **Landed:** #1370

## 2026-12-13 · scope-changed · web/shared/ split into base/, formats/, storage/, models/ and shell/
- **Reason:** the files the check names or exempts moved with the split; the paths follow them.
- **Mechanism:** unchanged, the paths repointed.
- **Actor:** @missingbulb (owner), in the web/ restructure plan.
- **Model:** claude-opus-5-5

## 2026-12-20 · scope-changed · the site's own pages moved from site/ to web/www/
- **Reason:** the owner moved the site under web/; the check keeps its old reach by leaving web/www/
  out, as it left site/ out before.
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-5
- **Mechanism:** a path exclusion in the check's file scope.
