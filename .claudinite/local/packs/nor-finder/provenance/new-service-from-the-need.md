## 2026-12-31 · born · a second storage system is designed from the need, not from Drive's calls
- **Source:** the captured session of 2026-12-31, by hash: 00c70d4af6d5c493.
- **Reason:** the requirement held for Dropbox (2026-12-30, `req/shell/drive/traffic`) and was missed
  again for OneDrive, whose first calls followed Drive's. Planned from the page's needs, opening a
  study was put at about 4 requests, against 10 on Drive, by sending questions in batches.
- **Actor:** claudinite/growth-extract (#1918).
- **Model:** claude-opus-5-6
- **Mechanism:** a RULES.md bullet beside network-calls-approved: the choice is made while planning,
  before any file is edited, so no check or skill trigger sees it. `req/shell/drive/traffic` counts
  the calls of a system already built and cannot say a better call exists.
- **Retire when:** the page takes on no further outside service.
