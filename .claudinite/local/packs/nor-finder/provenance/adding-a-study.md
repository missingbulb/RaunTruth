## 2026-12-20 · born · how a study is added, from its Drive root to its first version and its page
- **Source:** the owner: "there should be a more detailed 'How to add a new study' file/skill that
  could facilitate integration with the shell", with "basic tools like reading a data folder,
  loading articles, spinning up the first algo runs" and the Drive folder's expected contents made
  explicit.
- **Reason:** the study contract and the page's layers were two documents in docs/ that no rule or
  skill named; a skill loads them when a study is added.
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-5
- **Mechanism:** a workflow skill, triggered by its description; the contract and the layers ride
  beside it as reference files.
- **Rejected:** a new lab/intake.py reading the root (declined by the owner); the skill drives
  lab/fetch.py's reader instead.
