---
name: evolving-algorithm-improvement
description: Building on what was added to the lab and studies since the last round. Use when the weekly improvement task runs, or when asked for a round.
metadata:
  body: workflow
  usage:
    expect: judgment
---

# Evolving algorithm improvement

A round starts from what people added since the last one - ground truth, an algorithm version, a
scorer, a trick, a recipe, an article, a live-list item - and turns it into something the studies can
use: a try with its reading, a trick or recipe the addition calls for, a next step that now has a
reason. The round itself does no upkeep: it raises no row's status, re-words no item, and logs no week in which
nothing was added.

Three files in `lab/improvement/` carry it, and their test keeps their shape:

- `frontier.yaml` - the live list of things tried and to try: tools, tricks, uses of an existing
  trick, data to get, and process changes. An open item says its next step; a closed
  one (`tried`, `dropped`) says how it ended. Dropping an item drops it from the list, never from the
  pool. An item only one study can use goes in that study's `lab/frontier.yaml`, in the same shape;
  the shared list names no study.
- `runs.yaml` - one entry per round that added something, never edited after: the census, the round's
  process change if any, and what the round gained.
- `census.py` - what the log counts. Changing what a count means is the owner's call; when it
  changes, re-measure the past entries, never mix the two.

## The round

1. **Read what was added.** The work item lists it; for a round asked for by hand, read the commits
   since the last `runs.yaml` entry. Open each change, and write one line on what it makes possible
   that was not before: new labels can score a tool that waited for them, a new version has steps the
   sweep never spliced, a trick from one study may answer another's failure class, an article names a
   method. A change that makes nothing possible (a refactor, a wording) gets no line.

2. **Choose** the two to four uses most likely to teach something, from those lines and the open
   `frontier.yaml` items they unblock. Read the `STATE.md` of each study they touch. An open item that
   nothing added bears on stays as it is.

   Search the web only for what a line needs: the method an article names, a tool for a study's new
   task. A runnable find gets a pool entry, as
   [mutating-an-algorithm](../mutating-an-algorithm/SKILL.md) (Growing the pool) says, and a published
   pipeline a recipe, as [borrowing-published-pipelines](../borrowing-published-pipelines/SKILL.md) §4
   says, with every dictionary row it adds read from the Java in the same change.

3. **Try** each on a study's real data: held-out folds for anything trained, a side-by-side picture of
   the original and the result, and the numbers after it with their caveat beside them. Record what
   each did in the study's `lab/trick_readings.yaml`. A result on one study is a reading about that
   study, never a reason to drop a tool. A `heavy` item stays for a by-hand session: say so in its
   `next`.

   Installs come from PyPI, and model weights may be downloaded up to about 200 MB; a larger
   package or model goes on the list for a by-hand session instead. A use whose study's images cannot
   be fetched becomes a `frontier.yaml` item naming the addition behind it; put no other work in its
   place.

4. **Update the list** for what this round touched alone: close what it settled, add what it opened.

5. **Log the gain.** Append the round's entry to `runs.yaml` with the census and a `gain` line saying
   what was added, what the round made of it, and which of it the studies can use:

   ```
   python3 lab/improvement/census.py
   ```

   Where the round's own work showed a step of a skill to be wrong or missing, fix it with its
   provenance entry and name it in `process_change`; otherwise that field says `None`. A process
   change the owner must decide goes into the pull request as a question.

6. **Open a pull request** with the round's changes, and never merge it. Its body leads with the
   `gain` line, then the round's pictures and readings, each number with its caveat beside it. A round
   that ends with no reading, no new pool, recipe or list entry and no fix opens none: converge the
   work item as `done`, its summary saying what was weighed.
