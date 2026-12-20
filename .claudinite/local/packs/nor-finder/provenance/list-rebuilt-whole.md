## 2026-12-13 · born · a list rebuilt whole on each redraw
- **Reason:** Open Image's chips and listing were made anew on every chip click, so the chip clicked
  lost the keyboard and the image chosen was chosen no more; the page had no shared way to keep a
  list's rows.
- **Actor:** @missingbulb (owner), in the kept-lists and once-per-set plan.
- **Model:** claude-opus-5-5
- **Mechanism:** a declared line check over the page's and the studies' page code, advisory: 39
  sites on the tree when it was born, most of them lists drawn once (stage steps, select options,
  SVG handles) that a regex cannot tell from a live one.
- **Rejected:** blocking with a baseline of today's sites - it would force the kept list where a
  rebuild costs nothing.
- **Retire when:** the page draws its lists through one renderer that keeps rows by key.

## 2026-12-14 · reworded · the fix names the redraw helper first (#1524)
- **Reason:** redraw keeps every unchanged row without a key per row, so it is the default fix;
  keptChildren stays for keyed rows.

## 2026-12-17 · scope-changed · the markup shape is setHTML over a mapped list (#1486)
- **Reason:** innerHTML is no longer written outside dom.js; a list rebuilt from markup now goes
  through setHTML.
- **Mechanism:** a regex, its innerHTML alternative replaced by setHTML's.

## 2026-12-20 · scope-changed · the site's own pages moved from site/ to web/www/
- **Reason:** the owner moved the site under web/; the check keeps its old reach by leaving web/www/
  out, as it left site/ out before.
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-5
- **Mechanism:** a path exclusion in the check's file scope.
