## 2026-12-19 · born · each feature brings its tip to the empty viewer
- **Source:** the owner, as the empty viewer's tips were built: "Please make sure that future added
  features creation would also add/update their tips."
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-5
- **Mechanism:** a page test for keys (every declared key retired by a tip,
  `web-tests/test_tips_cover_keys.py`); prose for every other feature, whose teaching a check cannot
  see.
- **Retire when:** the empty viewer no longer shows tips.

## 2026-12-21 · reworded · a tip only where it is worth one, and linked from the version history
- **Source:** the owner, on #1748: "when we add a new feature - we contemplate if there's a
  worthwhile tip that should also be added, and when there is we both add it, and also we add it to
  the version history list".
- **Reason:** not every feature earns a tip; the one that does is linked from the history. the rule
  spelled how `(tip N)` links the tip; the writing-version-history skill owns that.
- **Actor:** @missingbulb (owner). Claude session, for the owner.
- **Model:** claude-opus-5-5
- **Mechanism:** the naming is checked by `version-history-told`; whether a tip is worth adding
  stays prose, a judgment.
