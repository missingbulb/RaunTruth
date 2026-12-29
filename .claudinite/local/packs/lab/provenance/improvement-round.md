## 2026-12-09 · born · weekly improvement round
- **Source:** owner asked for the improvement process "to run weekly and see what we gain"; the
  weekly run's network reach (web search and reading, PyPI, model weights up to ~200 MB) approved by
  the owner the same day.
- **Mechanism:** a scheduled agent task, at most weekly, held while the last round's pull request
  awaits the owner; no movement gate, since what it scouts changes outside the repo.
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-5

## 2026-12-20 · moved · from the local pack nor-finder into the new local pack lab
- **Reason:** the owner gave the lab one home: its tooling in lab/, its rules, skills and task in a pack of their own.
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-5
- **Mechanism:** the same carrier and trigger, in the lab pack.

## 2026-12-29 · policy-changed · runs only when a person added something to build on
- **Source:** the owner on #1814: let the run "only add new things based on things that were
  meaningfully added between runs, and not just do random housekeeping for us".
- **Reason:** three rounds in a row could fetch no images and each raised one dictionary row.
- **Actor:** @missingbulb (owner).
- **Mechanism:** a task-local term, `improvement-material-added`, over the commits since the last
  round; `substantive-change` holds on almost every week's page work.
- **Rejected:** keeping a calendar-only scouting round, whose finds were patch-level releases.

## 2026-12-29 · policy-changed · a round grows the shared tricks alone, and tries nothing on a study
- **Source:** the owner, asked whether to drop the step that tried additions on studies' images:
  "Tricks only".
- **Reason:** the owner wants no weekly work on each study's algorithm; no scheduled round had ever
  fetched a study's image.
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-6
- **Mechanism:** the same task and gate, which a study's change still opens, new tricks coming from
  new versions.
- **Rejected:** dropping the round whole.
