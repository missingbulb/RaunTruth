## 2026-11-30 · born · the Tests workflow's version-history job moved into a work check
- **Source:** the owner: "the version-history test should not be testing the past commits, just a
  pending commit. I wanted you to create a claudinite-check-the-work test that would run on the
  current pending changes".
- **Actor:** @missingbulb (owner).
- **Mechanism:** a coded work check, blocking: it runs at the session's Stop on the pending change,
  before any commit, and in CI through cn check work-and-world. Since dates from the CI job's start,
  2026-11-04, so no grace period opens a gap the job used to cover.
- **Rejected:** keeping the CI job beside it (two copies of one rule); a Python check in
  version_history.py (no work-check entry point).
- **Retire when:** the page's history is no longer told per pull request.
