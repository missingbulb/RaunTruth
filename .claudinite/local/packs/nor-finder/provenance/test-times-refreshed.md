## 2026-11-30 · born · refresh the shard times at both ends of a tests-speed session (#1246)
- **Source:** owner, on #1246: "when we do a tests optimization session - it seems like you should
  always start and end with this refreshing durations run".
- **Reason:** durations.json had drifted (test_truth_tasks recorded 0.3 s, took ~140 s), so one
  runner ran 4:48 against 2:23; refreshing cut the slowest runner to 2:54. the owner moved the PR
  set to four runners; the rule holds for any count.
- **Actor:** @missingbulb (owner).
- **Mechanism:** prose in nor-finder, keyed to the session's act; no check can see that a timing
  file has drifted from runs it never read.
- **Retire when:** CI writes the times itself from every run, so no session refreshes them.
