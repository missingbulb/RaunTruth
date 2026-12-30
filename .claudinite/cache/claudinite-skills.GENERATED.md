<!-- GENERATED — do not hand-edit; every update rewrites it. Edit a skill's SKILL.md frontmatter. -->
# Skills mounted here, and what loads each one

A skill loads when the session's activity matches its description. A skill that names files
under `force-load-on-file-edits-paths` is also forced for them: a file tool aimed there is held
by the PreToolUse guard until the skill is loaded (the Skill tool, or a Read of its SKILL.md),
and an edit made another way is caught at Stop.

## Before editing these files

| Files | Skill | Pack | Loads when |
|---|---|---|---|
| `**/CLAUDE.md`, `**/.claude/rules/**` | `authoring-agent-docs` | basics | How to write instruction files coding agents follow reliably. Use before writing or editing any Claude instruction doc — a project CLAUDE.md, a convention doc, a routine spec. |
| `**/packs/*/RULES.md`, `**/packs/*/skills/**`, `**/packs/*/worldRules/**`, `**/packs/*/workRules/**`, `**/packs/*/declared-checks.json`, `**/packs/*/tasks/**`, `**/packs/*/pack.json`, `**/packs/*/pack.mjs`, `**/packs/*/README.md`, `**/packs/*/provenance/**` | `changing-pack-elements` | claudinite | What a change to a pack's element owes: the provenance entry, its kind, what a README carries. Loaded for any edit of a pack's rules, skills, checks, tasks or manifest. |
| `**/wrangler.json`, `**/wrangler.jsonc`, `**/tasks/site-release/**` | `releasing-a-cloudflare-site` | cloudflare-site | How a Cloudflare-served site is released, forced and rolled back. Use when changing the release task, the wrangler config or the analytics loader, and when a release parks. |
| `**/*GENERATED*` | `working-with-generated-files` | basics | Working with a generated file: naming it, changing the generator rather than the file, resolving conflicts by regenerating. Loaded for any edit of a GENERATED file. |
| `**/packs/*/RULES.md`, `**/packs/*/skills/*/SKILL.md`, `**/packs/*/pack.json`, `**/packs/*/pack.mjs` | `writing-pack-prose` | claudinite | How pack prose is written: brevity, structure, triggerability, the provenance marker, a pack's pitch. Loaded for any edit of a pack's RULES.md, SKILL.md or manifest, and when landing a lesson as prose. |
| `**/engine/checks/**`, `**/packs/*/worldRules/**`, `**/packs/*/workRules/**`, `**/packs/*/skills/*/checks.mjs`, `**/declared-checks.json` | `writing-repo-scanning-checks` | basics | How a repo-scanning check picks its files, strips comments, and proves itself silent on real sources. Loaded for any edit of a coded or declared check. |
| `**/test_*_saga.py` | `writing-saga-tests` | nor-finder | One long test for many that share a costly start. Use before writing a saga, or moving tests into one. |
| `**/tasks/**` | `writing-tasks` | claudinite | The contract a Claudinite task is written to. Use when writing or changing a tasks/<name>/task.json or its worker, or when a task-declaration check fires. |
| `**/*.test.*`, `**/*.spec.*`, `**/*_test.*`, `**/test_*.*`, `**/test/**`, `**/tests/**`, `**/__tests__/**`, `**/spec/**` | `writing-tests` | basics | Practices for writing tests you can trust. Use before writing or changing any test — see-it-fail discipline, snapshot/golden rules, CI-only and heavy-browser tests, fuzzy-metric gating. |
| `product-wiki/**` | `writing-wiki-pages` | product-wiki | How a product-wiki page is written and grown: key insights, citation, what a source supports, correction without deletion. Loaded for any edit under product-wiki/. |

## By activity

| Skill | Pack | Loads when |
|---|---|---|
| `adding-a-study` | nor-finder | Adding a new study, from its Drive root to its first scored version and its page. Use when a study request arrives, or a study's contract with the shell changes. |
| `adopt-claudinite` | claudinite | Adopt Claudinite into a repo with cn adopt, choosing the packs from the owner's technologies. Use when asked to adopt or set up Claudinite. |
| `adopt-pack` | claudinite | Add packs to a repo already running Claudinite: declare, interview, re-vendor, scaffold, land. Use when asked to adopt, add, enable or declare a pack. |
| `algorithm-ideation` | lab | Finding a new algorithm when a study's current one is stuck: two iterations without a gain, fixes trading one failure for another, or the owner asking for a new version. |
| `backfilling-provenance` | claudinite | Filling a pack's empty provenance files from its history. Use when a pack carries empty provenance files, or when asked to backfill a pack's provenance. |
| `borrowing-published-pipelines` | lab | A study's algorithm from published bioimage pipelines (the recipe book, its ImageJ-to-Python dictionary). Use for a first version, ideation's published-pipelines route, porting an ImageJ macro, or growing the book. |
| `bug-investigation` | basics | Pinning down a bug's root cause. Use when investigating a bug report, when a fix didn't hold or a bug recurs, or when a report doesn't reproduce. |
| `ci-performance-evaluation` | basics | Finding where a repo's CI time goes and what is worth fixing. Use when CI feels slow, on a runtime regression, or on a ci-performance finding. |
| `committing` | basics | How a commit is cut: one concern per commit, the issue it references, files staged by name. Use before any git commit. |
| `designing-a-scoring-method` | lab | How a study scores its algorithm against ground truth. Use for a first scorer, when its precision and recall are questioned, or when progress leaves the score unmoved. |
| `designing-ground-truth-tasks` | nor-finder | How a study's page lets a person make ground truth. Use when building, changing or reviewing any study's ground-truth controls, in Setup, Develop or Analyze. |
| `designing-task-uis` | nor-finder | Designing or reviewing a UI built around a person doing a task, such as tagging ground truth on desktop or phone. |
| `evolving-algorithm-improvement` | lab | Growing the lab's shared tricks and recipes from what was added since the last round. Use for a weekly improvement round. |
| `explaining-to-a-child` | lab | New algorithm directions from fresh subagents explaining to a five-year-old how to solve the visual task. Use when algorithm-ideation picks this route, or before rebuilding a candidate generator. |
| `explore-link` | product-wiki | Mine one URL for product, market, usage and pricing insights and fold them into a product-wiki page. Use on "/explore-link <url>", or when handed a link for the wiki. |
| `exploring-the-ui` | nor-finder | The page's final check before hand-off: users with goals and wandering testers walk it in made-up worlds. Use when finishing feature work. |
| `extract-from-activity` | claudinite | Mine a window of a repo's commits, merged PRs and issues for durable lessons and land them in its local packs. Use when asked what recent work taught. |
| `extract-from-conversations` | claudinite | Mine an agent-user conversation for friction-driven lessons and land them in the repo's local packs. Use on a session transcript or conversation log, or when asked for a retrospective. |
| `extract-from-instructions` | claudinite | Convert a repo's existing CLAUDE.md into its local pack, with the owner's approval. Use when adopting Claudinite on a repo that has one, or asked to convert one. |
| `fetching-from-the-web` | basics | Reading a page or file from the web: exact bytes over a summary, and what a 403 or egress block means. Use before any WebFetch or curl. |
| `file-placement` | basics | Where a file should live: the reference-distance metric and its exemptions. Use before placing, moving or renaming a file, or when reviewing where one lives. |
| `fusing-algorithms` | lab | Fusing a study's algorithm versions that score alike by different mechanisms, and keeping the lab's registry. Use on such a tie, wide disagreement, retiring a version, or to ensemble. |
| `git-github-advanced` | git-github | Git/GitHub procedures beyond the basics task lifecycle. Use for commit layering, recovering a branch after a squash-merge, CI-trigger rules, GitHub Actions gotchas, or merge-relocation traps. |
| `github-actions-scheduling` | git-github | What a GitHub Actions `schedule:` trigger actually guarantees. Use when adding, changing, explaining or debugging anything that runs on a cron in GitHub Actions. |
| `growth-dedup` | claudinite | Prune a repo's local packs of items the mounted canon now covers. Use when asked to reconcile or dedup local packs against the canon. |
| `growth-from-session` | claudinite | Learn from the live session once, right after a merge: mine this conversation for lessons and land them in a small PR of their own. Run `cn growth from-session --decide` first; load this only when it prints run. |
| `image-algorithm-development` | lab | State-by-state procedure for developing an image detection, segmentation or reading algorithm with an owner validating. Use when starting, resuming or iterating on any such algorithm. |
| `improve-comments` | basics | Improve a repo's own comments as a pass of their own: delete, correct, add the why. Never as a side effect of another change. |
| `learning-a-technology` | claudinite | Teach a repo a technology nobody there has used yet. Use when asked to host, send or publish through something new, or to research it and create a skill. |
| `measuring-test-time` | nor-finder | Where the tests' time goes, by group and by call site in the page tests. Use before or during a test-speed pass, or for a timing breakdown of the tests. |
| `merge-to-main` | git-github | Merge the change in front of the owner into main. Use when the owner approves the current branch or PR, or asks to merge or land it into main. |
| `mutating-an-algorithm` | lab | Splicing tricks from the repo's trick pool into a study's best algorithm, growing a signal into a version. Use for a mutation sweep, ideation's mutation route, or adding a trick. |
| `paper-intake` | lab | Take a research article into a study's literature folder as one Markdown summary. Use whenever the owner adds an article to any study, or an existing summary needs re-processing. |
| `production-retrospective` | basics | Design and file the review that comes back once a larger element has lived in production. Use when designing such an element, or when its merge completes it. |
| `prose-to-checks` | claudinite | Mine pack prose for always-testable rules never converted to checks, and convert the strongest. Use when auditing packs for convertible rules, or over prose a growth run just wrote. |
| `refitting-on-new-ground-truth` | lab | The order of work when new ground truth joins a study. Use when it is added, marks move, or to refit on it. |
| `repo-text-sweeps` | basics | Mechanics for grep/sed sweeps, renames, and path relocations across a repo. Use before a bulk find-replace, a rename, or moving files — and after one, to catch silently broken references. |
| `revalidating-rules` | claudinite | Re-probe pack rules whose truth lives outside the repository and correct the stale ones. Use on a revalidation sweep, or when asked whether a rule's environmental claim still holds. |
| `screening-many-variants` | lab | Scoring many variants of a study's algorithm fast - cached stages and seeded crops screen, the full score decides. Use before a sweep, a random search or re-tuning past versions. |
| `searching-for-a-tool` | basics | Finding a harness tool by name — the select form for a deferred tool, and what an empty search means. Use before any ToolSearch, and when a search finds nothing. |
| `solving-a-transformed-view` | lab | A vision-capable subagent solving the detection task by eye on trick-transformed views, mined into a new algorithm. Use when algorithm-ideation picks this route, or a trick's map looks informative. |
| `speeding-up-an-algorithm` | lab | A performance pass on a study's algorithm, time and memory, keeping only bit-identical changes. Use after long algorithm work, when a lab run grows slow, or for performance analysis. |
| `triaging-issues` | nor-finder | Triaging the project's open GitHub issues into done, still happening, quick win or heavy, the owner deciding each. Use when asked to triage, review or go over open issues. |
| `triaging-usage-findings` | claudinite | Turn a lasting usage-review finding into a proposed change, written as the edit itself. Use on a usage-triage run, or when asked what to do about a finding. |
| `tuning-parameters` | lab | Tuning an algorithm version's parameters against ground truth without overfitting. Use after a new version first runs, after a refit on new ground truth, or to tune or calibrate. |
| `unattended-agents` | claudinite | Architecture and practices for unattended, automation-invoked agents and recurring routines. Use when building, structuring, or running an AI agent, a scheduled routine, or a multi-stage agent pipeline. |
| `writing-handover-issues` | basics | How to write a task list a person will execute. Use when filing or editing an issue that asks a human to click, set, register or copy something. |
| `writing-version-history` | nor-finder | Telling a change in the page's version history: one Version-history line in a commit message. Use when a change alters what a page user sees, or that check fails. |
