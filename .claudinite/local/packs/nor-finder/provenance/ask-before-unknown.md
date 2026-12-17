## 2026-10-29 · born · the owner corrected an assumed-unknown z-step
- **Source:** the owner, in the project thread "Build scored vessel extraction algorithms": "the
  z-step is 1 micron. If you need this bit of information - you should ask and not assume it's
  unknown (or unknowable)."
- **Reason:** the z-step had sat as an "open question" in `analysis/3D-STACKS.md` since 2026-09,
  and the junction-angle score was built in 2D around it, without the owner ever being asked.
- **Actor:** @missingbulb (owner).
- **Mechanism:** a RULES.md bullet - an in-flight judgment no check can carry; the corpus had only
  basics' "ask whoever is present" for a blocked source about a named person.
- **Retire when:** the research-project canon pack carries the same rule.

## 2026-10-31 · moved · from missingbulb/vascularColoring's vascular-coloring pack into vascular-study
- **Source:** the owner: migrate vascularColoring into a new study, its requirements and Claudinite
  pack elements included.
- **Reason:** the study now lives in studies/vascular/; paths rewritten to it, and mentions of
  checks not yet ported dropped.
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-5
- **Mechanism:** unchanged carrier, now in the study's own local pack.

## 2026-11-10 · reworded · the stacks' facts are read from study.json, sources.json retired (#833)
- **Reason:** the stack manifest went; the z-step lives only in `study.json` `view.spacing`.
- **Actor:** @missingbulb (owner), who chose to retire the manifest on 2026-11-07.
- **Model:** claude-opus-5-5
- **Landed:** #908

## 2026-12-07 · reworded · the z-step is the study file's, set in Study Setup
- **Reason:** the owner moved the z-step out of `study.json` into the Drive study file (`req/setup/z-step`).
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-5

## 2026-12-16 · moved · from vascular-study into nor-finder's RULES.md, under The Vascular study (#1594)
- **Reason:** the owner folded the study packs into the repo's one local pack.
- **Actor:** @missingbulb (owner).
- **Mechanism:** a RULES.md bullet, as before; its trigger now names the vascular samples.
- **Landed:** #1594

## 2026-12-16 · scope-changed · from one study to every study (#1604)
- **Source:** owner, answering in the session: "Generalize to all studies".
- **Reason:** studies are removable, so the pack names none; the habit holds for any study's
  samples.
- **Mechanism:** prose in `RULES.md`, unchanged.
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-5
- **Landed:** #1604
