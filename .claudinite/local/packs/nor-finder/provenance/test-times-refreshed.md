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

## 2026-12-01 · reworded · the runners run named groups, evened by hand from the totals
- **Reason:** the owner asked for runners named for what they test; shard.py no longer splits by
  time, so the refresh ends in moving a file between groups. the Full tests run now prints every
  test's time, so the first refresh needs no commit of its own.
- **Actor:** @missingbulb (owner).

## 2026-12-01 · reworded · the test times file renamed long_test_durations.json (#1263)
- **Reason:** it now holds only the tests over a quarter second; the path followed the file.
- **Actor:** @missingbulb (owner).
- **Landed:** #1263

## 2026-12-16 · reworded · a study's part of the tests' records is in its folder (#1604)
- **Source:** the owner chose "Split per study" for the test tools' records.
- **Reason:** `req/checks/study-records`: the records keep each study's part in
  `studies/<id>/test-records/`.
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-5

## 2026-12-16 · reworded · the start reads main's file, refreshed weekly by test-balance
- **Reason:** `shard.py measure` is gone: no Tests run prints every test's time any more, and the
  weekly test-balance task runs every test itself and lands the times, so the start reads main's
  file and wakes the task where it is stale.
- **Actor:** @missingbulb (owner).
