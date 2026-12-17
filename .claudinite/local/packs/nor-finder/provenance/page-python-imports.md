## 2026-11-17 · born · what the page's Python imports is what its study.json installs
- **Reason:** an import the page does not install fails only in the browser, the first time someone
  asks for the action reaching it; the owner asked that the browser's Python have explicit entry
  points and nothing else.
- **Actor:** @missingbulb (owner).
- **Mechanism:** a coded check, since it walks each study's imports from its entry module across its
  python.paths and reads the study.json; an import ending `# native only: <reason>` is the declared
  boundary of what the page runs.
- **Rejected:** following module-level imports alone: the page's own path reaches the lab through an
  import inside a method (vascular's `import lab`), so function-level imports are followed and the
  native-only ones are marked.
- **Retire when:** the worker refuses, at load, any import its study.json does not install.

## 2026-12-07 · moved · a study's Python folder is the layout's, not its study.json's
- **Reason:** the owner made where a study keeps its Python a fixed place (req/shell/study/layout),
  so study.json no longer names python.paths; the check reads the folder from web/storage/study_layout.json.
- **Actor:** @missingbulb (owner).
- **Mechanism:** the same coded check, reading the study's Python folder from the layout file both the
  page and the lab read.

## 2026-12-08 · scope-changed · the page's files moved into web/shared/, web/study/ and web/study-management/ (#1320 step 3)
- **Reason:** the paths it names followed the move; earlier entries name the new paths too, since a
  deleted path fails reference-integrity.
- **Actor:** @missingbulb (owner), in #1320's plan.
- **Mechanism:** unchanged; only the paths it names moved.

## 2026-12-13 · scope-changed · web/shared/ split into base/, formats/, storage/, models/ and shell/
- **Reason:** the files the check names or exempts moved with the split; the paths follow them.
- **Mechanism:** unchanged, the paths repointed.
- **Actor:** @missingbulb (owner), in the web/ restructure plan.
- **Model:** claude-opus-5-5
