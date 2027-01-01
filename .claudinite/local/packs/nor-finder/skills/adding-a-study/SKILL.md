---
name: adding-a-study
description: Adding a new study, from its Drive root to its first scored version and its page. Use when a study request arrives, or a study's contract with the shell changes.
metadata:
  body: workflow
---

# Adding a study

A study arrives as a request from the Add my Study form (`req/shell/study/request-form`): a name and a Google Drive
root folder. Everything the study starts from is read from that root, so the first step is checking it holds what a
study needs.

## 1. What the root must hold

| In the root | What it is | Becomes |
|---|---|---|
| `Data/` | the images the study measures, as the microscope wrote them | `studies/<id>/data/raw/`, never in git |
| `Literature/` | the articles the method stands on, as PDFs | one summary each in `studies/<id>/docs/literature/` |
| a summary document | the owner's brief: the question, the numbers wanted, the channels, what one object is | `studies/<id>/docs/BRIEF.md` |

The root, `Data/` and `Literature/` must be shared "Anyone with the link" for a session to read them; nothing here
signs in. Where one is missing, unshared, or empty, ask the owner for it in one direct question, naming the folder,
before going on: a study started on a guess about its data is re-done once the data arrives.

## 2. Read the root

Fetch the summary and the articles into the scratchpad, then the images into the study's data folder, with the
lab's own Drive reader (the root's id is the last part of its link):

```
python3 - ROOT_ID STUDY SCRATCH <<'EOF'
import os, sys
sys.path.insert(0, 'lab')
from fetch import GoogleDrive
root, sid, scratch = sys.argv[1:]
d = GoogleDrive()
for e in sorted(d.listing(root), key=lambda e: e['name'].lower() == 'data'):
    if not e['folder']:
        d.download(e['id'], os.path.join(scratch, e['name'].replace('/', '_')))
    elif e['name'].lower() in ('data', 'literature'):
        to = os.path.join('studies', sid, 'data', 'raw') if e['name'].lower() == 'data' else os.path.join(scratch, 'Literature')
        for f in d.listing(e['id']):
            if not f['folder']:
                d.download(f['id'], os.path.join(to, f['name'].replace('/', '_')))
EOF
```

The images come last: a study's `Data/` can hold many gigabytes, so stop the run once enough of them are in. A
folder it cannot list raises `CannotList`: the folder is not link-shared, which step 1 asks the owner to fix.

## 3. The study's folder

Make `studies/<id>/`, the id short and lower-case, as [study-contract.md](study-contract.md) lays out; the smallest
complete study to copy the shape of is `web-tests/studies/teststudy/`. Before any algorithm:

- `study.json`, with the root's link under `root`, and `requirements.md`, what its page does beyond the shell.
- `.gitignore` holding `/data/raw/`, and `data/README.md`: where the data lives, each image's shape and SHA-256.
- `docs/BRIEF.md`, the summary document carried into Markdown, and `docs/STATE.md`, the study's warm-up: goal,
  phase, where things are.

Facts the files do not carry (the z-step, a stain, the objective) go to the owner as one direct question each.

## 4. The articles

Take each PDF in `Literature/` in with the `paper-intake` skill.

## 5. The first versions

Build the first algorithm by the `image-algorithm-development` skill, starting from a published pipeline where one
fits (`borrowing-published-pipelines`), and its scorer by `designing-a-scoring-method`. Run every version, and score it
once ground truth exists:

```
python3 lab/run.py STUDY
```

The algorithm package and scorer the lab expects are in `lab/README.md`. Until Study Setup writes the root's study
file (`rauntruth-study.json`), `lab/fetch.py` has nothing to read: the images fetched in step 2 are the working set.

## 6. The page

The study's page code runs in the page's sandbox alone: a logic, a panel for its tasks and one for its summary, over a
model folder, as [page-layers.md](page-layers.md) pictures, with all the page lends them; its
ground-truth controls follow the `designing-ground-truth-tasks` skill.
