## 2026-12-16 · born · the owner wanted unsupported cases listed, and the list to be tests
- **Source:** the triage of #1431 (two devices' simultaneous first settings save), which the owner
  declined to fix.
- **Reason:** the owner: "the best way to have such a list is to have a test that fails on the exact
  case you describe, but we tag the test as 'Unsupported scenario'"; corrected: "The test shouldn't
  be red. It should be green. The assertion should expect the 'wrong behaviour'." A test keeps the
  case's behaviour checked, so a change to it is seen.
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-5
- **Mechanism:** prose at the owner's declaration, which no check sees; the `unsupported` mark in
  pytest_ci.py refuses a mark without issue and reason, and test_census.py lists the marked tests.
- **Rejected:** a written list in the requirements; a strict expected-failure test (red until
  supported).
- **Retire when:** the owner keeps unsupported cases elsewhere.
