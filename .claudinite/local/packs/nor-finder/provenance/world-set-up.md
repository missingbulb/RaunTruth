## 2026-11-22 · born · set-up said once, in the test's terms, instead of each fake's internals
- **Source:** a survey of the page-test drivers: one intent set up as many as six different ways, 21
  drivers each with its own open helper.
- **Actor:** @missingbulb (owner): "have a 'World' object in tests that knows how to set up the fake
  externals (or provides a fluent, clean API)".
- **Mechanism:** prose for the intent, with the declared check `world-set-up` on the hand-written
  signatures (a fake's state assigned or pushed, the page's sign-in and welcome records, the service
  worker removed); its rule and its check share this file. the declared check's pattern gains
  `drive.folder({`/`drive.file({`.
- **Retire when:** the fakes keep no state a test could reach but through the World.
- **Reason:** the owner chose fluent Drive folders and images as the next layer; the check holds it.

## 2026-12-02 · scope-changed · a study's tests/ split into algorithm-tests/ and web-tests/ (#1279)
- **Reason:** the owner split each study's tests by what they check; the paths and scans follow the folders.
- **Actor:** @missingbulb (owner).
- **Mechanism:** unchanged carrier; its path or file pattern now names both folders.
- **Landed:** #1279

## 2026-12-16 · scope-changed · the shell's browser keys renamed to the site's prefix (#1604)
- **Reason:** the sign-in and welcome keys it guards are now `rauntruth-` names; the old ones are
  only moved, by the page.
- **Mechanism:** a regex.
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-5
- **Landed:** #1604

## 2026-12-22 · strengthened · a missing intent is added once approved
- **Reason:** the owner wants each new world API approved first (world-api-approved).
- **Actor:** @missingbulb (owner).
- **Model:** claude-opus-5-5
