## 2026-12-23 · born · a page test asked for half of what the file keeps
- **Source:** NoR test_ground_truth_page, WebKit nightlies of 2026-12-18 to 12-22: 0.068 px against
  0.05, of nodes kept to 0.1 px.
- **Reason:** 8% of all drops break such a limit with nothing wrong; it read as a flake, and was
  first answered by moving the drop.
- **Actor:** @missingbulb (owner) asked for guardrails for the studies, prose among them.
- **Mechanism:** prose: no check can tell a limit from the rounding it should follow.
- **Retire when:** studies' tests compare kept places through one shared helper.
- **Landed:** #1782
