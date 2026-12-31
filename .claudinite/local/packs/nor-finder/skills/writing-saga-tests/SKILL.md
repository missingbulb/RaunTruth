---
name: writing-saga-tests
description: One test of a long user story, checked all along. Use before writing a saga or moving tests into one.
metadata:
  body: workflow
  usage:
    expect: judgment
  force-load-on-file-edits-paths:
    - "**/test_*_saga.py"
---

# Writing a saga test

A saga is one test that plays a long run of a person's actions on the whole system, checking at every point that the
state is right. Checking many things in one test is no fault here: the system is tested whole, and what matters is a
failure signal that is predictable and comes again on every run, not a test apart for each assertion.

## 1. Whether one fits

Sagas are not rare, and not the default. Write one where all of these hold:

- **The scenarios need a build-up.** Several of them first take the same actions, as a person would, to reach the
  state they are about.
- **It saves something**: running time, the machine, or test code.
- **Its story can be told in a sentence**, one a person using the system would recognize: "a user opens an image, runs
  the algorithm, fixes the model, saves it, locks it, and a further edit is refused because it is locked". Such a
  story, its state checked at each point, can stand for a large number of tests.

It does not fit:

- **A set of tests that is already good and quick.** A hundred tests each under half a second stay as they are.
- **Unit tests**: a few lines each, nothing outside them needed, however many there are.
- **Disparate tests that share only their start.** A browser to launch is a reason to look, not a reason to join. Where
  the sentence needs "and also", it is two sagas, or a saga and the tests left as they were.

In this repo the page tests that launch a browser and act as a user are where to look.
`web-tests/explore/test_explore_saga.py` shows the mechanics (named steps, checks collected, walks side by side). Its
subject is a tool, the explorer, so its walks go wider than a user's story should.

## 2. What makes it no worse than the tests it replaces

Each of these answers a way a long test hides a fault. Without one of them, the saga is the worse test:

- **The state is checked at every point of the story**, not only at its end: what the page shows and what was kept or
  sent, right after the action that changes it. A failure then names the action.
- **Every step has to have been done.** Assert that no step erred, but those named as meant to. Three of the
  explorer's old cases passed with their click landing on nothing.
- **What is found is compared whole, never searched.** Assert that a lane's findings, writes or errors are exactly the
  expected ones, each at its step. One comparison then covers every "this is not a fault" case at once, and those no
  one thought of.
- **A silent step shows it was exercised.** Where a case proves that nothing is reported, also assert the thing that
  could have been (the 404 heard, the write made, the rules asked).
- **Checks are collected, not raised.** Each is a sentence naming its aspect; the test fails at the end with all that
  did not hold, so that one failure does not hide the next until another run. A step the rest of the story stands on is
  the exception: where it fails, stop there and say what was left unchecked.
- **Steps have names, not numbers**, so that adding one moves no other check.

## 3. What stays out

- **What needs no build-up**: a rule, a parser, a verdict on made-up input. Keep it a unit test, which runs in the quick
  loop and tries the inputs a story never meets.
- **What an earlier step would settle.** The explorer remembers each control clicked, so after that click a rule that
  excuses it can no longer be tested. Put such a case first, in another lane, or outside.
- **What is about a fresh start or a second visit**: a first visit, a kept draft, an upgrade. Those are separate
  tests by the `test-the-boundaries` rule.
- **What measures** time, memory or load: the lanes beside it change the number.
- **What comes and goes.** A `flaky` mark on a saga would excuse everything in it. Fix the cause, or keep that case
  in a test of its own until it is fixed.
- **What is no part of the story.** The file is named for its story; a step that has to be explained apart from it
  belongs elsewhere.
- **What only some engines can run**, unless it is a lane of its own that the others leave out.

## 4. Moving tests into one

1. **Run the old tests** and keep each one's time and the records it wrote (steps, logs, pictures).
2. **Read the records, not the verdicts.** For each case write down the state it needs, its act, and the evidence that
   the act happened. A case with no such evidence proves nothing: give it a real step rather than copy it.
3. **Write the story's sentence, then place the cases on it**, each at the step that already makes its state. Leave
   the cases with no place on it where they are. What cannot be undone (signing out, access removed) comes late. A
   second person or another starting state in the same story is a lane beside it.
4. **Prototype the story in the scratchpad**, printing each step's error, changes and findings, until every step is
   done. A surprise is a wrong step or a real fault: find out which before writing an assertion around it.
5. **Write the test**, the old ones still in place, with everything section 2 asks in it.
6. **Prove it catches what they caught.** In a full copy of the repo (`cp -a`, as the site's build reads git), break
   the code under test: one break for each thing the old cases held, many in one run, in different lanes. Run the old
   case against each break the saga missed: caught there, the saga needs a step; missed there too, add a unit where it
   is cheap.
7. **Delete the old tests**, and say in the pull request what each break showed and what was not checked.
8. **Run it with every core kept busy**, then have CI pass it twice before it merges.

## 5. Making it fast

A saga's running time is the time of one round of fixing it: failures hidden behind each other cost a whole run each.
Its time is therefore part of whether it is any good.

Time each step before changing anything; in the explorer's the page was the small part.

- **Look for steps as long as a limit.** One that takes a round 10 s is waiting for something that never comes: fix
  the wait.
- **Do at once what does not depend on each other**: a picture drawn while the page is read. Take from the browser
  what a second process was started for.
- **Skip the command line where it is not the subject**: talk to the session as its client does, and go through the
  client for a few steps, so it stays tested.
- **Run lanes side by side**, three on a four-core runner, the short ones sharing one. The saga lasts as long as its
  longest lane, so move steps out of that one first.
- **Keep it under the longest test there already is**, which sets the length of a runner; past that, split the story
  where a person would pause.

Finish as the `test-times-refreshed` rule says. `cpu_costs.py` rewrites the whole record from the run it is given, so
feed it a run of every test; for the saga alone, add its line to `cpu_costs.json` by hand.

## 6. Adding to one later

Read the story's sentence first: what it does not cover goes elsewhere. Then look for a step that already does the act,
and add a check to it. Otherwise add a named step where the state suits, see its check fail on the fault it is for, and
see that no other check changed.
