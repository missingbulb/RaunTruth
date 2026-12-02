## 2026-11-05 · born · a test sleeping a fixed time guesses how long the page takes
- **Source:** the owner, on the page tests' 69 fixed sleeps (~36 s): "this seems like a bad smell,
  fragile, and a waste"; then "add a rules/check to make sure tests don't sleep or wait aimlessly".
- **Reason:** a fixed sleep is too short on a slow runner and wasted on a fast one; a condition
  wait, or the page's clock moved on, is neither.
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-5
- **Mechanism:** a declared line check over the tests, blocking: each fixed wait is one call on one
  line; a wait only real time can serve says why on that line.
- **Rejected:** a prose rule (the check sees every instance), and an allowlist of files (the reason
  belongs at the wait).
- **Retire when:** never while tests drive a page.

## 2026-11-13 · scope-changed · every setTimeout in test code, a stand-in's delay included
- **Reason:** a stand-in answering late or a sleep inside page.evaluate slipped past the old
  await-Promise pattern; only a deadline bounding a hang is excused, by its own marker.
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-5
- **Mechanism:** a regex, widened.

## 2026-11-16 · reworded · the fix cut to the 32 words a declared check's message may run
- **Reason:** basics/declared-check-messages caps a fix at 32 words; the first run of the checks on
  a pull request (#974) found it past.
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-5

## 2026-11-19 · strengthened · a wait on purpose names one of a closed list of kinds
- **Source:** #935's "narrow the escapes" item, taken up on #1025 at the owner's word.
- **Reason:** any sentence after `waits on purpose:` passed, so the quiet spell behind a #1025 flake
  was excused as readily as the browser's 5 s user activation; a new kind is now a pack edit the
  owner sees.
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-5
- **Mechanism:** the escape regex, the kinds (no event, user activation, a measured rate, a slow
  computer) in it alone; the other wait checks accept the marker in either form.

## 2026-12-02 · scope-changed · a study's tests/ split into algorithm-tests/ and web-tests/ (#1279)
- **Reason:** the owner split each study's tests by what they check; the paths and scans follow the folders.
- **Actor:** @missingbulb (owner).
- **Mechanism:** unchanged carrier; its path or file pattern now names both folders.
- **Landed:** #1279
