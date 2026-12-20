## 2026-12-20 · born · the diff's size kept near what the change means
- **Source:** the owner on PR #1711, choosing it from a backtest of main's commits.
- **Reason:** an edit inside a long line shows it whole twice; a 30-byte change in a 3 KB line costs
  more than three 40-byte lines (the owner). Backtest of main: at 1,000 bytes outside Markdown 52 of
  ~950 commits (5%) would have failed, each fixable by breaking the line. Markdown at 120, the house
  wrap: 100 would flag 40% of existing lines and force reflow.
- **Actor:** @missingbulb (owner).
- **Mechanism:** a coded check on the change's added and removed lines, blocking after its grace; a
  `Format-only:` commit trailer exempts a declared reformat.
- **Model:** claude-opus-5-5
