## 2026-11-19 · born · a deadline written as a number guesses how long one wait may take
- **Source:** #935's deadline-literal item, taken up on #1025 at the owner's word; 935 asked it to
  land warn-only first.
- **Reason:** 212 numeric deadlines, each a guess a slow runner must have raised by hand; one name
  per kind is answered in one place.
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-5
- **Mechanism:** a declared line check over the tests, advising; web-tests/deadlines.mjs holds the
  kinds, STEP the first (the 45 default timeouts moved onto it).
- **Retire when:** never while tests drive a page; raise it to block once the advisories reach zero.

## 2026-12-02 · scope-changed · a study's tests/ split into algorithm-tests/ and web-tests/ (#1279)
- **Reason:** the owner split each study's tests by what they check; the paths and scans follow the folders.
- **Actor:** @missingbulb (owner).
- **Mechanism:** unchanged carrier; its path or file pattern now names both folders.
- **Landed:** #1279

## 2026-12-16 · severity-changed · the advisories reached zero
- **Reason:** every numeric deadline in the tests now names its kind, as the retire-when line
  planned.
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-5
- **Mechanism:** the same declared line check, now blocking.
