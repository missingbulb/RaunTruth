---
name: triaging-issues
description: Triaging the project's open GitHub issues into done, still happening, quick win or heavy, the owner deciding each. Use when asked to triage, review or go over open issues.
metadata:
  body: workflow
---

# Triaging issues

## 1. Fix the set

Take exactly the issues the owner named: a number range, a label, the explorer's recent filings, or every open
issue. Leave out the issues Claudinite's tasks file unless they are named. List the set with titles before going
on, so a misread scope shows at once.

## 2. Check each issue against current `main`

Never judge from the issue's text alone; it was written against an older page.

- **A merged fix:** search the merged pull requests for the issue's number and for the paths it names.
- **An explorer finding:** re-run the explorer (`exploring-the-ui`) with the world and seed the finding came from. An
  issue listing several findings is triaged finding by finding, each a row of its own (`#n.1`, `#n.2`); one that is
  done gets its box ticked, one the owner declines is struck through, and the issue closes with its last.
- **A finding whose walk no longer finds it:** it was made sure of when it was filed, so look for what merged since,
  and call it done naming that; never call it wrong for having gone.
- **A failing or flaky test:** run that test on `main`.
- **Anything else:** read the code the issue is about.

Before proposing a fix for an issue about what something *means* (how a study is scored, what ground truth is,
what a state shows), read `dev/requirements/` and the study's own docs first, and take the definitions from there,
never from the issue's wording or your own reading.

## 3. Classify

Put each issue in one class:

| Class | Means | Default action |
|---|---|---|
| Done | `main` already does it | close, the comment naming the PR or commit that did |
| Duplicate | another open issue covers it | close, pointing at the one kept |
| Misunderstanding | the page did what the spec asks, and a person read it otherwise | ask: accept it, change the words or the look, or change what the page does |
| Quick win | still happening, a small change fixes it | fix in this session's pull request |
| Heavy or strategic | still happening, needs design or a long change | leave open, a comment saying what it needs |
| Stale or parked | waits on something outside (an upstream release, an owner step) | leave open, a comment saying what it waits for |

## 4. Report, then ask

Show one table, numbered and kept in that order for the rest of the session:
`# | Issue | Still happening? | What it really is | Suggested action`. "What it really is" says in plain words
what a user sees and why, not the issue's title again.

Then ask every call that is the owner's through `AskUserQuestion`, one question per issue, its case in the
question. When a first reading of an issue proves wrong, say so and ask again rather than act on the corrected
reading alone.

## 5. Act on the answers

- Close the done and duplicate issues, each with its comment.
- Put every approved fix in **one** pull request, its body carrying a `Closes #N` line per issue it fixes; each
  fix test-first.
- A misunderstanding or a call the owner **accepts** as it is: refine the requirement it is about, in the same pull
  request, with a
  sentence of its own in `dev/requirements/requirements.md`, "Accepted by the owner on DATE: a person may ..., and
  ...", then strike its entry through. The explorer reads the requirement before it files, so this is what keeps it
  from coming back; a requirement with no such sentence brings it back every time.
- An explorer finding decided: move it in the explorer's tally, from `waiting` to `changed` (the page or its words
  changed), `accepted` or `mistakes`, under the day of the run that filed it:

  ```
  node web-tests/explore/tally.mjs YYYY-MM-DD waiting-1 accepted+1
  ```

- Comment on every issue left open with its class and what moves it.
- A new problem met on the way, outside the set: list it in the report and ask whether to file it; never fix it
  silently in the triage pull request.

End with the tally by number: closed, fixed in the pull request, left open, waiting on the owner.
