## 2026-12-10 · born · screening many variants on cached stages and seeded crops
- **Source:** the owner asked for a faster algorithm-improvement loop (cropped samples, many
  variants in parallel, re-parameterised past versions) without lowering the full-image verdict,
  tested before it lands.
- **Reason:** on 25 vascular variants a crop screen at a .01 F1 margin dropped 5-6 of 7 clearly worse variants and at most 1 of 17 ties, about 4-7x faster end to end; a plain crop runs a different algorithm (agreement .76, seeded .92), and an unweighted crop set ranked by the model-labelled tiles (studies/vascular/lab/LEDGER.md L30-L31).
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-5
- **Mechanism:** a workflow skill, reached from image-algorithm-development's neighbours table and
  tuning-parameters; a judgment procedure no check can carry.
- **Rejected:** downsampling and fewer images as the screen (scale-tied rules move; single-input
  tuning); synthetic images for ranking; adaptive optimisers (on these labels they climb noise).
- **Retire when:** a lab command runs the screen and its proof for every study.

## 2026-12-10 · reworded · names the lab command that runs it
- **Reason:** the owner asked for the most-used operations to be runnable and for a lab command for
  the crop screen.
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-5

## 2026-12-16 · reworded · its examples name no study (#1604)
- **Source:** the owner: "Claudinite local pack should be scanned if any mentiones of studies ...
  could be considered how to be abstracted to fit all".
- **Reason:** a study is removable only if nothing outside its folder names it; the commands now
  take `<study>` and `<version>`, and a measured figure is credited to one study.
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-5

## 2026-12-20 · moved · from the local pack nor-finder into the new local pack lab
- **Reason:** the owner gave the lab one home: its tooling in lab/, its rules, skills and task in a
  pack of their own.
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-5
- **Mechanism:** the same carrier and trigger, in the lab pack.
