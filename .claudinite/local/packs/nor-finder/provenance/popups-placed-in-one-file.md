## 2026-11-29 · born · page code places no popup outside web/placement.js
- **Reason:** the owner found NoR's card options cut off by the window's edge and asked for the
  popups' placement solved once and for all, with a control that checks where each opens.
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-5
- **Mechanism:** a regex over page code for a popup's own sums against the window or the pointer
  (`style.left = … innerWidth`) and for CSS anchor positioning's placing properties; the page test
  `web-tests/test_popups_page.py` then opens every popup the pages hold, and fails one the shell
  does not place.
- **Rejected:** a prose rule - the sweep and this check carry it; a check that every `.pop` or
  `popover` element is registered - registration happens at run time, which the sweep already
  reads.
