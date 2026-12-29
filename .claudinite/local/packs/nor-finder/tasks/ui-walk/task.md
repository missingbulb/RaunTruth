# Walk the page and file what it finds

Follow the [exploring-the-ui](../../skills/exploring-the-ui/SKILL.md) skill over the whole page, not one change:
its steps 1 to 4 choose, walk and triage, and this run files one issue where the skill would hand over. The page is
not touched here: only `web-tests/explore/` is, where a finding was the explorer's own mistake.

1. Set up the page tests as the repo's environment does. Then the people first, so that time never cuts them: cast
   the week's nineteen over all worlds, and walk each with a fresh `page-explorer` subagent, four at a time, as the
   skill's step 3 says.

   ```
   node web-tests/explore/cast.mjs --seed "$(( $(date +%s) / 604800 ))" --out /tmp/explore/cast
   ```

2. While they walk, send the random walk over **every** world in `web-tests/explore/worlds/`, focused on what changed
   in the last week:

   ```
   node web-tests/explore/explore.mjs --world WORLD --seed SEED --steps 200 --focus-diff "$(git rev-list -1 --before='8 days ago' origin/main)" --out /tmp/explore/WORLD-SEED
   ```

   Seeds start at the ISO week number (`date +%V`), so each week walks new ground, and go on as the skill's step 2
   says, until two seeds in a row add no new finding.
3. Set aside what is already known, before any judge is paid to weigh it. Fold the findings of one cause into one, then
   read every open issue labelled `explorer` whole, its comments too, and search the repo's other issues, open and
   closed, for what is left: by the `sig`, or for a person's finding by its place and cause, never by its wording.
   - One an issue already holds is not judged or filed again: that issue gets a comment saying which of its findings
     came back this week (who or which seed, world, step) and anything new they show, one comment an issue however many.
   - One the owner declined, its issue closed as not planned or its entry struck through, or accepted in its
     requirement, is left alone.
   - One whose issue was closed as fixed is new again, and names that issue.
4. Triage what is left as the skill's step 4 says: made sure of now, thought over by a fresh judge, then shrunk and
   generalized to the cause its steps share with their siblings. A user's goal is judged even where every finding of
   that walk is known. Then `account.mjs` must pass, as
   the skill says there: nothing is filed while a walk is lost. Then record how each user's goal really went, by the
   judge's name for it, a goal's id being the one step 1 printed:

   ```
   node web-tests/explore/goals.mjs YYYY-MM-DD GOAL CHARACTER done|unknowing|fooled|gave-up
   ```

5. Fix the explorer's own mistakes in `web-tests/explore/`, each with a test that failed on it, and run
   `web-tests/explore/test_explore.py` whole. Never quiet a check to be rid of a finding: teach it what tells right from
   wrong, or leave the finding to the owner. One whose fix lies elsewhere (a fake, the shell-states rules) goes in the
   issue as work on the tests.
6. Hold what triage kept against the open `explorer` issues once more, since a cause found while triaging may turn out
   to be a filed one. Then file **one issue for the whole run**, holding the new findings alone, only once all are
   triaged; a run with none, and
   no weakness (step 7), files no issue. Title it "Explorer findings, week WW: N new" and label it `explorer`. Its body:
   - First a checklist, one line a finding, numbered, the bugs first, then gaps, misunderstandings, calls and tests:
     the class and the finding's general cause as a person sees it, in a few words.
   - Then how the users' goals went, a line each: the goal in its words, the character, and whether they got it and knew
     it; and any goal that `node web-tests/explore/goals.mjs` shows missed by most who tried it.
   - Then the walks that could not be had, each with why, as `account.mjs` says them; none, no line.
   - Then two lines: how many of the week's findings were the explorer's own mistakes, or not found again, and so are
     not here; and what `node web-tests/explore/tally.mjs` says of all runs so far.
   - Then a line for whoever fixes one: tick its box and write `Refs` this issue, closing it only with the last.
   - Then a section a finding, under the same number and words: who found it and as which character, or the `sig`,
     world, seed and step; the steps and the command that replays them; that it was made sure of, and how; the
     variations tried and which of them find it; what the page did and what was expected; and for a bug the
     requirement it breaks (`dev/requirements/requirements.md`). A call says the choice the owner has to make, as
     one question.
   - A misunderstanding's section says instead what the person was trying to do, what they expected and what on the
     screen led them to it, what happened, that it is meant to and by which requirement, quoted; then the three
     choices, each in its best form: accept it, change the words or the look, change what the page does.
7. A weakness the security persona proved, or thinks likely, is described in no issue, comment, commit or pull request,
   all public here. The owner reads the issue and not the sessions, so the issue's first line, above the checklist,
   says only how many and where, the link being this session's own (`https://claude.ai/code/` and its id):

   ```
   **N security weaknesses, described only in [this session](https://claude.ai/code/SESSION_ID).**
   ```

   A run with a weakness and no new finding files the issue for that line alone. The session's last message then
   describes each weakness whole, as the skill's step 3 says, so that the link lands on it.
8. Write the run's counts by its day, everyone's findings together, the owner's to decide as `waiting`, and deliver
   them with step 4's goals and step 5's fixes in one pull request, a commit of it saying `Version-history: none`:

   ```
   node web-tests/explore/tally.mjs YYYY-MM-DD waiting=N mistakes=N unconfirmed=N
   ```

9. End with a summary comment on this run's work item: the worlds and seeds walked and the steps, each character
   and its world, the issue filed with its findings counted by class, the explorer's mistakes and which were
   fixed, how many weaknesses, and each issue commented on.
