# Repo structure

One page and several studies. The page (`web/`, the shell) opens an image, runs a study's Python in the browser,
shows the result and keeps ground truth; a study (`studies/<id>/`) is one question about one kind of image. The shell
knows no study, and a study reaches the shell only through its contract (the `adding-a-study` skill).

```
web/                  everything rauntruth.com serves
  www/                the site's own pages at its top: landing, privacy, terms, license, posters
  study/              the study page, /app/ and /app/<id>: viewers, Load, Analysis and Summary, the annotator
  study-management/   Study Setup, /app/setup: a study's settings, members, data and stages
  base/ formats/ storage/ models/ shell/
                      what both pages share: primitives, image formats, storage systems and the device, the model file,
                      the header and account
  sandbox/            the frame a study's code runs in, and what it starts from there
web-tests/            the shell's tests, on the test study (web-tests/studies/teststudy/), their fakes and the explorer
studies/<id>/         a study: study.json, its page code (web/, run only in the sandbox), its algorithm, scorer, lab
                      notes, docs and tests
unsupported-studies/  studies out of the build, kept as they were until they return; nothing builds or tests them
lab/                  algorithm improvement for every study: fetch, run and score versions, the mutation sweep over
                      the trick pool (trick_pool/), the recipe book of published pipelines (recipe_book/), the
                      improvement census (improvement/)
dev/requirements/     the shell's requirements and the repo's checks (requirements.md), the shell's states
dev/tools/            the site build and preview (build/), the test runner and its image (test-image/), the release's
                      live checks (live-site/), one-off scripts
dev/build/site/       the built site, which the release uploads to Cloudflare; never edited
product-wiki/         agent research on the field; only product-requirements/ is reviewed and may be relied on
.claudinite/          the working rules, checks, skills and tasks: local/packs/nor-finder/ for the page and the repo,
                      local/packs/lab/ for improving algorithms
.claude/agents/       who the explorer's walkers and judges are: a subagent that starts with none of those rules
```

Build and preview the site as it is published:

```
python3 dev/tools/build/build.py
```

```
python3 dev/tools/build/serve.py 8000
```
