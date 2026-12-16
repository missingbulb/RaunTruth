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

## 2026-12-11 · policy-changed · the weekly run also takes out the waits of a page test waiting over a fifth of its time
- **Source:** the owner: "a mechanism in our testing that identifies we have tests that waste time on
  waiting ... on a weekly run ... tests that spend more than 20% of their run time on wait", then, of
  where it runs: "the nightly runs do measurements ... and the weekly run does improvements? I want to
  avoid duplication of responsibilities between the solutions."
- **Reason:** the nightly Full tests run already prints every test's time, which this task reads; the
  wait ledger rides that same output (`req/checks/test-waits`), so one weekly run judges both.
- **Actor:** @missingbulb (owner), who approved the rule: over 20% and at least 0.5 s of debounce,
  sleep and poll, a declared unavoidable sleep apart; the agent fixes, an issue for what it cannot.
- **Mechanism:** code-work runs `waits.py measure` beside the times and hands its report to the agent
  with them.
- **Rejected:** a weekly task of its own (a second reader of the same run, owning half the same
  question).

## 2026-12-16 · reworded · a study's part of the tests' records is in its folder (#1604)
- **Source:** the owner chose "Split per study" for the test tools' records.
- **Reason:** `req/checks/study-records`: the records keep each study's part in
  `studies/<id>/test-records/`.
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-5
