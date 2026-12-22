## 2026-12-08 · born · the owner asked for a visual review at the end of every optimization cycle (#1332)
- **Source:** the owner, after the v6 old-versus-new review: "Please add this phase of visual human
  review of algorithm improvements whenever you end an optimization cycle."
- **Reason:** v6's gains (funnels cut, short joins) moved neither F nor caliber; only the
  whole-image diff let the owner call it an improvement.
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-5
- **Mechanism:** prose in RULES.md, the method in image-algorithm-development's exit: the end of a
  cycle is a judgment no file edit predicts, so neither a check nor a forced skill can fire on it.
- **Rejected:** a check that a version's PR carries a figure - it pins an artifact, not the owner's
  read.
- **Retire when:** the scorer grades everything a version can change, so the scores alone can carry
  the owner's judgment.
- **Landed:** #1332

## 2026-12-20 · moved · from the local pack nor-finder into the new local pack lab
- **Reason:** the owner gave the lab one home: its tooling in lab/, its rules, skills and task in a pack of their own.
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-5
- **Mechanism:** the same carrier and trigger, in the lab pack.
