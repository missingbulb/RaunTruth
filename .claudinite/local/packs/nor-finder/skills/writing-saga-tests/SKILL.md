---
name: writing-saga-tests
description: One long test for many that share a costly start. Use before writing a saga, or moving tests into one.
metadata:
  body: workflow
  usage:
    expect: judgment
  force-load-on-file-edits-paths:
    - "**/test_*_saga.py"
---

# Writing a saga test

A saga is one test that starts a costly thing once (a world, a page, a session) and takes it through a story whose
steps each prove something. `web-tests/explore/test_explore_saga.py` is the one to copy from: it took over about 40
tests of the explorer, and runs in less than the longest of them did.

## 1. Whether one fits

Measure the start and a step first. A saga fits where both hold:

- **The start is most of each test's time.** The explorer's took 1.2 to 1.7 s, a step 0.2 to 0.4 s, and most cases
  took one to three steps.
- **The cases are about one tool or page, under few starting states.** Each different start (an account, a world) is
  another lane; with nearly as many lanes as cases there is nothing to share.

Otherwise shorten the tests one by one, as the `long-test-shortened` rule says.

## 2. What makes it no worse than the tests it replaces

Each of these answers a way a long test hides a fault. Without one of them, the saga is the worse test:

- **Every step has to have been done.** Assert that no step erred, but those named as meant to. Three of the
  explorer's old cases passed with their click landing on nothing.
- **What is found is compared whole, never searched.** Assert that a lane's findings, writes or errors are exactly the
  expected ones, each at its step. One comparison then covers every "this is not a fault" case at once, and those no
  one thought of.
- **A silent step shows it was exercised.** Where a case proves that nothing is reported, also assert the thing that
  could have been (the 404 heard, the write made, the rules asked).
- **Checks are collected, not raised.** Each is a sentence naming its aspect; the test fails at the end with all that
  did not hold. A lane that breaks off says so and leaves the other lanes running.
- **Steps have names, not numbers**, so that adding one moves no other check.

## 3. What stays out

- **What needs no start**: a rule, a parser, a verdict on made-up input. Keep it a unit test, which runs in the quick
  loop and tries the inputs a story never meets.
- **What an earlier step would settle.** The explorer remembers each control clicked, so after that click a rule that
  excuses it can no longer be tested. Put such a case first, in another lane, or outside.
- **What is about a fresh start or a second visit**: a first visit, a kept draft, an upgrade. Those are separate
  tests by the `test-the-boundaries` rule.
- **What measures** time, memory or load: the lanes beside it change the number.
- **What comes and goes.** A `flaky` mark on a saga would excuse everything in it. Fix the cause, or keep that case
  in a test of its own until it is fixed.
- **What has a different subject.** A saga is one tool's or one page's; the file name says which.
- **What only some engines can run**, unless it is a lane of its own that the others leave out.

## 4. Moving tests into one

1. **Run the old tests** and keep each one's time and the records it wrote (steps, logs, pictures).
2. **Read the records, not the verdicts.** For each case write down the state it needs, its act, and the evidence that
   the act happened. A case with no such evidence proves nothing: give it a real step rather than copy it.
3. **Sort the cases into lanes** by starting state, then order each lane: what only looks, then what changes, then
   what cannot be undone (signing out, access removed). Let one step serve several cases, and use a step the story
   takes anyway before adding one.
4. **Prototype the lanes in the scratchpad**, printing each step's error, changes and findings, until every step is
   done. A surprise is a wrong step or a real fault: find out which before writing an assertion around it.
5. **Write the test**, the old ones still in place, with section 2's five in it.
6. **Prove it catches what they caught.** In a full copy of the repo (`cp -a`, as the site's build reads git), break
   the code under test: one break for each thing the old cases held, many in one run, in different lanes. Run the old
   case against each break the saga missed: caught there, the saga needs a step; missed there too, add a unit where it
   is cheap.
7. **Delete the old tests**, and say in the pull request what each break showed and what was not checked.
8. **Run it with every core kept busy**, then have CI pass it twice before it merges.

## 5. Making it fast

Time each step before changing anything; in the explorer's the page was the small part.

- **Look for steps as long as a limit.** One that takes a round 10 s is waiting for something that never comes: fix
  the wait.
- **Do at once what does not depend on each other**: a picture drawn while the page is read. Take from the browser
  what a second process was started for.
- **Skip the command line where it is not the subject**: talk to the session as its client does, and go through the
  client for a few steps, so it stays tested.
- **Run lanes side by side**, three on a four-core runner, the short ones sharing one. The saga lasts as long as its
  longest lane, so move steps out of that one first.
- **Stop at the longest test there already is.** A saga longer than that sets the length of its runner: split it by
  subject.

Finish as the `test-times-refreshed` rule says. `cpu_costs.py` rewrites the whole record from the run it is given, so
feed it a run of every test; for the saga alone, add its line to `cpu_costs.json` by hand.

## 6. Adding to one later

Look for a step that already does the act, and add a check to it. Otherwise add a named step where the state suits, see
its check fail on the fault it is for, and see that no other check changed. A new starting state is a new lane, and
needs section 1's measure again.
