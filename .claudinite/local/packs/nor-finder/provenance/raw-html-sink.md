## 2026-12-17 · born · markup reaches the page only through html (#1486)
- **Source:** #1486, filed by the owner.
- **Reason:** every string sink trusted its author to remember esc; with html and setHTML in place,
  any sink left is a place that skipped them.
- **Actor:** @missingbulb (owner).
- **Mechanism:** a declared world check over web/ and studies/*/web/, every string-to-markup sink
  but dom.js's own; html called as a function is refused too, since its static parts would then be
  any string.
- **Retire when:** the browser's own Sanitizer or Trusted Types enforce the same on every page.

## 2026-12-20 · scope-changed · the site's own pages moved from site/ to web/www/
- **Reason:** the owner moved the site under web/; the check keeps its old reach by leaving web/www/
  out, as it left site/ out before.
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-5
- **Mechanism:** a path exclusion in the check's file scope.

## 2026-12-31 · scope-changed · srcdoc written in the page's own HTML is let be (#1883)
- **Reason:** the owner wanted a study's frame written as static HTML, not by a script; the word
  there is no string put on the page. A script writing srcdoc is found as before, one inside an HTML
  file too.
- **Actor:** @missingbulb (owner).
- **Mechanism:** the word is looked for in scripts alone; in HTML files, only as a script would
  write it.
- **Landed:** #1883
