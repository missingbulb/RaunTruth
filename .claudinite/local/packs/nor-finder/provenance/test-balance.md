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

## 2026-12-16 · policy-changed · the task runs every test itself for its times, map and waits
- **Source:** the owner: "If it's a weekly task that uses the file access map - why not have just
  that weekly task generate the data for itself, and simplify all other runs? I don't mind once a
  week running all tests once more."
- **Reason:** the nightly Tests run existed only to record the times and the map for this task; with
  it gone, Tests is one thing on every push, and the data comes from the one run that reads it. the
  records keep each study's part in `studies/<id>/test-records/`, so the run's commit names those
  files beside the shared ones.
- **Actor:** @missingbulb (owner), who approved `packages: write` on the executor job for the image
  pull. @missingbulb (owner).
- **Mechanism:** code-work pulls main's Chromium test image, runs every test with `--durations=0`
  and `TEST_READS`, writes `long_test_durations.json` and the folded map, commits them on the target
  branch and hands the shard and waits reports to the agent. the worker's committed paths.
- **Rejected:** keeping the nightly recording and only moving the download (two runs owning one
  measurement).
- **Model:** claude-opus-5-5

## 2026-12-16 · policy-changed · the check step no longer runs quick.py check
- **Reason:** the owner dropped the quick loop's CI budget check; a green quick loop over its minute
  says so itself.
- **Actor:** @missingbulb (owner).
- **Mechanism:** task.md's check step runs the group tests alone.

## 2026-12-16 · policy-changed · auto-merge covers each study's test records
- **Reason:** #1604 moved each study's test times and read map into its own `test-records` folder,
  so the policy covering `dev/tools/test-image` alone held every weekly pull request (#1635) for
  review.
- **Actor:** @missingbulb (owner), in the 2026-12-16 issue triage.
- **Mechanism:** task.json's `automerge` names each study's `test-records` folder beside
  `dev/tools/test-image`; a new study's folder is outside it until added.
- **Model:** claude-opus-5-5

## 2026-12-20 · policy-changed · the times arrive only on an uneven week
- **Reason:** each weekly refresh rewrote nearly every time with noise; the worker now drops them
  when the groups are even, and writes a time only where it moved 2x.
- **Actor:** @missingbulb (owner), choosing the 2x band.
- **Mechanism:** worker.mjs restores the durations files on an even week.
- **Model:** claude-opus-5-5

## 2026-12-21 · policy-changed · runners split themselves by CPU seconds; no regrouping
- **Reason:** the runners are now the owner's named areas split automatically into seven by each
  test's CPU seconds, so the weekly regroup has nothing to decide; the task keeps the refresh and
  the waits, and delivers the costs every week.
- **Actor:** @missingbulb (owner), choosing "areas, ~7 runners".
- **Mechanism:** worker.mjs records CPU costs (`cpu_cost.py`) and reports `shard.py totals`; task.md
  drops the regroup and naming steps.
- **Rejected:** keeping a 2x-moved wall-time band for regrouping: wall time under a saturated runner
  measures waiting, not cost.
- **Model:** claude-opus-5-5

## 2026-12-22 · policy-changed · one class for every study's test records, no study named
- **Reason:** the policy listed each study by name, which `studies-stay-home` advises against, and a
  new study's records would have parked the run until someone added it.
- **Mechanism:** `study-test-records` in the pack's `merge-rules.json`:
  `studies/<any>/test-records/`.
- **Rejected:** `under:studies`, which would let a study's code land unreviewed.

## 2026-12-23 · policy-changed · the read map leaves this task and the repo
- **Source:** the owner: "we need to find a different storage for those files. I don't want them in
  the repo."
- **Reason:** the quick loop reads another map, recorded daily by test-read-map.
- **Actor:** @missingbulb (owner).
- **Mechanism:** worker.mjs records times and costs alone.

## 2026-12-30 · reworded · eight runners, the page-cost tests having one of their own (#1883)
- **Reason:** what runs beside those tests moves their numbers.
- **Landed:** #1883
