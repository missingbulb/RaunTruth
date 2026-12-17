## 2026-12-11 · born · a long test is shortened into the quick tier, or says why it is long
- **Source:** the owner's approval of 2026-12-11, on the tests' speed, as the session's brief gave it: a test over
  1 s is shortened toward under 3 s so it joins the quick tier, or says on its line why it cannot.
- **Reason:** the quick loop covers a scenario only through the tests short enough to be in it; 29
  tests sat at 1-3 s and 22 at 3-5 s when it was set.
- **Actor:** @missingbulb (owner).
- **Model:** claude-fable-5-2
- **Mechanism:** prose keyed to writing the test: its time is known only once it has run, and
  whether it can be shortened is a judgment; `quick.py list` names the tests nearest the tier.
- **Rejected:** a check on the times file (it would fire on every long test there is, and on none
  being written).
- **Retire when:** no test takes over a second, or the quick loop no longer goes by a test's time.
