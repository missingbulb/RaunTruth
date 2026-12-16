## 2026-12-16 · born · Tests holds the build and the tests alone
- **Source:** the owner, after the Quick loop job turned out to run no test: "I do not allow any
  addition of non build or test tasks to the tests workflow. Get explicit approval for any such
  addition."
- **Reason:** jobs that measured, recorded or pruned had accumulated in Tests (a time budget, the
  read map's recording and fold, the image prune), each adding conditions and making Tests mean more
  than "the tests".
- **Actor:** @missingbulb (owner).
- **Mechanism:** prose in nor-finder, keyed to adding a job; whether a job tests is a judgment no
  check makes.
- **Retire when:** the owner allows other work in Tests.
