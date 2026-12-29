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

## 2026-12-29 · policy-changed · two designers walk each week
- **Source:** the owner, told that one designer a week takes fourteen weeks over the worlds: "I will
  appreciate adding one to the designer." the owner: "I want the Explorer subagents to use Opus."
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-6
- **Mechanism:** the default count in `cast.mjs`; the worlds take seven weeks. named in the skill,
  which the task follows.
- **Rejected:** more users and security sessions; walking the real studies.
