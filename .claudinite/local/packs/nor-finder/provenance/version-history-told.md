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

## 2026-12-16 · scope-changed · only the shell's web/ owes a line, and a line naming a study is refused (#1604)
- **Reason:** the owner decided a change inside one study is not told, and no study is named in the
  history.
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-5
- **Mechanism:** the same coded work check; it reads study names through the studies-stay-home
  matcher, so the two never disagree on what names a study.
- **Landed:** #1604

## 2026-12-21 · strengthened · a change adding a page tip names it; tip numbers are not words
- **Source:** the owner, on #1748 (feature-brings-tip).
- **Reason:** a tip added unlinked is missing from the history for good, as an untold change is.
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-5
- **Mechanism:** the same check, comparing the tips listed in the change's page scripts with the
  merge base's.

## 2026-12-22 · scope-changed · a tip moved with its file is not an added one
- **Source:** the dialog holding tip 15 moving to web/shell/ was refused as adding it.
- **Reason:** the merge base was read at the changed files' new paths alone, never at the old.
- **Actor:** Claude Code session, fixing main's checks for @missingbulb (owner).
- **Mechanism:** the same check, also reading the paths the change deletes.
