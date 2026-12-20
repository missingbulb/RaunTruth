## 2026-11-04 · born · mutating-an-algorithm
- **Source:** the owner, in this session: "When you reach a point where you're stuck and a given
  algorithm gives you suboptimal results - you need to try something new", naming five routes
  (mutate with a CV trick from a large pool, explain to a 5-year-old, a CV operation then a vision
  model, fuse algorithms that tie) and asking that tuning, performance and refitting each get a
  skill, predictably executed.
- **Reason:** routes 1 and 2: a runnable pool of tricks and a harness that measures any good against
  every registered version, with null mutants as the chance bar (the first NoR sweep flagged most
  mutants before the bar existed).
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-5
- **Mechanism:** a workflow skill reached by its description, and from image-algorithm-development's
  map of neighbouring skills.

## 2026-11-04 · reworded · review findings applied
- **Reason:** a review of the skill against Anthropic's skill best practices, the house style and
  the code found missing invocations, rules owned twice and hand-offs the family lacked; applied.
- **Actor:** @missingbulb (owner), who asked for the review.
- **Model:** claude-opus-5-5

## 2026-11-10 · reworded · catalog-only tricks built before the sweep; a constant sweep is no mutation
- **Source:** the owner, in this session: "What do you mean only 32 of the 296 tricks are runnable?
  For the ones that are not runnable - see where any one of them could be potentially useful, and
  try it out".
- **Reason:** the shelves run swept 60 constant mutations as this route and never ran the pool; 264
  of 296 entries had no function, so a runnable-only sweep skips most of the pool.
- **Actor:** @missingbulb (owner), asking that the skills carry this run's lessons for the next
  "make it better".
- **Model:** claude-opus-5-5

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

## 2026-12-07 · reworded · hands off to borrowing-published-pipelines
- **Reason:** the recipe book of published pipelines joined the family; this skill now points to it
  where a first version is born, a route is chosen or the pool grows.
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-5

## 2026-12-09 · strengthened · every researched tool gets an entry; results are readings, never verdicts
- **Source:** owner: "Don't eliminate a method just because it didn't work on vascular. Keep more
  tools, tricks, directory entries, that can be used and hones in the future."
- **Reason:** a research pass had recommended ignoring tools that looked weak on today's thin,
  non-owner ground truth; the pool serves algorithms not yet written, on labels not yet made.
- **Mechanism:** two bullets in Growing the pool; the `readings` shape is held by test_pool.py.
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-5

## 2026-12-09 · reworded · points at the development-history rule for the version it ends (#1370)
- **Reason:** the history entry is owed by whoever makes a version; the rule lives once, in image-algorithm-development.
- **Actor:** @missingbulb (owner), through the #1370 build session.
- **Model:** claude-sonnet-5-5
- **Landed:** #1370

## 2026-12-10 · reworded · null mutants grow with the slot's real mutants, at least 20
- **Reason:** 8 nulls against about 25 real mutants per slot let many clear the bar by luck; the
  owner asked for null mutants to be explained and implemented.
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-5

## 2026-12-16 · trigger-changed · the description cut to its trigger
- **Reason:** past skill-description-length's 30 words; the method stays in the body.
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-5
- **Mechanism:** the description, unchanged as the carrier.

## 2026-12-16 · reworded · what is one study's - readings, its to-try items - lives in that study's lab/ (#1604)
- **Source:** the owner: "dev/tools that help algorithms should not reference specific studies". The
  owner: "Claudinite local pack should be scanned if any mentiones of studies ... could be
  considered how to be abstracted to fit all".
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-5
- **Landed:** #1604
- **Reason:** a study is removable only if nothing outside its folder names it; the commands now
  take `<study>` and `<version>`, and a measured figure is credited to one study.

## 2026-12-20 · moved · from the local pack nor-finder into the new local pack lab
- **Reason:** the owner gave the lab one home: its tooling in lab/, its rules, skills and task in a
  pack of their own.
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-5
- **Mechanism:** the same carrier and trigger, in the lab pack.
