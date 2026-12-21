---
name: writing-version-history
description: Telling a change in the page's version history: one Version-history line in a commit message. Use when a change alters what a page user sees, or that check fails.
metadata:
  body: workflow
  usage:
    expect: triggered
---

# Telling a change in the version history

The history is what a user reads when they click the version. Each pull request tells its own
change, so no two pull requests ever write to the same place.

1. **Put one line in a commit message of the pull request**, on a line of its own:

   ```
   Version-history: Clicking an empty spot on the image deselects the selected item.
   ```

   The last such line across the pull request's commits is the one that counts, so a later commit
   rewords it. A change nobody using the page would notice says `Version-history: none`.

   The history is the shell's: the line names no study, and a change inside one study is not told
   - it says `Version-history: none`.

2. **At most 20 words, in the user's words**: what they see and can do, naming buttons as the page
   labels them, never the code, a file or the pull request's title.

3. **Name the tips that teach it at the line's end**, `(tip 34)` or `(tips 6, 34)`, outside the 20 words: the
   history ends the change with a "Tip #34" link opening the tip's card. A change adding a page tip must name it, which
   `version-history-told` checks. A change told before is linked to its tips in `web/version_history_tips.md`, a line
   per pull request.

4. **Edit no other file for it.** The squash merge carries the line onto main, and the site build places
   it under the release that carried the pull request. `web/version_history.md` keeps the releases
   told before, and is left alone; a line its releases' pull requests carried is not read.

The `version-history-told` work check blocks a change, committed or still pending, that alters `web/`
without the line, or whose last line names a study, runs past 20 words or leaves out a tip the change adds.
