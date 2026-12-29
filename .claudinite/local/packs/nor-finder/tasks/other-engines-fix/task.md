# Fix what failed on Firefox and WebKit

The full test set runs nightly on Firefox and on WebKit, standing for Safari, in the Non-Chromium Browser Tests workflow
(`req/checks/other-engines`), and its last finished run failed. Make that run green again, in one pull request the owner
reviews.

**The run to fix** is the one this command prints, from the repository root; the work item carries no run, and needs
none. It exits 1 where that run failed, which is what you expect; where it exits 0, the run has passed since, and the
work is done with nothing to deliver.

```
python3 dev/tools/build/other_engines.py last OWNER/NAME
```

**An Opus subagent does the work**, whatever model you run on: these are browser engines' differences and races, where a
weaker model settles for the symptom. Start one with the Agent tool, `model: "opus"` and `run_in_background: false`, and
give it the run's URL, the item's `Target-branch:` and `Target-pr:`, and the steps below word for word. Fix nothing
yourself. When it returns, check that the pull request is open on the target branch and its body is as step 5 asks,
sending the subagent back for what is missing.

1. **Read what failed.** List the run's jobs and read each failed job's log, with this repository's `owner/name` and
   the run's id from its URL:

   ```
   gh api "repos/OWNER/NAME/actions/runs/RUN_ID/jobs?per_page=100"
   ```

   ```
   gh api repos/OWNER/NAME/actions/jobs/JOB_ID/logs
   ```

   A job cancelled or timed out names no failed test: find in its log the test it was running when it stopped.
   Where your branch already carries an open pull request of this task, read it first, and fix only what it does not.

2. **Reproduce each failure on its engine**, where the session can: the page tests' driver launches the engine
   `PW_ENGINE` names (`PW_ENGINE=firefox python3 -m pytest PATH::TEST`), and Playwright installs the
   engine's browser. Where it cannot, work from the log, and say so in the pull request.

3. **Fix the cause.** A bug the page has on that browser is fixed in the page, with its `Version-history:` line; a
   difference only the tests' harness meets is fixed on the testing surface. Never skip a test, mark it `flaky` or
   `chromium_only`, or loosen what it asserts to get the run green. A failure that comes and goes is found and fixed
   too, and shown stable under load. Where a failure's fix would change what the page does on Chrome, or is the
   owner's call, leave it out and name it in the pull request as a question.

4. **Keep Chrome green**: run the quick loop, naming each test you changed; the pull request's own run holds the rest:

   ```
   python3 dev/tools/test-image/quick.py --with PATTERN
   ```

5. **Open the pull request** and never merge it. Its body names the run, then each test that failed with its engine,
   what caused it and what fixed it, and each one left unfixed with why.
