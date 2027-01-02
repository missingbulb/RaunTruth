# nor-finder — this repo's own pack

The home for everything **specific to this repository** and its shell: the rules below, and
beside them the checks, skills and tasks that carry them. Nothing local needs a home invented for
it — this is that home. This file is loaded into every session through the rules index, so what
lands *here* should be a directive an agent can act on, not a description of how something works;
a rule a deterministic check can enforce belongs in this pack's `declared-checks.json` instead,
and a procedure with a nameable trigger in its own `skills/<name>/SKILL.md`.

What is specific to one study lives in that study's folder, never in this pack. A lesson that would
hold in another repo does not belong here — propose it to the Claudinite canon instead, where
every repo gets it.

## Where the work lives

- **Starting work in a folder you have not read this session, or placing a new file** - read
  `REPO_STRUCTURE.md` first, the one-screen map of which folder owns what, and put the file in the
  folder that owns its subject. (read-repo-structure)

- **Working from a Claude project (its shared folder, threads and project memory)** — the repo is
  where the work lives; the project is only a tool that helps the repo grow. Commit every piece
  of processing code, every instruction, skill, label set, ledger and the current state
  (each study's `STATE.md`) to the repo, in a PR, as part of the change that produced it and
  not as a later clean-up. The shared folder may hold only temporary processing artifacts:
  renders, caches, contact sheets and other outputs that validate the repo's algorithm and can
  be regenerated from it. Before replying that work is done, check that nothing the next session
  would need exists only in the project. (working-claude-project)

- **Writing a design for work ahead** (a plan, an investigation, a proposal to review) - keep it in a
  Claude doc for as long as the work runs, never as a file in the repo; once it lands, the code, the
  requirements and the tests tell it alone, so put there what the next reader needs and delete the
  doc. (designs-outside-repo)

- **Starting on an issue you picked yourself, or on files another session may be changing** -
  search the open pull requests for the issue's number and for the paths you will change, and
  build on what an open one makes true or ask: parallel sessions here otherwise redo or undo each
  other's work. (in-flight-work-first)

## What a study gives the shell

- **Giving the shell something that varies by study** (its algorithms, channels, steps, their
  numbers) - contribute it as data the shell reads, named in `study.json`, and leave every decision
  about it to the shell; never write study code that builds or draws what the shell could own once.
  (study-contributes-data)

## A study's samples

- **Needing a fact about a study's samples or acquisition that the files do not carry** (the
  z-step, a stain, an objective, which region an image shows) — ask the owner for it in the
  thread, as one direct question, before treating it as unknown; a listed "open question" is not
  asking.
  Record the answer, with who gave it, where the value is read from (the study file, set in Study
  Setup, or the study's own `study.json`). (ask-before-unknown)

## Production and its tests

- **A test needing the page to behave otherwise than it does on the live site** — change the
  testing surface (a stand-in, a route, a seeded browser key, a shared helper beside the tests),
  never `web/` or a study's `web/`: the production code is written for the live site alone.
  (tests-bend-test-surface)

- **Testing that the page keeps something** (a setting, a draft, a cache) - assert what the action
  stored, and apart, open a fresh context with that storage seeded; never reload or open another tab
  between them, unless visiting again is the case itself, said on its line (`second-visit-in-test`).
  (test-the-boundaries)

- **Faking something in the tests** - fake a system the page reaches beyond its own code (an API, a
  CDN, a sign-in, the deploy, a process) once, in `web-tests/fakes/`, active in every test, at the
  seam nearest that system, replacing only its own part, with knobs a test sets; fake the repo's own
  code rarely (a new fake asked first, `world-api-approved`). (fakes-for-outside-systems)

- **Planning a new fake or a new world API** (a module in `web-tests/fakes/`, an export of
  `web-tests/world.mjs`, a method of its world or device) - put each to the owner as its own
  approval question before building it, never folded into an approved plan. (world-api-approved)

- **Writing a page test or a driver** - arrange, act and read through `web-tests/world.mjs` alone
  (its intents, verbs, readers and inspectors); a Playwright driver that cannot, by its own code or
  a helper's it imports (an instrument, a raw page call, a process), opens its header with a
  `How it works:` block. Every other test only has its category in the census, never this demand;
  `tests-aaa-or-explained` holds both. (tests-aaa-or-explained)

- **Setting up what a test needs** (users and what Google lets them do, their Drive, the deploy, the
  studies, a device and what it keeps) - say it through `web-tests/world.mjs`, adding a missing
  intent there or on its fake once approved, never by reaching into a fake's state or writing the
  page's records by hand. (world-set-up)

- **A test case that makes the page warn or err** - declare it around that case with the harness's
  `expecting()`, by a loose pattern of a word or two, never the whole message; any other one fails
  the run, and is a bug to fix now. (expected-warnings-per-case)

- **Marking a part of the page `data-redraws`** (letting it past the page tests' no-rebuild guard) -
  first put that one place to the owner as its own approval question, and add its line to
  `redraws-approved.txt` with their answer; a pull request adding a line waits for the owner, never
  merged by you. (redraws-owner-approved)

- **Testing a motion the page makes** (a transition, an animation, a view transition) - check that
  it is on where it should be, that it starts and that it ends in the right state, through
  `web-tests/page_motions.mjs`; never how it looks on the way. (testing-motion-ends)

- **Waiting in a test for the page to have drawn** (a canvas, the 3D view) - wait for that surface's
  own draw, through `web-tests/page_frames.mjs`; a count of frames says only that frames passed, and
  a view that draws on demand may have drawn in none of them. (wait-for-the-draw)

- **Changing what the page reaches or keeps mid-test, or leaving it** (the network, a token, another
  device's write, a reload) - wait for `idle(page)` first, or hold the answer its work waits on with
  `held()`: work under way meets the change at a moment no test chose. (idle-before-world-change)

- **Starting work in the page that nothing awaits** (a debounce, a sync, a retry, a send on a click)
  - count it through `web/base/pending.js`, so a test's `idle()` covers it; uncounted, it outlives
  the case that set it off. (page-work-counted)

- **A test driver acting on one of several requests the page sends together** (releasing a held
  call, asserting what is outstanding) - wait until that request is in hand and pick it by kind or
  path, never by arrival order: the order varies under load and between engines.
  (pick-request-by-kind)

- **Waiting in a test for what an action causes** (a worker's answer, a request, a new tab) - start
  listening before the action: a listener attached after hears nothing, and the driver hangs to its
  bound. (listen-before-acting)

- **A test failing on every run of one engine** - file it as that engine's bug, in an issue of its
  own, never under a `flaky` mark: the mark is for a failure that comes and goes.
  (engine-failure-not-flaky)

- **Checking in a test a place or a size that a study's file keeps rounded** - allow what that rounding
  can move it, worked out from the rounding, never a smaller number that happened to pass: where a drag
  lands differs by engine, so a tighter limit fails on one of them. (allow-kept-rounding)

- **A test of every study failing on one study** - look for the same case failing on the others before
  filing it, and take it for the shell's or the test's own until shown to be that study's.
  (shared-failure-shared-cause)

- **The owner declaring a case unsupported** (a bug they will not fix, a use they do not serve) -
  record it as a test of that exact case asserting how it behaves today, passing, marked
  `unsupported(issue, why)`, and close the issue naming the test; the test census is the list of
  them, never a document. (unsupported-as-tests)

- **Testing code that needs a study's image** - draw a small one in the test; never a study's real
  data, which no test downloads. (tests-draw-images)

- **Building what a test case runs on** (an image, a model, a world's files, a list) - build only
  what its assertions read, sized just past the limit it tests, and a plain pattern over noise; a
  stored or full-sized input it asserts a sliver of hides what the case is about. Size is the point
  only in a test of load, speed or volume. (tests-minimal-inputs)

- **Asserting that a large output equals a known one exactly** (an image, an array, a long file) -
  keep and compare a hash of it, its shape and type included, never the stored output, unless a
  failure's difference would help find the fault; an output allowed to vary cannot be hashed.
  (large-outputs-by-hash)

- **Finishing feature work on the page, before handing it to the owner** - play with it through the
  explorer, `web-tests/explore/`, as the `exploring-the-ui` skill says: the change's worlds and
  focus, several seeds, each bug fixed test-first, each owner's call asked with its screenshots.
  (exploring-the-ui)

## The owner's ideas

- **Reporting on work the owner opened with an idea of their own** - say for each idea whether it
  was built, and keep one left out, for whatever reason, among the open items with that reason until
  they drop it; work done beside it never stands in for it. (owner-idea-accounted)

## Telling of a test run

- **Telling the owner how a test run went** - account for every test in one line, never only those
  that ran: ran of all there are, passed, failed, ignored under a `flaky` mark, postponed to another
  trigger with their last result there, then the Claudinite checks. The totals: (tests-said-in-full)

  ```
  python3 dev/tools/build/test_census.py
  ```

## The tests' speed

- **Running tests while working on a change** - run the quick loop after each edit worth checking,
  naming with `--with` the browser or long test of the scenario being changed, until it is green;
  the whole set is the pull request's run, never the loop. (quick-loop-while-working)

  ```
  python3 dev/tools/test-image/quick.py
  ```

  ```
  python3 dev/tools/test-image/quick.py --with PATTERN
  ```

- **Fixing one failure of a test of many cases** - keep the cases together where that shortens the
  run, and rerun the tests that failed last to reach the failure the first one hid, never the whole
  set: (failed-first-rerun)

  ```
  python3 dev/tools/test-image/quick.py failed
  ```

- **Writing or changing a test that takes over a second** - shorten it until it takes under three
  and runs in the quick loop (a smaller world, one page for several cases, a Node unit under the
  page test), or say on its line why it cannot. (long-test-shortened)

- **Writing or shortening tests that each build up the same run of a person's actions on the
  page** - weigh one saga, a user's story told in a sentence and checked at every point, where it
  saves time, machine or code; never for quick or unit tests, nor for disparate ones that share only
  their start. The `writing-saga-tests` skill says how. (saga-over-shared-start)

- **Starting or finishing work on how long the tests take** - start from
  `dev/tools/test-image/long_test_durations.json` as main holds it, waking the weekly `test-balance`
  task where it is stale, to see where the time goes; finish by refreshing it from the pull
  request's own run, with `--durations=0` set in `dev/tools/test-image/inside.sh` for that one
  commit and its runners' logs fed to `durations.py`, moving a file between the groups in
  `groups.json`, or a study's own, wherever one's total stands out. (test-times-refreshed)

  ```
  gh workflow run claudinite-scheduler.yml -f wake=nor-finder/test-balance
  ```

  ```
  python3 dev/tools/test-image/durations.py shards.log
  ```

  ```
  python3 dev/tools/test-image/shard.py totals
  ```

## What the page reaches

- **Planning a change that adds or alters a network call or a permission request** (the page's,
  the lab's or CI's: what is called, when, by whom, how often; a scope, a picker, a share) - put
  each one to the owner as its own approval question before building it, never folded into an
  approved plan. (network-calls-approved)

- **Planning how the page uses another outside service for a job one already does** (a storage
  system, a sign-in) - start from what each step a person takes needs and the best way the new
  service's own documents offer for it (a batch, a richer listing), never from the calls made to the
  first service. (new-service-from-the-need)

- **Reporting that an outside service cannot do what the page needs** - first check every route its
  documents list and find others hitting the same wall on its forum, since a limit nobody complains
  of is likely misread. (others-hit-the-wall)

## The page's controls

- **Placing items that are always there beside ones that come and go** (a list row's size, date,
  age tag or mark; a status bar; a row of controls) - anchor the always-there ones whole at the
  edges and the optional ones inward, and let variable content (text, a gauge, a slider) take the
  space left, so nothing optional moves, hides or squeezes an anchored item. (row-indicators-edges)

- **Placing icons, words or numbers beside each other in a row** (a button by a label, a checkbox by
  its text) - before showing it, measure on a screenshot at `deviceScaleFactor` 4 that the middles
  of what is drawn agree within 1 CSS px, since centred boxes do not centre what is in them;
  `beside-glyph` centres a line of words on its capitals. (row-drawn-middles)

  ```
  python3 web-tests/explore/ink_middles.py SHOT.png LEFT TOP RIGHT BOTTOM
  ```

- **Fixing something the owner flagged on the page** (a control skewing a layout, two items
  clashing, a stray label) - name its cause, find every other place in the change where the same
  cause shows, and fix them all in that change, saying which; the owner reporting one cause twice is
  a lesson missed. (fix-the-cause-everywhere)

- **Handing over a change to a flow on the page** (a dialog, a wizard, a form) - show the owner its
  screens in order, one per state a person passes through, a failure included, without being asked,
  each in the chat with a line saying what it shows. (show-flow-states)

- **Planning a change that would explain something on the page** (a hint, a subtitle, a line saying
  what a control does or where something came from) - say it in hover help, a tooltip or a `(?)`
  beside the control's label, never as a line of text on the page, however small and whatever
  wording the owner approved; put each such text to the owner as its own approval question first. A
  line shown only on an error or a refusal, saying what went wrong, is not such text.
  (ui-text-approved)

- **Showing a number on the page** (a size, a count, a share, a total) - draw it as a small widget,
  a bar, a gauge or a mini chart, with the exact figure in its hover help, rather than a line of
  text carrying it, wherever a widget says it as well. (numbers-as-widgets)

## The empty viewer's tips

- **Adding or changing a feature a person uses on the page** (a control, a key, a way of working) -
  weigh whether a tip would teach a person something they might miss, and where it would, add or
  update it in the same change, in an `addTips([...])` beside the feature or in the study's
  `study.json` `tips`, numbered next and never renumbered, its words put to the owner like any page
  text, and name it in the change's version history (`writing-version-history`);
  `test_tips_cover_keys.py` fails a key left without one. (feature-brings-tip)

## The studies' storage

- **Needing a fact from a study's Drive storage** (its settings file, its folders' listings, a
  migration list) - read it yourself, through the ids the environment's `RAUNTRUTH_STUDY_*`
  variables give and the link-shared files they lead to; never hand the owner a script or a
  console snippet to run for it. (read-study-storage-yourself)

## The page's version history

- **Changing what a user of the page sees** — tell it in a `Version-history:` line of one of the
  pull request's commit messages, at most 20 words a user reads and naming no study, or
  `Version-history: none`, which a change inside one study always says; never in a file the pull
  requests share. The `writing-version-history` skill says how. (page-version-history)

## Ground truth

- **Building or changing a study's ground-truth controls** (what its page shows in Setup, Develop or
  Analyze, where annotating is open) — load the `designing-ground-truth-tasks` skill first: the
  tasks in the left bar, one item at a time, area by area, the area framed.
  (designing-ground-truth-tasks)

## The shell's states

- **Working with `dev/requirements/shell-states.json`, a study's `states.json` grafted into it, or
  what they generate** — treat it as a development harness the owner does not review: never
  present a case there as approved, and bring each tentative or undecided case, and each change to
  what a state shows, to the owner as a question, a picture of the state the tests walk. A case no
  path reaches gets the path or the sample that reaches it, or is dropped; never ask the owner to
  decide it. (shell-states-unreviewed)

## The Tests workflow

- **Adding a job or step to the Tests workflow that neither builds nor runs tests** (a report, a
  measurement, a recording, a clean-up) - put it to the owner as its own approval question first;
  Tests holds the build and the tests alone, and other work goes in a task or a workflow of its
  own. (tests-workflow-tests-only)

## The diff's size

- **Writing a file a tool writes or records** (a generated map, a measurement, a fixture) - one fact
  to a line, keyed by a stable name rather than a position, in an order a new fact leaves alone,
  each line short; a change of one fact then shows one line. `diff-amplified` and `long-line-added`
  block the rest. (one-fact-per-line)

- **Committing a measured number** (a time, a size, a score) - round it to the precision its noise
  supports, and keep the stored value until a new measure leaves its band; a re-measured number that
  changes no decision still costs every reader of the diff its line. (measured-number-precision)

## Pushing

- **Pushing commits to a pull request's branch** - push once the batch of commits in hand is done,
  not after each one: every push starts a Tests run, so a burst of pushes runs the suite once per
  commit for a single result. (push-in-batches)

- **A pushed pull request showing no check runs, or one whose CI you are about to rerun or wait
  on** - read its mergeable state first: GitHub starts no `pull_request` workflow while the branch
  conflicts with its base, so merge the base in. (conflict-blocks-ci)

## Merging

- **Calling a branch's failing test pre-existing because it fails on `main` too** - compare where
  each run first failed; a flake that stops both early hides what fails after it, so rerun until
  `main` passes before clearing the branch. (pre-existing-same-failure)

- **A branch whose suite fails in a way not yet placed** - move its changes one logical change at a
  time onto a fresh branch off `main`, running the tests after each, and merge the ones that hold;
  the one that does not stays on the first branch, where the work goes on as a smaller change.
  (split-out-the-sound)

- **A test that failed on a pull request passing when run again** - it has turned flaky there:
  find why it failed and fix it, then show it stable under load, before the pull request merges;
  a green re-run never clears it. (merge-not-flaky)

- **A small pull request fixing a bug** — merge it yourself, unasked, once its first commit added
  a test that failed on the bug, a later commit fixed the bug, and the same test passed with no
  test file changed after that first commit. Any other pull request waits for the owner.
  (merge-proven-fix)

## Videos

- **Storyboarding a video** - build each scene from what it must convey and the moments that carry
  it, each by picture, voice or both in sync and lasting the longer of the two; never fit one
  channel into the other's time. `web/www/videos/README.md` says how. (storyboard-scene-first)
