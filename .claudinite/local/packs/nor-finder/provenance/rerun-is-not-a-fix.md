## 2026-12-12 · born · a CI re-run is the moment a flaky test gets waved through
- **Reason:** carries merge-not-flaky to the act that clears a flake by luck.
- **Actor:** @missingbulb (owner).
- **Mechanism:** a declared Bash guard on a command that re-runs an Actions run or job, advising
  only: a re-run to compare against main stays allowed (pre-existing-same-failure).
- **Retire when:** merge-not-flaky retires.
