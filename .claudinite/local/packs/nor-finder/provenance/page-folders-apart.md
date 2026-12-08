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
