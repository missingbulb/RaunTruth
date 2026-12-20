## 2026-12-13 · born · page code makes elements with one el and escapes with one esc
- **Reason:** twelve copies of four element-helper shapes and of esc, each deciding properties or
  attributes, help or data-help, and which quotes to escape on its own.
- **Actor:** @missingbulb (owner), in the web/ restructure plan (G7, blocking by Q6); the marker
  dropped from the C3 review.
- **Model:** claude-opus-5-5
- **Mechanism:** a regex over page code for a helper or esc defined under one of the copies' names,
  the two homes excluded; a folder that may not reach web/base/ takes el from its caller.
- **Rejected:** matching any `createElement` wrapper by shape - a one-off wrapper is not a copy, and
  every name a copy used today is covered. A `made here:` marker exempting a copy - any line could
  opt out by saying so.

## 2026-12-17 · reworded · a study writes markup with shell.html, no longer escapes with esc (#1486)
- **Reason:** the shell stopped lending esc to studies.

## 2026-12-20 · scope-changed · the site's own pages moved from site/ to web/www/
- **Reason:** the owner moved the site under web/; the check keeps its old reach by leaving web/www/
  out, as it left site/ out before.
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-5
- **Mechanism:** a path exclusion in the check's file scope.
