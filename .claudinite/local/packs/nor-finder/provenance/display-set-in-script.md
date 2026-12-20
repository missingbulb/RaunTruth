## 2026-12-13 · born · a display or pointer-events set from page script
- **Reason:** eight lines of page script set a part's display or pointer-events inline, which
  outranks every stylesheet rule, so the base rule hiding what carries hidden could not reach those
  parts and a fold had to be excepted from it by its inline style.
- **Actor:** @missingbulb (owner), in the web/ restructure plan (G8, blocking by Q6).
- **Model:** claude-opus-5-5
- **Mechanism:** a declared line check over the page's and the studies' page code, blocking; an
  assignment only, so reading or comparing a part's inline display stays free, and a custom property
  set from script is not one.
- **Rejected:** every `.style.X =` - a measured height or a transform computed in script is
  presentation script must set; only the two that decide whether a part shows or is touched are
  owned by the stylesheet.
- **Retire when:** never while the page's script and stylesheets are separate files.

## 2026-12-20 · scope-changed · the site's own pages moved from site/ to web/www/
- **Reason:** the owner moved the site under web/; the check keeps its old reach by leaving web/www/
  out, as it left site/ out before.
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-5
- **Mechanism:** a path exclusion in the check's file scope.
