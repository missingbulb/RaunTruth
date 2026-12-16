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
