## 2026-11-19 · born · a test routes no outside address of its own; the fakes under web-tests/fakes/ answer
- **Reason:** 23 drivers each answered Google or jsDelivr with routes of their own; the owner asked
  for each outside system to be faked once, uniformly.
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-5
- **Mechanism:** a regex for a route on a literal outside address or an upper-case address constant;
  a reserved `.example` host, a test's own made-up outside, is left alone.

## 2026-12-02 · scope-changed · a study's tests/ split into algorithm-tests/ and web-tests/ (#1279)
- **Reason:** the owner split each study's tests by what they check; the paths and scans follow the folders.
- **Actor:** @missingbulb (owner).
- **Mechanism:** unchanged carrier; its path or file pattern now names both folders.
- **Landed:** #1279
