# Even out the test runners' groups

Each pull request runs its tests on five runners side by side, each running one group of them, named in
`dev/tools/test-image/groups.json` for what the group covers. One group running long holds every pull request up.

1. **Take the times and the map.** From the repo root, with this repository's `owner/name`:

   ```
   python3 dev/tools/test-image/shard.py measure OWNER/NAME
   ```

   ```
   python3 dev/tools/test-image/reads.py measure OWNER/NAME
   ```

   ```
   python3 dev/tools/test-image/shard.py check
   ```

   The second takes in the map of what each test read, which the quick loop (`quick.py`) picks its tests by, and
   says so where no run has recorded one yet. The third prints each group's seconds and which run more than 20% over
   the average; where none does, skip to step 4.

2. **Regroup.** Edit `groups.json` so every group lands within 10% of the average where the files allow, and never
   past 20%. A group holds whole files, by patterns; a file goes to the first group naming it, so keep the broad
   patterns (`web-tests/*`, `studies/*`, `dev/*`, `.claudinite/*`) in the last groups, where a new file lands. Keep
   five groups. Prefer moving a file whose subject sits near the group it joins: a group is worth its name only
   while its tests share a subject.

3. **Name each group** in two or three key words for what its tests cover, at most 25 characters, so a red runner
   says which part of the product broke: "Ground truth", "Data & accounts", never "Shell pages 2", a sentence,
   or "misc".

4. **Check.** `shard.py check` exits 0, the group tests pass, and the quick loop's own check is run:

   ```
   python3 -m pytest dev/tools/test-image/test_shard.py -q
   ```

   ```
   python3 dev/tools/test-image/quick.py check
   ```

   Where the last exits 1, change nothing for it: its output goes in the pull request's body, under a heading of
   its own, for the owner.

5. **Deliver.** Commit `long_test_durations.json` and `test_reads.GENERATED.json`, and `groups.json` where it changed,
   together, and open the pull request on the target branch. Its body lists each group: its name, its seconds before
   and after, and the files that moved into it.
