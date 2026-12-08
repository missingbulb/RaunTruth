## 2026-11-17 · born · the page reaches Python through the worker alone
- **Reason:** the page's one way into a study's Python is ready() and Session.call(action, args) in
  the worker; the owner asked that no other entry point grow.
- **Actor:** @missingbulb (owner).
- **Mechanism:** a declared line check over page code (web/, studies/*/web/) for the Pyodide calls
  that start or drive Python, outside web/worker.js, web/study/bridge.js and web/study/tiff_codecs.js. Tests and
  benchmarks drive Pyodide on purpose and are out of scope.

## 2026-12-02 · scope-changed · a study's tests/ split into algorithm-tests/ and web-tests/ (#1279)
- **Reason:** the owner split each study's tests by what they check; the paths and scans follow the folders.
- **Actor:** @missingbulb (owner).
- **Mechanism:** unchanged carrier; its path or file pattern now names both folders.
- **Landed:** #1279
