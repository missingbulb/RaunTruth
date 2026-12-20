## 2026-11-16 · born · code waiting on a CSS motion's end says how it ends with animations off
- **Source:** the owner, after #969: "add some of those lessons to the project's local pack on how
  to do things".
- **Reason:** in #932/#969 timers turned into CSS motions were stopped by the animations-off rule,
  which strips every animation and transition: a popup no longer closed on leave and the busy
  counter froze.
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-5
- **Mechanism:** a regex over page code with an `ends with animations off:` marker; a CSS-only clock
  nothing listens to rides on timers-in-one-file's fix text instead.
- **Retire when:** animations off no longer cancels motions wholesale (an allow-list replaces `* {
  … !important }`).

## 2026-11-16 · reworded · the fix cut to the 32 words a declared check's message may run
- **Reason:** basics/declared-check-messages caps a fix at 32 words; the first run of the checks on
  a pull request (#974) found it past.
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-5

## 2026-12-02 · scope-changed · a study's tests/ split into algorithm-tests/ and web-tests/ (#1279)
- **Reason:** the owner split each study's tests by what they check; the paths and scans follow the folders.
- **Actor:** @missingbulb (owner).
- **Mechanism:** unchanged carrier; its path or file pattern now names both folders.
- **Landed:** #1279

## 2026-12-08 · scope-changed · the page's files moved into web/shared/, web/study/ and web/study-management/ (#1320 step 3)
- **Reason:** the paths it names followed the move; earlier entries name the new paths too, since a
  deleted path fails reference-integrity.
- **Actor:** @missingbulb (owner), in #1320's plan.
- **Mechanism:** unchanged; only the paths it names moved.

## 2026-12-13 · scope-changed · web/shared/ split into base/, formats/, storage/, models/ and shell/
- **Reason:** the files the check names or exempts moved with the split; the paths follow them.
- **Mechanism:** unchanged, the paths repointed.
- **Actor:** @missingbulb (owner), in the web/ restructure plan.
- **Model:** claude-opus-5-5

## 2026-12-13 · scope-changed · the page's stylesheet split into layered files
- **Reason:** the animations-off rules the fix names moved into the base stylesheet's motion layer; the fix names it.
- **Mechanism:** unchanged, the fix's path repointed.
- **Actor:** @missingbulb (owner), in the web/ restructure plan.
- **Model:** claude-opus-5-5

## 2026-12-20 · scope-changed · the site's own pages moved from site/ to web/www/
- **Reason:** the owner moved the site under web/; the check keeps its old reach by leaving web/www/
  out, as it left site/ out before.
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-5
- **Mechanism:** a path exclusion in the check's file scope.
