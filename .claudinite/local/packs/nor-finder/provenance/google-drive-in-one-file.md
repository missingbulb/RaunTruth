## 2026-11-06 · born · the page knows Google Drive in one file
- **Source:** owner request on missingbulb/NoRFinder#804: everything to do with Drive in one file,
  the rest of the app unaware of Google but for signing in and the settings it keeps.
- **Reason:** a boundary that outlives any one feature; only a check keeps the next change from
  leaking Drive back out.
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-5
- **Mechanism:** a declared line check over web/ and studies' web/, every file but web/storage/systems/drive.js,
  web/shell/account.js, web/shell/welcome.js and web/config.js; browser keys and cache paths named before the
  rule pass as a constant alone on its line, sign-in words and the Chrome brand pass by name.
- **Rejected:** forbidding only Google hosts, which would let Drive's words, ids and link shapes
  stay spread through the page.
- **Landed:** missingbulb/NoRFinder#804

## 2026-11-06 · strengthened · sign-in and its settings are the identity provider's alone
- **Source:** owner on missingbulb/NoRFinder#804: signing in and the settings kept in the user's
  Drive are one aspect, identity, known only to the identity provider.
- **Reason:** the welcome popup, the menu and the role hint carried Google's words; now only
  web/shell/account.js may.
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-5
- **Mechanism:** the same line check, its exemptions narrowed to web/storage/systems/drive.js and web/shell/account.js
  (web/shell/welcome.js and the sign-in phrases no longer pass).
- **Landed:** missingbulb/NoRFinder#804

## 2026-11-06 · reworded · its messages cut to the 32 words a declared check may carry
- **Source:** the repo's checks on missingbulb/NoRFinder#796: basics/declared-check-messages blocked
  main, the failure message at 47 words and the fix at 44.
- **Reason:** a declaration's messages are the whole check, read as one clause each.
- **Actor:** Claude, on missingbulb/NoRFinder#796.
- **Model:** claude-opus-5-5
- **Mechanism:** unchanged: the same line check, the same exemptions; only the words shortened.
- **Landed:** missingbulb/NoRFinder#796

## 2026-11-06 · reworded · the messages fit the declared-check-messages cap
- **Reason:** both ran past 32 words, which blocked Full tests on main.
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

## 2026-12-16 · scope-changed · the key exemption names the site's new prefix (#1604)
- **Reason:** the browser keys moved from `nor-` to `rauntruth-`; a key constant under either name
  stays exempt.
- **Mechanism:** the `unlessLineMatches` regex.
- **Actor:** @missingbulb (owner), who asked for the rename.
- **Model:** claude-opus-5-5
- **Landed:** #1604

## 2026-12-20 · scope-changed · the site's own pages moved from site/ to web/www/
- **Reason:** the owner moved the site under web/; the check keeps its old reach by leaving web/www/
  out, as it left site/ out before.
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-5
- **Mechanism:** a path exclusion in the check's file scope.

## 2026-12-30 · scope-changed · Drive's and the settings' new files join the ones left out
- **Reason:** drive.js and account.js were split, the settings and Drive's permissions getting files
  of their own.
- **Actor:** @missingbulb (owner).
- **Mechanism:** the path exclusion in the check's file scope.

## 2026-12-30 · scope-changed · Google Drive's files are under web/storage/systems/
- **Reason:** Drive is one of several storage systems now.
- **Actor:** @missingbulb (owner).
- **Mechanism:** the same line check.

## 2026-12-31 · scope-changed · Microsoft OneDrive is not Google's Drive
- **Reason:** a tip the owner asked for names OneDrive, which the pattern read as Drive.
- **Actor:** @missingbulb (owner) asked for the tip; the session narrowed the pattern.
- **Mechanism:** the same line check.

## 2026-12-31 · scope-changed · Google's sign-in left account.js for a file of its own
- **Reason:** account.js serves every company now, so it may no longer name Google; the settings
  question names each account's company.
- **Actor:** @missingbulb (owner) approved Dropbox as its own sign-in.
- **Mechanism:** the same line check.

## 2026-12-31 · scope-changed · OneDrive's own file left out
- **Reason:** Microsoft calls each person's storage a drive, in its addresses and fields.
- **Actor:** @missingbulb (owner) asked for OneDrive; the session narrowed the scope.
- **Mechanism:** the same line check.
