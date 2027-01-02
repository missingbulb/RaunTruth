## 2026-12-30 · born · over-long version-history lines were found only after their commit
- **Source:** the captured sessions of 2026-12-29, by hash: 3a740d4245070636, 61ff897352117ad5,
  8cc60ef15b2b3153, ffec8f0aa61467e5, 86c2f7afcadb61db.
- **Reason:** in five sessions of one day a line of 21 to 23 words was committed, then refused by
  version-history-told at the Stop hook or in CI. A word count is not felt while writing, and the
  skill already states the limit.
- **Actor:** claudinite/growth-extract (#1858).
- **Model:** claude-opus-5-6
- **Mechanism:** a declared action guard on the Bash call that commits, the last moment the line can
  still change without a second commit; version-history-told stays the check of what was committed,
  and its Go test holds both to one limit.
- **Rejected:** more prose in writing-version-history, which two of the five loaded and still
  ran over.
- **Retire when:** the line has no word limit, or is no longer told in a commit message.
