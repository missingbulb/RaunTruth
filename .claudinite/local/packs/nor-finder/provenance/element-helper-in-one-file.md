## 2026-12-13 · born · page code makes elements with one el and escapes with one esc
- **Reason:** twelve copies of four element-helper shapes and of esc, each deciding properties or
  attributes, help or data-help, and which quotes to escape on its own.
- **Actor:** @missingbulb (owner), in the web/ restructure plan (G7, blocking by Q6).
- **Model:** claude-opus-5-5
- **Mechanism:** a regex over page code for a helper or esc defined under one of the copies' names,
  the two homes excluded, with a `made here:` marker for a folder that may not reach web/base/.
- **Rejected:** matching any `createElement` wrapper by shape - a one-off wrapper is not a copy, and
  every name a copy used today is covered.
