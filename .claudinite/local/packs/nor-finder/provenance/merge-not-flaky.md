## 2026-12-12 · born · a re-run's green merged a pull request whose test had turned flaky
- **Source:** #1433 merged after a one-time CI re-run cleared an unexplained count failure; main
  then went red on tests that combination had not run together.
- **Reason:** the owner: "when tests become flaky in a PR - it's basically never ok to merge that
  with[out] fixing and making sure it's stable."
- **Actor:** @missingbulb (owner).
- **Mechanism:** prose under Merging, since merging is a judgment no check sees whole; the re-run
  itself is caught by rerun-is-not-a-fix.
- **Retire when:** CI itself refuses to merge a head whose checks needed a re-run.
