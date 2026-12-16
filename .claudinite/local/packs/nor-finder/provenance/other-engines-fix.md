## 2026-12-16 · born · Firefox and WebKit left the per-change and nightly Tests runs for a nightly run of their own, fixed by a daily agent
- **Source:** the owner, in a session: "remove the execution of those WebKit and Firefox tests from the regular CI or
  tests workflow, and move them to a different workflow that tests only them ... run nightly ... a precondition that
  the regular tests have passed ... a Claude night task that checks if the last execution of these Firefox and WebKit
  tests failed, and if so, spawn an agent to fix those tests ... No automerge."
- **Reason:** the other engines' failures and flakes held up work nobody does outside Chrome; met daily, they no longer
  lengthen the feedback loop.
- **Actor:** @missingbulb (owner).
- **Model:** Claude.
- **Mechanism:** a scheduled task whose code-work reads the Other engines workflow's last finished run and hands off
  to an agent only where it failed; the workflow follows a green scheduled Tests run through `workflow_run`, so it
  needs no cron of its own. No issue is filed for a failure: the task reads the run itself.

## 2026-12-16 · reworded · the workflow it reads is named Non-Chromium Browser Tests
- **Source:** the owner, in a session: "\"Other engines\" action should be called \"Non-Chromium
  Browser Tests\"".
- **Reason:** the workflow's name says which browsers it runs; the task's text names it as it is now
  called.
- **Actor:** @missingbulb (owner).
- **Model:** Claude.
