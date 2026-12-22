## 2026-12-16 · born · a study is named only in its own folder and pack (#1604)
- **Source:** the owner, reviewing where studies are named outside `studies/`: "add a rule/check to
  the local pack to help us avoid making these references in the future". the owner: "Exempt
  provenance"; the study packs folded into nor-finder (#1594).
- **Reason:** a study is removable only if deleting its folder and its `-study` pack leaves nothing
  naming it. Inside a study, its own tissue words (a quoted compartment key, an acronym from its
  literature) read as references to other studies, hence the narrower matcher there. provenance is
  append-only and quotes decisions as they were made, so it could never leave the holdouts list.
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-5
- **Mechanism:** a coded world check reading each study's id and title from its study.json, never a
  hard-coded list; comments count, since the owner wants them study-agnostic too. The default study
  is the shell's and exempt. A holdouts list, the owner's chosen ratchet, carries the files being
  cleaned within the same pull request and only shrinks. A narrower matcher for files under
  `studies/` and a `*-study` pack; an all-capitals short name counts only as a possessive anywhere.
  a path skip for `/provenance/`; the `<id>-study` home dropped with the packs.
- **Rejected:** the bare short name of an ordinary-word title ("Vascular", "Microglia"): biology
  uses the word, and the recipe book names published pipelines by it; only its possessive counts.
- **Landed:** #1604

## 2026-12-22 · reaffirmed · still coded, and a plain word search goes before the patterns
- **Source:** the owner asked whether a declared check could carry it. It was built as one and run
  beside this one.
- **Reason:** the check took 5 to 6 s of its 10 s limit and passed it on a busy machine, a false
  block. Every name holds the id or the title's first word, so only a text holding one is matched:
  0.06 s, the same findings.
- **Actor:** @missingbulb (owner).
- **Rejected:** a declared check (a value set drawn from each `study.json`,
  `forbidEveryFileMatching`): it added 2 to 5 s, reported one line a file for each pattern, some of
  them repeated, and had to name the default study rather than read it from the page.
