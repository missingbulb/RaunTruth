## 2026-12-30 · born · forty tests of the explorer became one saga
- **Source:** the owner, 2026-12-30: "summarize what you learned from this effort, about the "Saga"
  test [...] and add this to the testing guidelines in the local pack"; the migration is #1872.
- **Reason:** the start was most of each case's time: 291 s of tests became 28 s, and three of the
  old cases proved to have tested nothing. Of 35 rules broken on purpose the saga caught 30, and the
  old cases missed the two still uncovered.
- **Actor:** @missingbulb (owner).
- **Mechanism:** prose keyed to adding the test: no check can tell that two tests share a start, and
  no saga file is open at that moment.
- **Rejected:** a check on tests that start a page (most rightly do).
- **Retire when:** starting a page or a session costs no more than a step in it.
