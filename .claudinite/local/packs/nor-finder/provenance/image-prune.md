## 2026-12-16 · born · weekly deletion of the test images no run needs
- **Source:** the owner: "Let's also consider moving old image deletion to a weekly Claudinite task.
  Cleaner."
- **Reason:** the deletion was a job in the nightly Tests run, which no longer exists; GitHub's
  package registry has no retention policy for container versions, so something must delete them.
- **Actor:** @missingbulb (owner), who approved `packages: write` on the executor job.
- **Mechanism:** an agentless task running `prune.py` on main's image tag, 14 days.
- **Retire when:** the registry offers a native retention rule that keeps main's and the cache tags.
