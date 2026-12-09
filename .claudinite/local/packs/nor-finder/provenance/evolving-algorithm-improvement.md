## 2026-12-09 · born · the weekly round that improves the improvement process
- **Source:** owner: "the optimization target here is not to get better algorithms, but to get to a
  better optimization process skill. Moreover- I want this to run weekly and see what we gain. The
  list of 'thing we tried and potential things to try in the future' should be a live list we
  rehash, add, drop and maintain."
- **Mechanism:** a workflow skill run by the weekly improvement-round task and by hand; the live
  list, run log and census in dev/tools/improvement/, their shape held by its test. The round's last
  step amends this skill and the three it feeds, at most two changes, so the process is what each
  round optimizes.
- **Rejected:** folding it into mutating-an-algorithm, whose sweep optimizes one study's algorithm,
  not the process.
- **Retire when:** the round's runs.yaml entries show no gain and no process change for several
  weeks running.
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-5

## 2026-12-09 · changed · verify rows most-used first, and a round without images verifies
- **Source:** the round of 2026-12-09, run unattended with no `RAUNTRUTH_STUDY_*` value, so no study
  try was possible; the verify step alone found a real gotcha (Bin... median) in one pass.
- **Mechanism:** step 3 of the skill names how rows are chosen and what a round without images does.
- **Rejected:** a script that ranks rows; a one-line count is enough.
- **Retire when:** step 3's ranking no longer changes which rows a round reads.
- **Actor:** Claude, in the scheduled improvement round for #1404.
- **Model:** claude-sonnet-5-5
