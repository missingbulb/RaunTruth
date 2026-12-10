## 2026-12-09 · born · GitHub's hosts are named in one file (#1370)
- **Reason:** the repo read for a study's model format and scorer needed one place that knows
  GitHub's addresses, as Drive's has.
- **Mechanism:** a declared check, blocking, scanning page code; a regex, since the rule is a
  token's absence outside one file.
- **Actor:** Claude on the owner's approved plan (#1370).
- **Model:** claude-sonnet-5-5
- **Landed:** #1370
