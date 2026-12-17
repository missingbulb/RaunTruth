## 2026-12-17 · born · the owner asked that test timing not be re-derived each pass
- **Source:** owner, 2026-12-17: "the timings and measurements you do should either be made into a
  skill or to persist to the repo the tools and measurements so that next time we could start from a
  more advanced point."
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-5
- **Mechanism:** a workflow skill, loaded by its description when a test-speed pass starts; its
  tools (`waits.py groups|blocks|record`, the ledger's `WAIT_LEDGER_WHERE`) and its trend file carry
  the mechanics. the skill's description.
- **Retire when:** the test-balance task measures and reports these breakdowns on its own.
- **Reason:** skill-description-length advised it ran past 30 words.
- **Landed:** #1646
