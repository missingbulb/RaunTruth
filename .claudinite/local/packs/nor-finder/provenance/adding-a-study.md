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

## 2026-12-22 · reworded · the page layers say what data a study gives the tests of every study
- **Source:** the owner: "These are all generic tests that just need to take the name of the plugin,
  that is the study, and execute it on them", and "all tests that examine generic elements should be
  extracted".
- **Reason:** a study added by copying another would copy its tests too, the generic ones among them.
- **Actor:** @missingbulb (owner).
- **Mechanism:** the skill's page-layers reference, read when a study is added.

## 2026-12-23 · strengthened · what a study waits for is counted, and kept rounding allowed
- **Reason:** both had made study tests fail now and then; the shared page test now fails on the
  first.
- **Actor:** @missingbulb (owner) asked for it.
- **Landed:** #1782

## 2026-12-23 · reworded · any page test fails on an uncounted wait, not the shared study test alone
- **Reason:** the check moved into every rest, the shell's own code held to it too.
- **Actor:** @missingbulb (owner) asked for #1781.
- **Landed:** #1787

## 2026-12-31 · reworded · the page layers tell of a study's logic in the sandbox (#1879)
- **Reason:** a study's logic now runs in the sandbox, where an action answers with a promise and a
  part sees only what it watches. What it draws over the image, a click there and the right-click
  menu are messages, which a study's writer reaches by the names the sandbox lends. The contract
  gained `panels` and lost the toolbar slot. A study's logic has no pointer to listen to; it names
  its gestures and the page follows them. A study can now run wholly in the sandbox, which the
  skill's picture of a page module did not say. a study in the sandbox cannot open a menu on the
  page's row, so it names the options and is told the one chosen.
- **Actor:** @missingbulb (owner) asked for #1879. Claude, on the owner's decision in #1879. Claude,
  on the owner's decision in #1879.
- **Model:** Claude Sonnet 5.6, Claude Opus 5.6 Claude Opus 5.6
