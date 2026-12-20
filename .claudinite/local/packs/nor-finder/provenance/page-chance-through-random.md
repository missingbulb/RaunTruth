## 2026-12-20 · born · the page draws chance only from web/base/random.js, which page tests seed
- **Source:** the owner, triaging #1726 (two explorer walks of one seed parted at the tip card's
  random pick): "There should be no unseeded randoms in tests, there should be a "Random provider"
  that in tests is initiated statically (and in prod works randomly)", then "Obviously the
  explorer's run seeds should be random. I meant there shouldn't be randomness in the system under
  test."
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-5
- **Mechanism:** a declared check refusing Math.random, randomUUID and getRandomValues in the page's
  code and a study's, outside web/base/random.js; the fake fixed_chance.mjs serves that file seeded
  in every page test, and web-tests/test_fixed_chance_page.py proves the page's pick repeats.
- **Reason:** a source the check cannot see is chance no test fixes; one module is the seam the fake
  replaces whole.
- **Retire when:** the page draws no random value at all.

## 2026-12-20 · scope-changed · the site's own pages moved from site/ to web/www/
- **Reason:** the owner moved the site under web/; the check keeps its old reach by leaving web/www/
  out, as it left site/ out before.
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-5
- **Mechanism:** a path exclusion in the check's file scope.
