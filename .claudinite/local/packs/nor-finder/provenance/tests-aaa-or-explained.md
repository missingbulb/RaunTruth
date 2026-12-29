## 2026-12-22 · born · a page test is plain arrange-act-assert, or says how it works
- **Source:** the owner's AAA definition, approved in the session of 2026-12-22; then, the same day:
  "the differentiation between AAA and how it works should apply only to playwright tests. That
  means that each test is either playwright-AAA, playwright-other, or the other types of tests that
  we have".
- **Reason:** the owner wants the difference between a plain page test and a mechanism codified, so
  only a mechanism owes an explanation; non-browser tests (check tests, Node and Pyodide units, repo
  scans, tooling) are only categorised, since their blocks explained nothing a reader needed.
  re-export targets imported directly let a test skip the world, a helper a page driver imports
  counts as the driver (unjudged, its raw page calls made drivers look plain), and
  test_study_runs.py's fixtures are the Python side of the world. The check judges behaviour, not
  spelling: namespace and destructured calls, optional calls, spreads, Object.assign, look()'s
  Node-side arguments, stdlib and Date methods, nested-parenthesis definitions alike.
- **Actor:** @missingbulb (owner); the AAA integration run, for @missingbulb (owner).
- **Model:** claude-opus-5-5
- **Mechanism:** a coded check reading imports and calls against allow-lists (world.mjs and what it
  hands on, a person's page verbs, read-only code in the page), never run time or counts, which
  would make the label flaky; a "How it works:" block in a driver's header explains a mechanism,
  and an instrument under web-tests/instruments/ explains it once for its users. Each pytest file's
  category (playwright-aaa, playwright-other, node-pyodide, process, repo-scan, node-unit,
  python-unit, the first that holds) is derived from its imports and the drivers it runs, and the
  check names each census line missing or stale, since a check may write nothing. It blocks at
  once: every test passes it. The run's PW_ENGINE is read like its arguments. The kit list stays
  hand-kept, world API being the owner's to approve.
- **Rejected:** a blacklist of mechanism modules, which misses a new one; a holdout list, the owner
  asking every test to conform in the change; device and page-load limits, counted in the census as
  pointers only; trusting every module world.mjs re-exports automatically (the owner wants each
  world change approved); letting a helper's own "How it works:" block clear its importers.
