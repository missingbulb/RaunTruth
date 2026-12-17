## 2026-11-04 · born · a weekly mutation sweep over the default NoR finder
- **Source:** the owner, in this session: "When you reach a point where you're stuck and a given
  algorithm gives you suboptimal results - you need to try something new", naming five routes
  (mutate with a CV trick from a large pool, explain to a 5-year-old, a CV operation then a vision
  model, fuse algorithms that tie) and asking that tuning, performance and refitting each get a
  skill, predictably executed.
- **Reason:** the owner asked for these processes to run predictably; the sweep is cheap and its
  signal is what ideation starts from.
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-5
- **Mechanism:** a scheduled agentic task, at most weekly while the repo moves, its pull request
  left for the owner.
- **Rejected:** a code worker running the sweep in Actions and escalating only on new signal -
  deciding "new" needs the ledger read by judgment.

## 2026-11-04 · policy-changed · the ledger is read before growing, numbers are labelled as the lab's labels, the base is the default STATE.md names
- **Reason:** a review of the skill against Anthropic's skill best practices, the house style and
  the code found missing invocations, rules owned twice and hand-offs the family lacked; applied.
- **Actor:** @missingbulb (owner), who asked for the review.
- **Model:** claude-opus-5-5
- **Mechanism:** the same scheduled agentic task.
- **Rejected:** a task-local precondition for commits under the NoR finders, the pool or the ground
  truth - deferred until weekly runs show substantive-change firing on page-only weeks.

## 2026-11-07 · reworded · its setup scores instead of fetching (#815)
- **Reason:** `ground_truth.py fetch` is gone; `score` downloads what scoring needs the first time.
- **Actor:** @missingbulb (owner).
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

## 2026-11-22 · policy-changed · the run stops clean when the study file says Review or Public
- **Reason:** WP7 of the study-stages plan: from Review on the study's algorithm and scores are frozen, so an
  unattended sweep that would change them ends its run with nothing changed; a code worker asks the lab for the stage.
- **Actor:** @missingbulb (owner), through the study-stages plan.
- **Model:** claude-sonnet-5-5
- **Mechanism:** the task's own code worker, `lab/stage.py`, and a first step of the worker doc doing the same where
  the id is only in the agent session's environment.

## 2026-12-10 · policy-changed · no secret handed to code-work; the lab finds NoR's settings file by listing its root (#1406)
- **Reason:** the release no longer holds settings-file ids in secrets; the lab lists the study's
  root, and the variable still wins where a session sets it.
- **Mechanism:** `code_work_optional_secrets` dropped; nothing else in the declaration moves.
- **Actor:** owner's design of 2026-12-10, carried out by a Claude session.

## 2026-12-16 · retired · the weekly sweep is dropped; the mutation method stays for running by hand (#1594)
- **Reason:** the owner saw no use in a sweep running every week unasked.
- **Actor:** @missingbulb (owner).
- **Landed:** #1594
