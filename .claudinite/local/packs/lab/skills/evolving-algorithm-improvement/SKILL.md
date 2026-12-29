---
name: evolving-algorithm-improvement
description: Growing the lab's shared tricks and recipes from what was added since the last round. Use for a weekly improvement round.
metadata:
  body: workflow
  usage:
    expect: judgment
---

# Evolving algorithm improvement

A round starts from what people added since the last one - an algorithm version, a scorer, a trick, a
recipe, an article, a live-list item - and grows from it what every study shares: a trick or recipe the
addition calls for, a next step that now has a reason. It works on no study's algorithm: it fetches no
study's images, scores nothing on a study and changes no file under `studies/`. Trying a trick on a
study is by-hand work, when the owner asks. Nor does it do upkeep: it raises no row's status, re-words
no item, and logs no week in which nothing was added.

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
   since the last `runs.yaml` entry. Open each change, and write one line on what it gives the shared
   tricks that they lacked: a new version has a step the pool does not hold, a trick made for one study
   could answer another's failure class, an article names a method. A change that gives nothing (a
   refactor, a wording, a study's own tuning) gets no line.

2. **Choose** the two to four most worth having, from those lines and the open `frontier.yaml` items
   they unblock. An open item that nothing added bears on stays as it is.

   Search the web only for what a line needs: the method an article names, the tool behind a step.

3. **Grow the pool.** A step or a runnable find gets a pool entry, as
   [mutating-an-algorithm](../mutating-an-algorithm/SKILL.md) (Growing the pool) says, and a published
   pipeline a recipe, as [borrowing-published-pipelines](../borrowing-published-pipelines/SKILL.md) §4
   says, with every dictionary row it adds read from the Java in the same change. Check a trick that
   runs on a small drawn image. Where a study looks likely to gain from one, add a shared `frontier.yaml`
   item whose `next` is the try, for a by-hand session: the study is described, never named.

   Installs come from PyPI, and model weights may be downloaded up to about 200 MB; a larger
   package or model goes on the list for a by-hand session instead.

4. **Update the list** for what this round touched alone: close what it settled, add what it opened.

5. **Log the gain.** Append the round's entry to `runs.yaml` with the census and a `gain` line saying
   what was added and what the round made of it:

   ```
   python3 lab/improvement/census.py
   ```

   Where the round's own work showed a step of a skill to be wrong or missing, fix it with its
   provenance entry and name it in `process_change`; otherwise that field says `None`. A process
   change the owner must decide goes into the pull request as a question.

6. **Open a pull request** with the round's changes, and never merge it. Its body leads with the
   `gain` line, then each trick or recipe added, a trick that runs with its picture on the drawn image.
   A round that ends with no new pool, recipe or list entry and no fix opens none: converge the
   work item as `done`, its summary saying what was weighed.
