## 2026-12-08 · born · sessions waited on whole suite runs to see any failure
- **Source:** the owner: a session running the tests locally saw every failure only once the run
  ended, so it could not start on an early one.
- **Actor:** @missingbulb (owner).
- **Mechanism:** an action guard on Bash: a foreground run is the moment the rule applies, so it is
  refused there; pytest_ci.py prints each failure as it comes, which the watched background log
  carries. an unless pattern on the input.
- **Rejected:** prose naming the commands: the warm-up doc already named the full-set command and
  sessions ran it in the foreground.
- **Retire when:** the harness streams a foreground command's output to the session as it runs.
- **Reason:** this session's own calls showed it refusing a few-second -n run over named test files.

## 2026-12-11 · scope-changed · the quick loop's wider run is a suite run too
- **Reason:** `quick.py affected` runs every test a change reaches, minutes of them, and was matched
  by no pattern.
- **Actor:** @missingbulb (owner).
- **Model:** claude-fable-5-2
- **Mechanism:** the same action guard, one more command in its pattern.

## 2026-12-23 · scope-changed · quick.py affected is gone
- **Reason:** the command it matched no longer exists.
- **Actor:** @missingbulb (owner).
- **Mechanism:** the same action guard, one pattern fewer.
