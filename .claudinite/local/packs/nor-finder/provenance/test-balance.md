## 2026-12-01 · born · a weekly run keeps the test runners' groups even and named
- **Source:** the owner: "there should be a weekly test improvement run. One of the key things it
  can do is remeasure test durations for balancing, check that the tester groups timings aren't more
  than 20% more than the average, and if it is - rebalance again and find a good mix of balanced
  groups plus a good groups name." the owner: "Please choose a shorter runner names. Key words, not
  sentences."
- **Actor:** @missingbulb (owner), who approved the weekly read of the Full tests job's log and the
  pull request merging itself under dev/tools/test-image.
- **Mechanism:** a scheduled task: code-work measures and checks the 20% bound with shard.py,
  deterministic; only an uneven week hands the regrouping and naming to an agent, a judgment no rule
  makes.
- **Rejected:** a test run of the task's own to time things (a full run's minutes every week, where
  main's Full tests run already times every test).
- **Retire when:** the runners are no longer split by named groups.

## 2026-12-01 · reworded · the test times file renamed long_test_durations.json (#1263)
- **Reason:** it now holds only the tests over a quarter second; the path followed the file.
- **Actor:** @missingbulb (owner).
- **Landed:** #1263

## 2026-12-11 · policy-changed · the weekly run also takes in the map of what each test read, and delivers every week
- **Source:** the owner approved the quick loop picking long tests by a recorded map, "refreshed by
  the weekly test-balance task alongside durations".
- **Reason:** the quick loop reads the times and the map from the repo, so both must land weekly,
  not only in a week the groups are uneven.
- **Actor:** @missingbulb (owner).
- **Model:** claude-fable-5-2
- **Mechanism:** code-work measures both (shard.py, reads.py) and always hands off; the agent
  regroups in an uneven week and delivers the fresh files in any. the map comes from the artifact
  the nightly Full tests run uploads.
- **Rejected:** the worker opening the pull request itself in an even week (a path no run here has
  exercised).
