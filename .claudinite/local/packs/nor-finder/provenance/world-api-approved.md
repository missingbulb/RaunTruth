## 2026-12-22 · born · a new fake or world API is asked for first
- **Source:** the owner, 2026-12-22: "It would be good to get explicit permission to make major
  changes to world. Either a new fake or a new API."
- **Reason:** world.mjs is what every page test is allowed to reach, so widening it widens what
  passes as plain arrange-act-assert; no rule asked for world API (network-calls-approved covers
  calls, fakes-for-outside-systems only fakes).
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-5
- **Mechanism:** prose: whether a change is new world API is a judgment at planning time no check
  can make before the code exists; tests-aaa-or-explained's hand-kept kit list keeps the check from
  trusting a module the owner has not approved.
- **Retire when:** world.mjs is no longer the one surface page tests arrange through.
