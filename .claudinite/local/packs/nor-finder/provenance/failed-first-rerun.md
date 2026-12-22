## 2026-12-22 · born · a fixed failure's hidden next one reached by rerunning the failed tests
- **Source:** the owner, to the session: "I actually don't mind many cases in one test if it
  shortens the run and simplifies the suite. If you have a failing test that "hides" another failure
  because the first failure prevented from getting to the second - that's quite all right - you just
  need better tools that once you fix an error in a test - your quick loop runs just the previously
  failed tests, and you'll get to the next error super quickly."
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-5
- **Mechanism:** prose with the literal command, at the moment a session fixes a failure; `quick.py
  failed` (req/checks/quick-loop/failed) carries the rerun. quick-loop-while-working and
  long-test-shortened said neither half.
- **Retire when:** the quick loop itself starts from the tests that failed last.
