# Take out the tests' waits

Each pull request runs its tests on seven runners side by side, split by the subject areas
`dev/tools/test-image/groups.json` names and weighed by each test's CPU seconds in `cpu_costs.json`. A page test
that spends its time waiting holds every runner it lands on.

1. **Read the week's run.** The target branch already holds `long_test_durations.json`, `test_reads.GENERATED.json`
   and `cpu_costs.json` (the shell's and each study's under `studies/*/test-records/`, a cost rewritten only where it
   moved by half or more) from a full run of every test on main. The Context's reason carries three reports from that
   run: each runner's CPU seconds; the page tests waiting over a fifth of their time (`req/checks/test-waits`); and
   where each test length's time goes. Check out the target branch.

2. **Take out the waits.** For each test the waits report named, read where its time went in it and replace
   each wait with what it stands for: a debounce the page held, with a wait on its outcome (`idle(page)`) or, where the
   case checks the delay itself, `realWorldClock(page).tick(ms)` (`web-tests/world.mjs`); a sleep or a poll, with the
   event it waits for, `held()` for a stand-in's answer, or `ctx.clock`. Run each test you changed, and confirm with
   `waits.py report` on that run that it no longer waits over the line. A wait you find no way to take out gets an
   issue of its own, searched first by the test's name, saying what it waits on and why that has no event.

3. **Check.** The runner tests pass:

   ```
   python3 -m pytest dev/tools/test-image/test_shard.py -q
   ```

4. **Deliver.** Commit the tests you changed on the target branch, over the week's times, costs and map, and open
   the pull request there. Its body lists each test whose waits were taken out, its seconds before and after, and
   the issue filed for each one that was not. Where the report named none, the pull request carries the week's
   times, costs and map alone. A runner standing far above the others is told in the body as a question to the
   owner, whose areas they are to split or name, never regrouped by you.
