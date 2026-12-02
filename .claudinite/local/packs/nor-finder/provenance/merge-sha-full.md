## 2026-11-20 · born · merge calls kept passing a 7-character head SHA and failing
- **Source:** #965 and #963 sessions on 2026-11-16, and the same API error on about ten other
  sessions' merges.
- **Reason:** the API demands the full 40-character SHA; each short one cost a failed merge call and
  a retry.
- **Actor:** @missingbulb (owner), asking for growth from the sessions since the last growth run.
- **Mechanism:** a declared action guard on the call's input; an absent field is not judged, since
  it is optional.
- **Retire when:** the merge tool resolves a short SHA, or canon's git-github pack carries the
  guard.

## 2026-12-02 · scope-changed · a study's tests/ split into algorithm-tests/ and web-tests/ (#1279)
- **Reason:** the owner split each study's tests by what they check; the paths and scans follow the
  folders.
- **Actor:** @missingbulb (owner).
- **Mechanism:** unchanged carrier; its path or file pattern now names both folders.
- **Landed:** #1279
