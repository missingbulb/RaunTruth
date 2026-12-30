## 2026-12-30 · born · forty tests of the explorer became one saga
- **Source:** the owner, 2026-12-30: "summarize what you learned from this effort, about the "Saga"
  test [...] and add this to the testing guidelines in the local pack"; the migration is #1872. The
  owner, 2026-12-30: "Sagas should often be a way to save time, resources, or code where multiple
  test scenarios require a buildup of actions that probably fake user behavior on the system [...]
  Sagas should be easily describable of what they check."
- **Reason:** the start was most of each case's time: 291 s of tests became 28 s, and three of the
  old cases proved to have tested nothing. Of 35 rules broken on purpose the saga caught 30, and the
  old cases missed the two still uncovered. A costly start alone would have pulled quick tests and
  disparate ones into sagas; a build-up, a saving and a story told in a sentence are all asked now.
  Failures hidden behind each other make a saga's running time the time of each round of fixing.
- **Actor:** @missingbulb (owner).
- **Mechanism:** a workflow skill, loaded by its description and by any edit of a `test_*_saga.py`:
  the method is long, and wanted only while such a test is made.
- **Rejected:** `RULES.md` alone (every session would pay for the method); the canon, for now: it
  rests on one migration.
- **Retire when:** no two tests build up the same run of a person's actions.
