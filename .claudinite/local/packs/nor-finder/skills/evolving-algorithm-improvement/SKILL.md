---
name: evolving-algorithm-improvement
description: The weekly round that grows the repo's means of improving algorithms - new tools, tricks, dictionary rows and ways to use them, tried on the studies and kept on a live list - and then improves this process itself from what the round gained. Use when the weekly improvement task runs, or when asked to scout tools, rehash the to-try list, or improve how algorithms are improved.
metadata:
  body: workflow
  usage:
    expect: judgment
---

# Evolving algorithm improvement

The product of a round is a better **process** for improving algorithms, not a better algorithm. A
round grows what the skills that improve algorithms draw on (the trick pool, the recipe book, the
ImageJ dictionary and its oracle), tries some of it on the studies, and ends by changing those
skills where the round showed how.

Three files in `dev/tools/improvement/` carry it, and their test keeps their shape:

- `frontier.yaml` - the live list of things tried and to try: tools, tricks, uses of an existing
  trick, rows to verify, data to get, and process changes. An open item says its next step; a closed
  one (`tried`, `dropped`) says how it ended. Dropping an item drops it from the list, never from the
  pool. An item only one study can use goes in that study's `lab/frontier.yaml`, in the same shape;
  the shared list names no study.
- `runs.yaml` - one entry per round, never edited after: the census, the round's process change,
  and what the round gained.
- `census.py` - what the log counts. Changing what a count means is the owner's call; when it
  changes, re-measure the past entries, never mix the two.

## The round

1. **Read where things stand.** The last three `runs.yaml` entries, the open items of
   `frontier.yaml`, and each study's `STATE.md`, for its default version and its ground truth.

2. **Scout.** Look for what appeared since the last round, and spend no more than a third of the
   round's time here:
   - new releases of the packages in `requirements.txt` and in the page's Pyodide lock, for new
     functions an existing trick or bridge could use (scikit-image 0.26's `max_step_cost` came this
     way);
   - new tools, models and papers for the studies' tasks: search by task and modality, and the
     bioimage.io zoo through its Hypha listing (`dev/tools/trick_pool/research/learned-tools.md`);
   - new published pipelines for the recipe book, as
     [borrowing-published-pipelines](../borrowing-published-pipelines/SKILL.md) §4 says.

   Give every runnable find a pool entry, as [mutating-an-algorithm](../mutating-an-algorithm/SKILL.md)
   (Growing the pool) says, and a `frontier.yaml` item when there is a way to try it.

3. **Verify.** Raise dictionary rows from `docs` to `source` by reading the plugin's Java, and add
   ImageJ oracle cases where a jar is reachable, as borrowing-published-pipelines §3 says.

   Pick the rows by how many recipes name the command (count its `ij_command` over `recipes/`), most
   first; the Java is fetched from `raw.githubusercontent.com` at the row's `ij_version` commit. When
   no study's images can be fetched, this step and the scouting are the round's work.

4. **Try** the two to four open items most likely to teach something, on a study's real data:
   held-out folds for anything trained, a side-by-side picture of the original and the result, and
   the numbers after it with their caveat beside them. Record what each did in the study's
   `lab/trick_readings.yaml`, and close or re-point its `frontier.yaml` item. A result on one study is a reading
   about that study, never a reason to drop a tool. A `heavy` item stays for a by-hand session: say
   so in its `next`.

   Installs come from PyPI, and model weights may be downloaded up to about 200 MB; a larger
   package or model goes on the list for a by-hand session instead.

5. **Rehash the list.** Add what the round taught, close what it settled, drop what no longer has
   a reason with that reason as its `outcome`, and re-word every `next` that changed.

6. **Count the gain.** Append the round's entry to `runs.yaml` with the census and a `gain` line
   saying what changed since the last entry and which of it the studies can use:

   ```
   python3 dev/tools/improvement/census.py
   ```

7. **Improve the process.** Judge last round's `process_change`: did this round use it, and did it
   find or save anything? Judge it by cost too: say in the `gain` line how many variants the round
   scored and kept, the wall-clock per scored variant, and the round session's minutes and cost
   (`get_session` on the session its commits' `Claude-Session:` trailer names). Then find the step of this round that found the most for its time and the
   one that wasted the most, and make at most two changes to this skill or the skills it feeds
   ([mutating-an-algorithm](../mutating-an-algorithm/SKILL.md),
   [borrowing-published-pipelines](../borrowing-published-pipelines/SKILL.md),
   [algorithm-ideation](../algorithm-ideation/SKILL.md)), each with its provenance entry. Name the
   change in the round's `process_change`, or say that none was earned. A process change the owner
   must decide goes into the pull request as a question.

8. **Open a pull request** with the round's changes, and never merge it. Its body leads with the
   `gain` line and the process change, then the round's pictures and readings, each number with its
   caveat beside it.
