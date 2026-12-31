---
name: exploring-the-ui
description: The page's final check before hand-off: users with goals and wandering testers walk it in made-up worlds. Use when finishing feature work.
metadata:
  body: workflow
  usage:
    expect: triggered
---

# Exploring the UI before hand-off

One pool of differently minded people walks the page, each in a world: a scenario of `web-tests/explore/worlds/` (the
study and its stage, the Drive tree, who Drive lets read and write it, who is signed in and as what, the window). The
world decides what can happen, the person what is noticed. Each is a fresh subagent playing a character of
`web-tests/explore/personas.json`, with its own interest, peeve and habit, and has 25 actions on the page. They differ
in what they know and what they are there for:

- **Users** know only the screen, and come for something: a goal of the world's. What is learned is whether they
  understood, whether they got it, and whether they know that they did. Now and then their hand slips: the tool presses
  what they could take for the thing they meant, and says so only as they end. A good page shows what was done and lets
  it be undone; that is a hope, not a requirement, so what a slip shows is a gap or a call, never a bug.
- **QA** know every requirement, so nothing the page is meant to do surprises them. They wander.
- **Designers** have an eye, and the owner's design questions in mind. They wander.
- **Security testers** have an ordinary account, its Google Drive and the page's published code. They wander, looking
  for what someone could exploit on the live site.

A character is data: add one where a kind of person is missing. They drive `web-tests/explore/session.mjs`, one
command at a time; the page's rules are checked after each of their actions too.

Beside them runs the **random walk** (`explore.mjs`), a script and no person: at each step it uses one of the page's
controls, or has the world do something, with no goal in mind, and checks what that changed against the page's rules. It costs no tokens, so it goes far.

**Every subagent here, a persona or a judge, is of the `page-explorer` type** (`.claude/agents/page-explorer.md`): on Opus,
whatever model you run on, with two tools and none of this project's rules or skills. Any other type starts by reading
all of those, some 85,000 tokens that cost a third of the walk and tell a user what no user knows.

## 1. Choose the worlds

Take every world whose person the change reaches, and one it should not: a change for annotators runs `annotator`
and `offline-tagger`, and `visitor` too, to see what the change shows someone it is not for. A change to
signing in or to what Drive lets someone do runs `first-visit`, `shared-computer`, `expired-token`, `member` and `stranger`. A situation no world sets up gets a world of its own: a new file in `worlds/`, data alone, the same
fields as its neighbours, its `goals` the person and what they came to do, in their words; a world needing a fake to
do what it cannot yet is a knob on that fake, and a system no fake answers is the owner's call
(fakes-for-outside-systems).

## 2. The random walk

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

## 3. The people

Cast them over the chosen worlds; another seed moves each to another place. A count left out is every character of
that kind, but two security testers, whose walks cost double; for one change a few do, the kinds it touches:

```
node web-tests/explore/cast.mjs --seed 1 --worlds annotator,visitor --users 3 --qa 1 --designers 1 --security 1 --out /tmp/explore/cast
```

For each it prints the command that starts the page and the path of its brief, filled in from
[user](user-brief.md), [QA](qa-brief.md), [designer](designer-brief.md) or [security](security-brief.md). Run the
command, then tell a **fresh** `page-explorer` subagent (never a fork, which carries this
session's knowledge of the page) to read that brief and do what it says, and nothing more; to a QA or a security tester
say also where the repository is. One session a subagent, four at a time, each page started only as its walker is:
one left idle for half an hour closes. When it reports, run `DIR/page end --findings N` if it
did not, and read `DIR/session.md`. A walker that declines or dies is replaced by a fresh one, once.

The tool holds the order: an action is refused without what the persona expects, the next until it has said how the
last went, and any past the walk's length.

**A user's isolation** the tool cannot hold: the subagent knows how software usually works, as a real newcomer does,
and it can read files it is only asked not to. The tell that it read more than the screen is an expectation in
words only the code has; `session.md` lists those it finds under "Words only the code has", and a session with any is
run again with a fresh subagent.

**What a security tester finds is never written where the public reads it**: no issue, pull request, commit message or
test name, this repository being public, until the fix is live. The session holds it for the owner: end its last
message with each weakness whole, in plain words, who could do what to whom first, then the evidence and the smallest
fix. Where an issue is filed, it says only how many there are and links the session, which opens for the owner alone. A
change that shows what one person wrote to another, reads an address, or asks for a permission is walked by one.

## 4. Triage each finding

**Make sure of it, now.** A finding goes on only where it was real when it was recorded; that it cannot be found again
later, once other changes merged, is no fault of it. For a random walk's:

```
node web-tests/explore/explore.mjs --confirm RUN/steps.json
```

- *not found again*: dropped, and counted.
- *only after what the walk did to the world*: real only where the page answers that trouble badly; the judge decides.
- *holds*: goes on.

A session's finding is replayed from its `steps.json`, and `shots/final.png` looked at for what it says it saw.

**Think it over.** Hand every finding left, a session's too, and every user's session whole, for how its goal really
went, to a fresh subagent with [judge-brief.md](judge-brief.md):
someone who did not walk weighs the screenshots, the steps before and the requirement. *Unfamiliar* is not a
finding, only that no rule of the explorer's speaks of what it saw: the judge names it or it is a mistake. Read each
answer against its evidence before taking it.

Keep every answer whole as `OUT/judged/K.md`, OUT being the folder the cast was given, and in a file there of your own
a heading for each finding set aside as known (`## WALK finding N: known #ISSUE`) and each walk that could not be had
(`## WALK not walked: WHY`). Before anything is filed or handed over, this must pass; what it names is judged first,
never waved through:

```
node web-tests/explore/account.mjs OUT
```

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
  screenshot at two device pixels to a CSS pixel (a random walk's `owner/` one, a session's `-sharp` one); never decide
  it by changing the page.
- **Accepted before** - drop it. What the owner accepts is written in the requirement it is about, in
  `dev/requirements/requirements.md`, as a sentence of its own: "Accepted by the owner on DATE: a person may ...,
  and ...". That sentence is the only memory of it.
- **A mistake** of the explorer's, the largest class - fix it where it is wrong, with a test that failed on it, and
  tell the owner only how many there were: a change that is right is declared in its family's `may` (or `must`,
  where the action always makes it) in `effects.json`; a fake that answers unlike the system it fakes is fixed; a
  check that cannot tell right from wrong is taught what it lacks, or goes.
- **A goal** that a user missed, or got without knowing it - what stopped or misled them is a finding, named as above.
  One they thought they had and had not comes first of its class: they leave with work they do not know is lost.
- **Security** - as step 3 says.

Then run again what found something: the random walk's seeds, and the goal with a fresh user. Each fixed finding is
gone, and nothing new came.

## 5. Hand it over

Say in the pull request: the random walk's worlds, seeds and steps; each user's goal, whether they got it and whether
they knew, with each hesitation; what QA found and the requirement it breaks; the designers' findings, the most
bothersome first; that security walked, and how many weaknesses, never which. Then what was fixed, how many findings
were the explorer's mistakes, and which misunderstandings and calls wait on the owner, with their screenshots.

## What nobody sees

What a canvas draws beyond a look at its screenshot, anything that needs a long wait or the clock, a page opened
offline (the stand-in Google turns the service worker off, so the walk goes to another page online alone), what a
real worker computes (the stand-in answers TestStudy's sums), a native tooltip as it is drawn (its words are
listed), and motion faster than the frames the browser hands over. Check those by eye, or with a page test.
