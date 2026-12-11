## 2026-12-11 · born · short file and folder names unreadable outside Claude's context
- **Source:** the owner on 2026-12-11: "when I see a file or a path, I need it to be
  self-explanatory or where it fits in the system and what it does"; on reviewing a proposed scheme:
  "you can also take advantage of more folder separation (under shared for example). File names need
  to make sense in context, and folders provide context." A survey found 31% of code files one-word,
  80-100 failing (`web/shared/follows.js`, `lab/run.py`, `dev/tools/test-image/inside.sh`), with 55
  files in `web/shared/` and 242 at the `web-tests/` root.
- **Reason:** basics' naming-file-module rules out mechanism names but says nothing of a name that
  is about responsibility yet reads only to someone holding the whole project.
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-5
- **Mechanism:** prose; whether a path reads is a judgment no check over the tree can make.
- **Rejected:** a rename sweep of every failing file (the owner chose new and touched files plus one
  batch of the worst); a check flagging one-word basenames, which a specific folder makes right.
- **Retire when:** the canon's naming-file-module carries path readability and folder splitting.
