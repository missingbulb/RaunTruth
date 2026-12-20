## 2026-12-20 · born · a file a tool writes changes one line per fact
- **Source:** the owner on PR #1711: "a minor change and causes a huge diff... due to sorting of
  large data blobs, which could have caused a minor change if they were line-separated, or
  renumbering of many items".
- **Reason:** a review of main's history found 31% of changed lines in generated files, and edits of
  existing tool-written files shown at 3-35% waste; positional set ids and long packed lines were
  the cause.
- **Actor:** @missingbulb (owner).
- **Mechanism:** prose for the writer's choices; the checks `diff-amplified` and `long-line-added`
  catch the outcome.
- **Rejected:** hiding such files from diffs with `linguist-generated`, which hides the cost from
  review without lowering it.
- **Retire when:** both checks run a quarter with no finding on a tool-written file.
- **Model:** claude-opus-5-5
