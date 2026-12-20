## 2026-12-20 · born · the diff's size kept near what the change means
- **Source:** the owner on PR #1711, choosing it from a backtest of main's commits.
- **Reason:** backtest of main: 9 of ~950 commits (1%) failed it, each a reorder, renumbering or
  re-measure.
- **Actor:** @missingbulb (owner).
- **Mechanism:** a coded check on the change's added and removed lines, blocking after its grace; a
  `Format-only:` commit trailer exempts a declared reformat.
- **Model:** claude-opus-5-5
