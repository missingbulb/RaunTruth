## 2026-11-26 · born · a listener attached after the answer hung a driver for its whole bound
- **Source:** #1114: memory_page_driver.mjs looked for the page's worker frame by frame and attached
  its listener after the first answer had come; 240 s with no output, run 45191796682.
- **Reason:** a lost wake-up is silent, and nothing in the wait says it was missed.
- **Actor:** @missingbulb (owner), in the session of pull request #1140.
- **Model:** claude-fable-5-2
- **Landed:** #1140
- **Mechanism:** prose: which listener belongs to which action is not a line's property.
- **Retire when:** never while tests wait on events.

## 2026-12-13 · converted · a wait awaited where it starts became the listener-after-action check (#1488)
- **Source:** the prose-to-checks sweep (#1480), re-asking the earlier "not a line's property" verdict.
- **Reason:** the form that starts listening too late, a wait awaited where it is started, is a line's
  property after all; the prose stays whole, since which listener belongs to which action, and a
  listener started after a click without being awaited there, are still judgment the check cannot see.
- **Actor:** claudinite/prose-to-checks-sweep
- **Mechanism:** `listener-after-action`, a declared line check over the tests, blocking; declared
  because a pattern over lines says it.
- **Retire when:** never while tests wait on events.

## 2026-12-16 · reworded · listener-after-action's failure message cut to its one clause (#1488)
- **Reason:** the message ran 36 words, past the 32 that declared-check-messages allows.
- **Actor:** @missingbulb (owner), asked to fix the pull request.
- **Model:** claude-opus-5-5
- **Landed:** #1488
