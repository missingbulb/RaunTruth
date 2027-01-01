## 2026-12-11 · born · a study's web/ split into model, parts and services (#1313)
- **Source:** step 1 of the plan for #1313, which gives each study's page code three layers.
- **Reason:** parts that import each other, write the shared object or listen to the log cannot be read, changed
  or timed alone; the crossings already there are listed for the studies' own steps to untangle.
- **Actor:** @missingbulb (owner), in #1313's decisions of 2026-12-11.
- **Mechanism:** a coded world check reading every script under a study's web/, the test study's included, for
  its place and its relative imports, against the pack's study-layer-crossings.txt, which also fails on a listed
  crossing no longer made; proved by weakening each branch and watching its test fail.
- **Retire when:** the layers are kept by something stronger, such as a bundler refusing the crossings.

## 2026-12-31 · scope-changed · a study is its logic and its panels (#1879)
- **Reason:** all a study's code runs in the sandbox, so it has no page module and no parts: its logic
  draws and answers what they did, using the model and the log and no panel. The rules on shared and
  on the page module's use of its parts had nothing left to hold.
- **Mechanism:** the folders are the layout's panels alone, a script named for the study is misplaced,
  and the logic names nothing of a page.
