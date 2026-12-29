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

## 2026-12-22 · policy-changed · the agent reads the failed run itself, and an Opus subagent does the fixing
- **Source:** missingbulb/RaunTruth#1765, whose agent stopped for want of the run; the owner, in a
  session: "I think the session needs to run in an Opus subagent, sonnet might not do a good job
  with other browser error fixes."
- **Reason:** the hand-off never shows a worker's `reason`, so the run the task said it named
  reached no agent; and the session starts on the routine's model, Sonnet, whatever `agent_model`
  says.
- **Actor:** @missingbulb (owner).
- **Model:** Claude.
- **Mechanism:** `task.md` names the command the worker itself gates on, so both read one run.
- **Rejected:** starting a new run and waiting on it, since the night's failed run already stands.
- **Retire when:** the hand-off carries the reason, and a session starts on its task's
  `agent_model`.

## 2026-12-23 · reworded · checks Chrome by the quick loop with the changed tests named
- **Reason:** `quick.py affected` is gone; the pull request's own run holds the rest.
- **Actor:** @missingbulb (owner).
