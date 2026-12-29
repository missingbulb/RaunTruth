# Run one round of algorithm improvement

Follow the [evolving-algorithm-improvement](../../skills/evolving-algorithm-improvement/SKILL.md)
skill, one round, start to finish. The work item's context lists what was added since the last round:
that is what the round builds on.

1. Set up:

   ```
   python3 -m pip install -r requirements.txt
   ```

   Fetch a study's images only for the items you try on it, with `python3 lab/fetch.py <study>`;
   never print the `RAUNTRUTH_STUDY_*` values it reads. A study whose images cannot be fetched is
   left out of the round's tries and named in the pull request.

2. Reach the web only to search and read pages, install packages from PyPI, and download model
   weights up to about 200 MB. Anything larger goes on the live list for a by-hand session.

3. Never change a study's default version or a finder the page shows; a try that earns one goes on
   the live list as a next step.

4. Finish as the skill's last step says, and never merge the pull request. Say beside every number which
   labels it was scored on and whose they are.
