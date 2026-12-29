---
name: exploring-the-ui
description: The page's final check before hand-off, by QA, user, designer and security personas walking it in worlds on the tests' fakes, each finding judged. Use when finishing feature work.
metadata:
  body: workflow
  usage:
    expect: triggered
---

# Exploring the UI before hand-off

Four personas walk the page in a world, a scenario of `web-tests/explore/worlds/` (the study and its stage, the
Drive tree, who Drive lets read and write it, who is signed in and as what, the window). Each sees what the others
cannot:

- **QA** knows the spec. The explorer (`explore.mjs`) does one thing a person could do at each step, at random, and
  checks what the step changed against the page's rules.
- **User** knows nothing of the page. A fresh subagent is given a person and a goal, says what it expects before each
  step and whether that happened after it. Its findings are the mismatches and the hesitations.
- **Designer** looks. A fresh subagent walks the same flows with the owner's design questions, answering each from a
  screenshot, an action's frames or a count of how the controls look.
- **Security** attacks. A fresh subagent, signed in as an ordinary account with its own Google Drive, looks for what
  someone could exploit on the live site.

**Every subagent here, a persona or a judge, runs on Opus**, whatever model you run on: pass `model: "opus"` to the
Agent tool each time. A scheduled session, and the subagents it starts unnamed, run on a weaker one.

Within its kind each persona is a character of `web-tests/explore/personas.json`, with its own interest, peeve and
habit, so that no two walks notice the same things. A character is data: add one where a kind of person is missing.

The user, the designer and the security persona drive `web-tests/explore/session.mjs`, the same walk taken one
command at a time; the
header of each script says what it takes.

## 1. Choose the worlds

Take every world whose person the change reaches, and one it should not: a change for annotators runs `annotator`
and `offline-tagger`, and `visitor` too, to see what the change shows someone it is not for. A layout change runs
`phone`, whose findings are calls, the page supporting no phone. A change to signing in or to what Drive lets someone do runs `first-visit`, `expired-token`, `member` and
`stranger`. A situation no world sets up gets a world of its own: a new file in `worlds/`, data alone, the same
fields as its neighbours, its `goals` the person and what they came to do, in their words; a world needing a fake to
do what it cannot yet is a knob on that fake, and a system no fake answers is the owner's call
(fakes-for-outside-systems).

## 2. QA: the seeded walk

Weight up what the change touched, never restrict the walk to it: how it works beside the unchanged parts is half
of what the walk is for. `--focus-diff` takes the ids the change's own lines in `web/` and the studies' `web/` name;
add `--focus` terms (an id, a word of a control's text, a family of `effects.json`, an event) for what the change
affects without naming it.

Run each world on seeds 1, 2, 3 and on, 150 to 300 steps a seed, until two seeds in a row add no finding the
earlier ones did not have (a finding's `sig` in `steps.json` is the same wherever it recurs). Write the runs
outside the repo (the default), never into a commit.

```
for s in 1 2 3; do node web-tests/explore/explore.mjs --world owner --seed $s --steps 200 --focus-diff origin/main --out /tmp/explore/owner-$s; done
```

## 3. User: someone who does not know the page

Cast this step's sessions and the next two's at once, over the chosen worlds; another seed casts other characters
and goals:

```
node web-tests/explore/cast.mjs --seed 1 --worlds annotator,visitor --users 3 --designers 1 --security 2 --out /tmp/explore/cast
```

For each session it prints the command that starts it and the path of its brief, filled in from
[user-brief.md](user-brief.md). Run the command, then tell a **fresh** subagent (the Agent tool's general-purpose
type, never a fork: a fork carries this session's knowledge of the page) to read that brief and do what it says, and
nothing more; one session a subagent, several in parallel. When it reports, run `DIR/page end` if it did not, and
read `DIR/session.md`.

The tool holds the order: an action is refused without what the persona expects, and the next is refused until it
has said how the last went. What the isolation cannot hold: the subagent knows how software usually works, as a
real newcomer does, and it has file tools it is only asked not to use. The tell that it read more than the screen
is an expectation in words only the code has; `session.md` lists those it finds under "Words only the code has",
and a session with any is run again with a fresh subagent.

## 4. Designer: someone who looks

Cast and handed over the same way, from [designer-brief.md](designer-brief.md), each action also naming what the page
animated. It answers the owner's questions from evidence: a screenshot, an action's contact
sheet (its frames in order, with how long after the action each was drawn), or `styles`, which gathers the controls
on show by how they look and names the odd one out.

## 5. Security: someone looking for a way in

Cast and handed over the same way, from [security-brief.md](security-brief.md), as an account that does not run the
study. It may do what it likes with its own Drive, craft links and files, and read the page's published code; it looks
only for what the live site would suffer, never for holes in the fakes or the harness, and reaches no real service.
A change that shows what one person wrote to another, reads an address, or asks for a permission runs it.

**What it finds is never written where the public reads it**: no issue, pull request, commit message or test name,
this repository being public, until the fix is live. The session holds it for the owner: end its last message with each
weakness whole, in plain words, who could do what to whom first, then the evidence and the smallest fix. Where an
issue is filed, it says only how many there are and links the session, which opens for the owner alone.

## 6. Triage each finding

**Make sure of it, now.** A finding goes on only where it was real when it was recorded; that it cannot be found again
later, once other changes merged, is no fault of it. For a QA run:

```
node web-tests/explore/explore.mjs --confirm RUN/steps.json
```

- *not found again*: dropped, and counted.
- *only after what the walk did to the world*: real only where the page answers that trouble badly; the judge decides.
- *holds*: goes on.

A session's finding is replayed from its `steps.json`, and `shots/final.png` looked at for what it says it saw.

**Think it over.** Hand every finding left, a session's too, to a fresh subagent with [judge-brief.md](judge-brief.md):
someone who did not walk weighs the screenshots, the steps before and the requirement. *Unfamiliar* is not a
finding, only that no rule of the explorer's speaks of what it saw: the judge names it or it is a mistake. Read each
answer against its evidence before taking it.

**Then the details**, for what is a bug or a gap. Shrink it to the fewest steps that still find it:

```
node web-tests/explore/explore.mjs --replay RUN/steps.json --upto STEP
node web-tests/explore/explore.mjs --shrink RUN/steps.json --finding 'SIG'
```

Then generalize it: the shrunk steps are one instance, and the finding is the cause they share with their siblings.
Swap each step left for a sibling - another menu for the one opened, another dialog for the one opened, another
control of its family, the step on a fresh page rather than after an earlier one - replay each, and keep only what
the finding needs. Name it by that cause ("a dialog opened a second time loses focus", never "the numbers toggle,
then Open from Drive"), with the variations tried, those that find it and those that do not.

A user's mismatch or hesitation, and a designer's finding, come with their step's screenshots in `session.md`; a
session's `steps.json` replays the same way. First drop, unreported, any finding about what a made-up study brings of
its own (TestStudy's marks, its Add a mark, its summary's words, all under `web-tests/studies/`): no user meets it. What
the shell does around it stays a finding. Then act on what the judge named it:

- **A bug** (a check failed, or the page did what no reading of it promises) - first decide whose it is. A
  shell-states finding is what the unreviewed harness says (shell-states-unreviewed): check it against
  `dev/requirements/requirements.md`, and where the spec does not say so, it is a call. A message an `allow` entry of
  `effects.json` names, or one a fake answers unlike the system it fakes, is the fake's: fix the fake. A page bug is
  fixed test-first: the shrunk steps become a test in `web-tests/` that fails on the bug, then the fix, then the same
  test green (merge-proven-fix).
- **A gap** (what a person plainly expects is missing) - fix it where the requirement is plain and the fix small;
  otherwise it is a call.
- **A misunderstanding** (the page did what the spec asks, and a person read it otherwise) - not a fault, and often
  nothing to fix, but the owner's to decide each time. Put it with what the person tried, what they expected and
  what on the screen led them to it, what the page did and the requirement that means it to, and the choices: accept
  it, people being expected to know this; change the words or the look; change what the page does.
- **A call** (taste or policy, as nearly every designer's finding) - ask it, one question an item, with its
  screenshot at two device pixels to a CSS pixel (a QA finding's `owner/` one; a session's are all so); never decide
  it by changing the page.
- **Accepted before** - drop it. What the owner accepts is written in the requirement it is about, in
  `dev/requirements/requirements.md`, as a sentence of its own: "Accepted by the owner on DATE: a person may ...,
  and ...". That sentence is the only memory of it.
- **A mistake** of the explorer's, the largest class - fix it where it is wrong, with a test that failed on it, and
  tell the owner only how many there were: a change that is right is declared in its family's `may` (or `must`,
  where the action always makes it) in `effects.json`; a fake that answers unlike the system it fakes is fixed; a
  check that cannot tell right from wrong is taught what it lacks, or goes.
- **Security** - as step 5 says.

Then run again what found something: the QA seeds, and the goal with a fresh user. Each fixed finding is gone, and
nothing new came.

## 7. Hand it over

Say in the pull request, persona by persona: QA's worlds, seeds and steps; the user's persons and goals, how many
steps went otherwise than expected and each hesitation; the designer's findings in its own order, the most
bothersome first; that security walked, and how many weaknesses, never which. Then what was fixed, how many findings
were the explorer's mistakes, and which misunderstandings and calls wait on the owner, with their screenshots.

## What nobody sees

What a canvas draws beyond a look at its screenshot, anything that needs a long wait or the clock, a page opened
offline (the stand-in Google turns the service worker off, so the walk goes to another page online alone), what a
real worker computes (the stand-in answers TestStudy's sums), a native tooltip as it is drawn (its words are
listed), and motion faster than the frames the browser hands over. Check those by eye, or with a page test.
