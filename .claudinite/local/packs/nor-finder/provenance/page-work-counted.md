## 2026-11-26 · born · the settings save was work idle() could not see
- **Source:** web/shell/account.js's debounced save and its sync, counted nowhere until #1140; idle()
  returned with the file still holding the old value (the failing check in
  web-tests/account_driver.mjs).
- **Reason:** idle() is only as true as what the page counts; the harness fails an idle page with an
  outside call on its way, which catches a call but not a timer still waiting.
- **Actor:** @missingbulb (owner), in the session of pull request #1140.
- **Model:** claude-fable-5-2
- **Landed:** #1140
- **Mechanism:** prose for the author of page code; web/base/pacing.js counts every debounce, and idle()
  names an uncounted outside call.
- **Retire when:** no page work can start outside web/base/pending.js.

## 2026-12-08 · scope-changed · the page's files moved into web/shared/, web/study/ and web/study-management/ (#1320 step 3)
- **Reason:** the paths it names followed the move; earlier entries name the new paths too, since a
  deleted path fails reference-integrity.
- **Actor:** @missingbulb (owner), in #1320's plan.
- **Mechanism:** unchanged; only the paths it names moved.

## 2026-12-13 · reworded · the pending module's path follows web/shared/'s split
- **Reason:** the pending module moved from the split shared folder into web/base/.
- **Actor:** @missingbulb (owner), in the web/ restructure plan.
- **Model:** claude-opus-5-5
