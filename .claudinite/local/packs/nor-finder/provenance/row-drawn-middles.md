## 2026-12-29 · born · what stands in a row is measured where it is drawn (#1848)
- **Source:** the owner, of ‹ and › sitting below "Tip #29": "You repeatadly make a graphic
  design mistake of misaligning controls. Mostly on the horizontal. Please fix this one and avoid
  doing this in the future."
- **Reason:** the boxes were centred to the pixel and the ink was 2 px off; the toolbar's zoom was 3
  px off for the same reason.
- **Actor:** @missingbulb (owner).
- **Mechanism:** prose with a measuring script; which things a row holds is seen on a render, and
  `typed-glyph-control` blocks the one cause a source line shows.
- **Retire when:** a page test measures every row by itself.
- **Landed:** #1848
