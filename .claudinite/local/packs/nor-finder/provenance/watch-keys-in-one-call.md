## 2026-12-13 · born · a page-state watcher registered once per key
- **Reason:** five controls watched one function under several keys by a loop or repeated calls,
  each a registration of its own, so one change of the page state drew them once per key. A review
  found it missed `shell.page.watch` (a study's only form), a for loop whose head holds a call, and
  `forEach`.
- **Actor:** @missingbulb (owner), in the kept-lists and once-per-set plan.
- **Model:** claude-opus-5-5
- **Mechanism:** a declared line check over the page's and the studies' page code, blocking; silent
  on the tree once the five moved to `page.watch([keys], fn)`, which the page state now runs once
  per set; it then widened, and a loop over several lines stays uncaught.
- **Retire when:** the page state no longer takes a watcher per key.

## 2026-12-20 · scope-changed · the site's own pages moved from site/ to web/www/
- **Reason:** the owner moved the site under web/; the check keeps its old reach by leaving web/www/
  out, as it left site/ out before.
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-5
- **Mechanism:** a path exclusion in the check's file scope.
