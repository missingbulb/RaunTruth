## 2026-11-21 · born · an exploratory walk of the page as the last check before hand-off (#1015)
- **Source:** the owner, as the orchestrating session relayed it: load the UI in isolation and "play" with it,
  random but reasonable, exercising the changed actions beside the unchanged ones, on fakes instrumented for every
  kind of user; fix bugs and simple gaps, and screenshot what is the owner's call.
- **Reason:** preset specs and paths check only what someone thought to write down; a seeded walk with oracles
  finds what the change does beside the rest of the page.
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-5
- **Mechanism:** a rule naming the trigger, finishing feature work before hand-off, which no file edit predicts,
  so it stays prose; the procedure in a workflow skill it names; the tool under `web-tests/explore/`.
- **Retire when:** the explorer runs on its own for every page pull request and reports there, leaving no
  hand-off step for a session to remember.

## 2026-11-25 · strengthened · the walk is taken by three personas, QA, a user and a designer
- **Source:** the owner: "Currently it simulates a user who knows what they are doing ... in a
  'white box' way - you have all the spec in front of you. I want to have the random walk be done by
  3 different personas: QA, graphic designer, and user ... before a UI action is taken, the 'user'
  is asked to hypothesize what would happen, then do the action, then ask the user if that is what
  they expected."
- **Reason:** a walk checked against the spec finds where the page breaks its own rules, never where
  the rules surprise a newcomer or the page looks uneven.
- **Actor:** @missingbulb (owner).
- **Model:** claude-fable-5-2
- **Mechanism:** the same workflow skill, its description naming the personas; the
  hypothesis-act-verdict order is held by `web-tests/explore/session.mjs`, which refuses a step out
  of order, rather than by the brief's prose; the user is a fresh subagent because a fork carries
  the session's knowledge of the page.
- **Rejected:** playing the user in the main session (it has read the spec); a prose-only
  instruction to state the expectation (a step described in prose is one the agent can skip).
- **Retire when:** the personas' walks run on their own for every page pull request and report
  there.

## 2026-12-08 · reworded · the tests' study is named TestStudy (#1335)

- **Reason:** the owner renamed the tests' own study from Fixture.

## 2026-12-20 · strengthened · a shrunk finding is generalized to its cause before it is filed
- **Source:** the owner, on #1716: "if a specific thing does something - the explorer should try thing2 to see if
  it's the same effect, and submit that as 'doing things (thing1 and thing2) causes effect'."
- **Reason:** #1716's shrunk steps named a menu and a toggle the bug had nothing to do with; its cause was the
  dialog's second opening.
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-5
- **Rejected:** a `--generalize` mode in `explore.mjs`, left until the prose step proves easy to skip.
- **Retire when:** the explorer generalizes a shrunk finding itself.

## 2026-12-21 · reworded · the user brief names right-click, double-click, edge drags and held keys
- **Source:** the owner, on #1748: "Add the explorer features that are missing", after novice runs
  of the tips could not right-click, hold a key or drag the left bar's edge.
- **Reason:** the session gained those acts; the brief is where a persona learns them.
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-5

## 2026-12-29 · strengthened · findings about a made-up study's own parts are dropped at triage
- **Source:** the owner, asked whether to change TestStudy's Add a mark: "mention that we don't care
  about fake studies in the explorer walks."
- **Reason:** two personas reported it and it reached the owner as a page problem, though no user
  can meet it.
- **Actor:** @missingbulb (owner).
- **Rejected:** telling the personas; their briefs say nothing of the page, by design.
- **Retire when:** the walks run on a real study.

## 2026-12-29 · strengthened · a finding is confirmed and judged before it is filed; a security persona; characters
- **Source:** the owner: "making sure the issue was an issue at the time of recording is a must";
  "think about the finding before filing"; personas given "all different interests, peeves and
  preferences"; a security persona "to only detect weaknesses that could potentially be exploited on
  the live site, and not exploit the testing system", allowed "to manipulate their own Google Drive
  files and folders"; and that a user's misunderstanding "might be okay", to be decided together.
- **Reason:** half the weekly findings were the explorer's misreadings, seven of them the
  unexplained-change check alone, which never led to a change of the page.
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-6
- **Rejected:** a list of accepted findings beside the explorer: what the owner accepts refines the
  requirement it is about, where the next judge reads it anyway. Dropping the unexplained-change
  check: it is evidence for the judge.
- **Retire when:** the explorer runs on every page pull request and its findings need no judge.

## 2026-12-29 · reworded · one pool: users come with a goal, everyone else wanders; all on Opus
- **Source:** the owner: "reconsider how we should let all of the personas be in the same pool of
  differently minded users. The QA is also a user. It's just a user that knows all of the
  requirements"; that goals show whether users "understand what they're doing and are they
  achieving it", and matter less for a tester; and "I want the Explorer subagents to use Opus."
- **Reason:** every persona was sent on an errand and told not to explore, so the only wandering was
  a script's, which has no mind; what a user said they got done was never held against what was
  really saved; and a scheduled session starts on the routine's Sonnet, its subagents with it.
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-6
- **Rejected:** everyone wandering, which loses whether a person can get a thing done; QA reading all
  the requirements first, long and reread at every step: they read each view's before acting there.
- **Retire when:** wanderers find no more than the random walk does over two months.

## 2026-12-29 · strengthened · walkers and judges start empty; a lost walk stops the filing; the judge names its pictures
- **Source:** the owner, shown what the week's subagents did and cost: "Is it possible to spin up
  sessions without the 89,000 tokens?", then "Make all those fixes".
- **Reason:** each subagent began by reading 89,000 tokens of rules written for developers, which
  cost about a third of its walk and spoiled a user's ignorance; a user who never found how to mark
  a damaged area was passed to no judge and reached no issue; a judge named six things and opened
  pictures for two, blaming the made-up study for what the page itself hides.
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-6
- **Mechanism:** `.claude/agents/page-explorer.md`, two tools and no project rules, measured at
  3,900 tokens; `account.mjs`, exit 1 while a walk is lost; `meant.mjs` in place of a requirements
  file too long to read; pictures of one pixel to a CSS pixel, the sharp ones beside them.
- **Rejected:** the phone world, whose every finding was accepted already
  (`req/shell/browsers/supported`).
- **Retire when:** subagents start without the project's rules by themselves.

## 2026-12-30 · reworded · a walker may draw a shape with more than one --to
- **Reason:** a straight drag encloses nothing, so no walker could mark an area (#1861).
- **Actor:** the nor-finder/ui-walk run.

## 2026-12-30 · reworded · the held-key example is Tile's new key, t
- **Reason:** the view keys moved from the numbers to Q, W, E, R and T.

## 2026-12-31 · strengthened · a user's hand slips now and then, untold until they end
- **Source:** the owner: a user may decide on X, do Y and expect X's outcome.
- **Reason:** a mis-click shows whether the page says what was done and lets it be undone, which no
  careful walk does.
- **Actor:** @missingbulb (owner).
- **Mechanism:** the session tool slips by a seed, not the walker, who would know of a slip they
  made.
- **Rejected:** a bug for each slip gone unnoticed: the owner holds it as a hope, not a requirement.
