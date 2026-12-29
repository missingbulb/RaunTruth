## 2026-11-23 · born · the explorer walked weekly, each new finding an issue
- **Source:** the owner: "The change also added a skill to do a random UI walk that detects issues. I think I want
  that running weekly, and open issues for the detected problems."
- **Reason:** the walk ran only when a session remembered it before a hand-off, so what it finds beside the changed
  parts surfaced only on the change that happened to run it.
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-5
- **Mechanism:** a scheduled task, weekly and only when the repo moved, as the mutation sweep is; its agent runs the
  exploring-the-ui skill and files issues, changing no file, since sorting a finding into a bug, a gap or a call is
  judgement code cannot make.
- **Retire when:** the explorer runs on every page pull request and reports there.

## 2026-12-20 · strengthened · an issue is filed by the finding's general cause, with the variations tried
- **Source:** the owner, on #1716: the explorer should try a second thing to see if it has the same effect, and file
  that the things together cause it.
- **Reason:** an issue named after one instance's controls sends its fixer after the wrong cause.
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-5
- **Mechanism:** the task's steps 2 and 4 point at the exploring-the-ui skill's generalizing step.
- **Retire when:** the explorer generalizes a shrunk finding itself.

## 2026-12-29 · reworded · a run files one issue holding all its new findings, not one a finding
- **Source:** the owner: "I want explorer runs to create only one github issue per run, not one per
  finding."
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-6
- **Rejected:** adding recurrences to the new issue; they stay a comment where the finding was first
  filed.

## 2026-12-29 · policy-changed · the personas walk weekly too, and the run fixes the explorer's own mistakes
- **Source:** the owner, told that of 45 weekly findings 8 had changed the page and 22 were the
  explorer's mistakes: "All of your suggestions, make sure you run the user persona and the graphic
  designer persona too." Then: "I won't read the weekly sessions. How will I see the drafts?",
  then "Issue links to session".
- **Reason:** the weekly run walked at random alone, whose findings were mostly its own errors,
  while the persona walks made by hand led to changes twelve times in twenty-one. Creating a draft
  advisory from a session is refused (403), and the owner reads the issue, not the sessions.
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-6
- **Mechanism:** `fresh_pr`, landing alone only under `web-tests/explore`, so that a mistake is
  mended with no one's time spent; four hours, for the six sessions and the judging. A weakness
  is a count and a link to the session, the issue's first line.
- **Rejected:** a weakness described in the weekly issue, this repository being public; a private
  draft advisory, refused; an issue in a private repository, which needs one made and reached.
- **Retire when:** `tally.mjs` shows the share of real findings no better after two months.

## 2026-12-29 · policy-changed · everyone walks each week, 25 actions each, the security testers two at a time; known findings set aside before judging
- **Source:** the owner, who first asked for a second designer, then "Why can't we have all of them
  run every week?"; shown four sizes with their cost: "All 22, 25 actions".
  Then, a real walk of each kind measured and security's twice the rest: "2 security a week".
  And "before filing you should try to see if there's already an open explorers issue open, and check
  if you're not repeating yourself": the search came after the judges had weighed the repeats.
- **Reason:** a walk's cost grows faster than its length, everything before each step being read
  again, so many short walks cost less than few long ones and bring more minds.
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-6
- **Mechanism:** `cast.mjs` casts every character but three of the five security testers, and
  `session.mjs` refuses an action past the walk's length; `goals.mjs` keeps how each user's goal really went.
- **Rejected:** eight people at 40 actions a week; walking the real studies; everything each person
  noticed, a designer alone bringing fourteen findings: three from a user and five from a tester.
- **Retire when:** a run's cost or its four hours are overrun.

## 2026-12-29 · strengthened · nothing is filed while a walk is lost, and the issue names the walks not had
- **Source:** the owner: "Make all those fixes".
- **Reason:** the first run with people in it lost one user's failure and one tester who declined.
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-6
