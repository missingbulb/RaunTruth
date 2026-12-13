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

## 2026-12-13 · scope-changed · the line judged is the newest commit's, as the squash keeps
- **Reason:** the engine lists messages newest first, so the check judged the oldest line and
  blocked a branch whose newest line was fine.
- **Mechanism:** the coded check, ordering the messages by the commits they name.
- **Actor:** @missingbulb (owner), on PR #1516.
