## 2026-11-29 · born · page code places no popup outside web/base/placement.js
- **Reason:** the owner found NoR's card options cut off by the window's edge and asked for the
  popups' placement solved once and for all, with a control that checks where each opens.
- **Actor:** @missingbulb (owner).
- **Mechanism:** a regex over page code for a popup's own sums against the window or the pointer
  (`style.left = … innerWidth`) and for CSS anchor positioning's placing properties; the page test
  `web-tests/test_popups_page.py` then opens every popup the pages hold, and fails one the shell
  does not place.
- **Rejected:** a prose rule - the sweep and this check carry it; a check that every `.pop` or
  `popover` element is registered - registration happens at run time, which the sweep already
  reads.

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

## 2026-12-08 · scope-changed · placement.js moved to web/shared/ (#1320)
- **Reason:** both pages place popups now, so the one file allowed to is shared; earlier entries name
  the new path too, since a deleted path fails reference-integrity.
- **Mechanism:** the declared check's exception regex, repointed.
- **Actor:** @missingbulb (owner), step 4 of #1320.

## 2026-12-13 · scope-changed · web/shared/ split into base/, formats/, storage/, models/ and shell/
- **Reason:** the files the check names or exempts moved with the split; the paths follow them.
- **Mechanism:** unchanged, the paths repointed.
- **Actor:** @missingbulb (owner), in the web/ restructure plan.
- **Model:** claude-opus-5-5

## 2026-12-20 · scope-changed · the site's own pages moved from site/ to web/www/
- **Reason:** the owner moved the site under web/; the check keeps its old reach by leaving web/www/
  out, as it left site/ out before.
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-5
- **Mechanism:** a path exclusion in the check's file scope.
