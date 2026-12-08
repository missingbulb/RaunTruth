## 2026-11-20 · born · page files left untracked failed page tests with a misleading cause
- **Source:** #1000 (web/study/summary_mask.js) and #1032 (web/shared/pending.js): each new page module was
  untracked, so the build omitted it and service-worker or page tests failed until it was added.
- **Reason:** the build ships git ls-files; the failure looked like a regression, costing a
  diagnosis and a comparison run on main.
- **Actor:** @missingbulb (owner), asking for growth from the sessions since the last growth run.
- **Mechanism:** a declared work check (flagUntrackedFilesMatching), the shape of basics'
  untracked-test-file, scoped to the trees the build ships.
- **Retire when:** the build reads the working tree, or canon's untracked check covers shipped
  files.

## 2026-12-02 · scope-changed · a study's tests/ split into algorithm-tests/ and web-tests/ (#1279)
- **Reason:** the owner split each study's tests by what they check; the paths and scans follow the folders.
- **Actor:** @missingbulb (owner).
- **Mechanism:** unchanged carrier; its path or file pattern now names both folders.
- **Landed:** #1279
