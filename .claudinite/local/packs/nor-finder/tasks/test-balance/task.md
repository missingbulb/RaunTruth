# Even out the test runners' groups

Each pull request runs its tests on five runners side by side, each running one group of them, named in
`dev/tools/test-image/groups.json` for what the group covers. One group running long holds every pull request up.

1. **Take the times.** From the repo root, with this repository's `owner/name`:

   ```
   python3 dev/tools/test-image/shard.py measure OWNER/NAME
   ```

   ```
   python3 dev/tools/test-image/shard.py check
   ```

   The second prints each group's seconds and which run more than 20% over the average.

2. **Regroup.** Edit `groups.json` so every group lands within 10% of the average where the files allow, and never
   past 20%. A group holds whole files, by patterns; a file goes to the first group naming it, so keep the broad
   patterns (`web-tests/*`, `studies/*`, `dev/*`, `.claudinite/*`) in the last groups, where a new file lands. Keep
   five groups. Prefer moving a file whose subject sits near the group it joins: a group is worth its name only
   while its tests share a subject.

3. **Name each group** in two or three key words for what its tests cover, at most 25 characters, so a red runner
   says which part of the product broke: "Ground truth", "Data & accounts", never "Shell pages 2", a sentence,
   or "misc".

4. **Check.** `shard.py check` exits 0, and the group tests pass:

   ```
   python3 -m pytest dev/tools/test-image/test_shard.py -q
   ```

5. **Deliver.** Commit `groups.json` and `long_test_durations.json` together and open the pull request on the target branch.
   Its body lists each group: its name, its seconds before and after, and the files that moved into it.
