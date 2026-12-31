## 2026-12-08 · born · the study page and Study Management split into folders of their own
- **Source:** step 3 of #1320, which split web/ into shared/, study/ and study-management/.
- **Reason:** an import between the two pages' folders ties them together where shared/ should
  stand between them; the crossings already there are listed for step 4 to untangle.
- **Actor:** @missingbulb (owner), in #1320's plan.
- **Mechanism:** a coded world check reading every relative import in the two folders against the
  pack's page-folder-crossings.txt, which also fails on a listed crossing no longer made; proved by
  weakening each branch and watching its test fail.
- **Retire when:** step 4 has emptied the list and the two pages share nothing but shared/.

## 2026-12-08 · reaffirmed · kept as a guard once step 4 emptied its list (#1352)
- **Reason:** the two pages now share only web/shared/; the check is what keeps a new crossing out.
- **Actor:** @missingbulb (owner), asked after #1352 merged.
- **Retire when:** web/study/ or web/study-management/ is gone, or the two pages are one again.

## 2026-12-13 · scope-changed · every folder under web/, layered, as web/shared/ splits by area
- **Source:** guard G1 of the web/ restructure plan, approved by the owner as blocking.
- **Reason:** once web/shared/ splits into base/, formats/, storage/, models/ and shell/, keeping
  the pages apart is one case of a wider rule: each folder imports only the layers beneath it.
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-5
- **Mechanism:** the same coded world check, reading every relative import of a script under web/
  against a fixed map of which folder may reach which; a script in a folder the map does not name is
  a finding. The page crossings list is kept; the layering has none, since the moved tree holds it.
- **Rejected:** a second check beside this one: the two-page rule is the top row of the same map.
- **Retire when:** web/ is no longer split into layer folders.

## 2026-12-20 · scope-changed · the site's own pages moved from site/ to web/www/
- **Reason:** the owner moved the site under web/; the check keeps its old reach by leaving web/www/
  out, as it left site/ out before.
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-5
- **Mechanism:** a path exclusion in the check's file scope.

## 2026-12-30 · scope-changed · web/sandbox/ placed among the layers (#1883)
- **Reason:** the frame a study's code runs in is new; it may import web/base/, and web/models/ for the one module
  that replays a history there as on the page, and the pages and Study Management may import it.
- **Mechanism:** a row in the check's table of layers.
- **Landed:** #1883
