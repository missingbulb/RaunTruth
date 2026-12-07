## 2026-11-13 · born · frame waits go through one helper
- **Reason:** nineteen copies of a double-frame wait across the drivers, each choosing its own
  count.
- **Actor:** @missingbulb (owner), from the timers review.
- **Model:** claude-opus-5-5
- **Mechanism:** a regex over the test dirs, the helper's file excluded; frame waits are
  deterministic, so confining them is enough.

## 2026-12-02 · scope-changed · a study's tests/ split into algorithm-tests/ and web-tests/ (#1279)
- **Reason:** the owner split each study's tests by what they check; the paths and scans follow the folders.
- **Actor:** @missingbulb (owner).
- **Mechanism:** unchanged carrier; its path or file pattern now names both folders.
- **Landed:** #1279
