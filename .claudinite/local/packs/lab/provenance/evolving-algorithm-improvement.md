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

## 2026-12-09 · reworded · step 3 ranks rows by recipe count
- **Reason:** an unattended round had no study images, and verifying the most-used docs row alone
  found a real gotcha (Bin... median).
- **Actor:** the improvement round for #1404, awaiting the owner's merge of #1405.
- **Model:** claude-sonnet-5-5
- **Landed:** #1405

## 2026-12-10 · reworded · a round judges its process change by what it cost
- **Source:** the owner asked to measure how long, how many tokens and how many interactions each
  improvement took.
- **Reason:** the census counts what the process built, never what a kept gain cost; the session's
  cost is readable through the commit trailer.
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-5

## 2026-12-16 · trigger-changed · the description cut to its trigger
- **Reason:** past skill-description-length's 30 words; the method stays in the body.
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-5
- **Mechanism:** the description, unchanged as the carrier.

## 2026-12-16 · reworded · what is one study's - readings, its to-try items - lives in that study's lab/ (#1604)
- **Source:** the owner: "dev/tools that help algorithms should not reference specific studies".
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-5
- **Landed:** #1604

## 2026-12-20 · moved · from the local pack nor-finder into the new local pack lab
- **Reason:** the owner gave the lab one home: its tooling in lab/, its rules, skills and task in a
  pack of their own.
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-5
- **Mechanism:** the same carrier and trigger, in the lab pack.

## 2026-12-29 · trigger-changed · a round starts from what was added, and does no upkeep
- **Source:** the owner on #1814: let the run "only add new things based on things that were
  meaningfully added between runs, and not just do random housekeeping for us".
- **Reason:** the standing verify, scouting, list-rehash and process-review steps always found
  something small to do. The dictionary's 63 docs-level rows were read in one go instead.
- **Actor:** @missingbulb (owner).
- **Mechanism:** the same skill; its description drops scouting and rehashing as triggers.
- **Retire when:** the weekly task is dropped.

## 2026-12-29 · reworded · a round grows the shared tricks alone, and tries nothing on a study
- **Source:** the owner, asked whether to drop the step that tried additions on studies' images:
  "Tricks only".
- **Reason:** the owner wants no weekly work on each study's algorithm; no scheduled round had ever
  fetched a study's image.
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-6
- **Mechanism:** the same task and gate, which a study's change still opens, new tricks coming from
  new versions.
- **Rejected:** dropping the round whole.
