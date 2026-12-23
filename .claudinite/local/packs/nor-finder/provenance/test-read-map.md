## 2026-12-23 · born · the quick loop's map is recorded daily and kept as an artifact
- **Source:** the owner: "if the touched files maps are not stored in the repo and only in action
  artifacts, and they are updated, let's say daily ... It doesn't really complicate the system or
  makes PRs more cumbersome."
- **Reason:** the map picks a change's few tests of some 1,900, and in the repo it moved with every
  pull request that moved a file.
- **Actor:** @missingbulb (owner), who approved the design and the download.
- **Mechanism:** a scheduled code-work task, no agent; a step of the executor's workflow uploads
  what it leaves, since a task cannot invoke an action.
- **Rejected:** a map of folders (seven times the tests picked); picks worked out from imports alone
  (caught 4 of 66 failing pushes, the map 12).
- **Retire when:** the loop's whole set runs in about the time its picks do.
