# Walk the page and file what it finds

Follow the [exploring-the-ui](../../skills/exploring-the-ui/SKILL.md) skill over the whole page, not one change:
its steps 1 to 5 choose, walk and triage, and this run files one issue where the skill would hand over.

1. Set up the page tests as the repo's environment does, then walk **every** world in `web-tests/explore/worlds/`,
   focused on what changed in the last week:

   ```
   node web-tests/explore/explore.mjs --world WORLD --seed SEED --steps 200 --focus-diff "$(git rev-list -1 --before='8 days ago' origin/main)" --out /tmp/explore/WORLD-SEED
   ```

   Seeds start at the ISO week number (`date +%V`), so each week walks new ground, and go on as the skill's step 3
   says, until two seeds in a row add no new finding.
2. Triage each finding as the skill's step 5 says - a bug, a gap, a call, or an unexpected change that is right -
   shrink it to its fewest steps, and generalize it to the cause its steps share with their siblings. Fix nothing
   here, and change no file: an unexpected change that is right, or a finding that is the fake's, is listed too, as
   work on the tests.
3. Before filing, search the repo's open and closed issues for each finding's `sig`. One already filed is not filed
   again: its issue gets a comment saying which of its findings recurred this week (world, seed, step), one comment
   an issue however many recurred. One the owner declined, its issue closed as not planned or its entry struck
   through, is left alone.
4. File **one issue for the whole run**, holding every new finding, only once all are triaged; a run with none files
   no issue. Title it "Explorer findings, week WW: N new" and label it `explorer`. Its body:
   - First a checklist, one line a finding, numbered, the bugs first, then gaps, calls and tests: the class and the
     finding's general cause as a person sees it, in a few words.
   - Then a line for whoever fixes one: tick its box and write `Refs` this issue, closing it only with the last.
   - Then a section a finding, under the same number and words: the `sig`, the world, seed and step, the shrunk steps
     and the command that replays them, the variations tried and which of them find it, what the page did and what
     was expected, and for a bug the requirement it breaks (`dev/requirements/requirements.md`). A call says the
     choice the owner has to make, as one question.
5. End with a summary comment on this run's work item: the worlds and seeds walked, the steps, the issue filed with
   its findings counted by class, and each issue commented on.
