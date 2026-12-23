## 2026-12-11 · born · the loop a session works in is the quick tier, not the suite
- **Source:** the owner's approval of 2026-12-11, on the tests' speed, as the session's brief gave it: the inner
  loop while working is the quick tier, the long tests of the scenario being changed named with it, and the full
  suite in the background once that is green. sessions had run the whole set, seven minutes here, or
  `-m "not full"`, which runs almost no page scenario, as their loop.
- **Reason:** 93 of 1369 tests held 92% of the time; the short ones run in about 40 s on four cores.
- **Actor:** @missingbulb (owner).
- **Model:** claude-fable-5-2
- **Mechanism:** prose keyed to running tests, over the command that carries the tier (quick.py) and
  the guard that refuses its wider run in the foreground (suite-in-background); which run a moment
  calls for is a judgment no check sees.
- **Rejected:** a `slow` mark set by hand (it rots; the times file is measured); refusing a
  foreground suite alone (it says where to run the suite, not what to run instead).
- **Retire when:** the whole set runs in about a minute, so there is no shorter loop to choose.

## 2026-12-23 · strengthened · the loop runs after each edit worth checking, and the whole set is the pull request's
- **Source:** the owner: "if we have a loop that runs most tests or anything upwards of 5 minutes,
  then it doesn't provide any value over running CI on GitHub. We need to create a quick loop that
  runs in under a minute."
- **Reason:** in three sessions 66 of 77 runs were tests picked by hand, about 11 s each; the loop
  now takes as long as those for most changes.
- **Actor:** @missingbulb (owner).
- **Rejected:** a loop with no map (54 s whatever the change); `quick.py affected`, which mostly ran
  nearly the whole set.
