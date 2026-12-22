## 2026-11-04 · born · tuning-parameters
- **Source:** the owner, in this session: "When you reach a point where you're stuck and a given
  algorithm gives you suboptimal results - you need to try something new", naming five routes
  (mutate with a CV trick from a large pool, explain to a 5-year-old, a CV operation then a vision
  model, fuse algorithms that tie) and asking that tuning, performance and refitting each get a
  skill, predictably executed.
- **Reason:** the owner named tuning as its own process; held-out by image or block because the NoR
  filter fits did not survive held-out labels (ledger 5).
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-5
- **Mechanism:** a workflow skill reached by its description, and from image-algorithm-development's
  map of neighbouring skills.

## 2026-11-04 · reworded · review findings applied
- **Reason:** a review of the skill against Anthropic's skill best practices, the house style and
  the code found missing invocations, rules owned twice and hand-offs the family lacked; applied.
- **Actor:** @missingbulb (owner), who asked for the review.
- **Model:** claude-opus-5-5

## 2026-11-07 · reworded · no quality lock: a new version's quality is recorded once (#815)
- **Reason:** the owner retired the test that re-scored finders on the real slide; quality is
  recorded per version.
- **Actor:** @missingbulb (owner).
- **Landed:** #815

## 2026-11-07 · trigger-changed · the description drops the quality lock (#815)
- **Reason:** the lock is retired; quality is recorded per version.
- **Actor:** @missingbulb (owner).
- **Mechanism:** the same skill, its description without the lock.
- **Landed:** #815

## 2026-11-18 · moved · NoR's commands are the shared lab's
- **Source:** issue #1011, the owner: "The code in each study should be ONLY code that starts from
  an image file (in memory or on disk) and returns the answer. The 'lab' is a shared harness."
- **Reason:** NoR's lab scripts under studies/nor/detection/ left the study; their commands now name
  lab/run.py, lab/perf.py, lab/items.py and lab/mutate.py, and NoR's research records live in
  studies/nor/lab/.
- **Mechanism:** the commands in the text, rewritten; what each step decides is unchanged.
- **Actor:** @missingbulb (owner), through the coordinating session moving the studies onto the
  contract.
- **Model:** claude-opus-5-5

## 2026-12-09 · reworded · points at the development-history rule for the version it ends (#1370)
- **Reason:** the history entry is owed by whoever makes a version; the rule lives once, in image-algorithm-development.
- **Actor:** @missingbulb (owner), through the #1370 build session.
- **Model:** claude-sonnet-5-5
- **Landed:** #1370

## 2026-12-10 · reworded · random points when attempts are cheap, and re-tuning a version that lost
- **Source:** the owner asked whether past failed versions should be re-parameterised.
- **Reason:** the best of many variants gains by chance alone (NoR T1's in-sample gain matches the
  best of a few hundred skill-less variants); a loser earns a re-tune only for its own mechanism,
  inside the held-out split.
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-5

## 2026-12-16 · trigger-changed · the description cut to its trigger
- **Reason:** past skill-description-length's 30 words; the method stays in the body.
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-5
- **Mechanism:** the description, unchanged as the carrier.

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
