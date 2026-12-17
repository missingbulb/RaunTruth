# Video 1 — "A study, start to publication" (the walkthrough)

**Published:** [on YouTube](https://www.youtube.com/watch?v=C3OCNBpMqw0).

**Job:** show a lab what running a study in RaunTruth is like, for the two people it takes: the study's **owner**
(the PI or lab manager, in Study Setup) and a **tagger** (the student who corrects the models, on the study's page).
By its end a viewer knows which page is theirs, what each stage asks of them, and how a request from one reaches
the other without an email.
**Tone:** documentary: unhurried camera moves onto the control in use, a light piano bed, a soft tick for each press.
**Length:** whatever its moments take (see [how a scene is built](README.md#how-a-scene-is-built)); each chapter
stands alone and is also published as its own clip.

The study shown is **Vascular Measurements**: CD31 confocal z-stacks of mouse frontal cortex and hippocampus CA1,
whose vessels the algorithm finds, counts and measures in 3D. Every **[UI]** moment names a screenshot of the page as
built (site 0.11217.265), captured on the tests' stand-in Google: the study's own stacks on its Drive, its own Python
answering, **Dana** the owner and **Omer** a tagger each in their own browser. **[MG]** is a motion graphic, **[B]**
real-world footage or illustration, **[C]** the chat with the AI software engineer, never named as a product.

## What the tutorial has to get across

The redesign makes five things true, and the video is built to show each where it happens, not to list them:

1. **The colour is the stage.** Initialize is red, Tag & Optimize yellow, Finalize & Analyze green, Submitted blue,
   Published all four. The stage strip says where the study is; every settings section wears the colour of the
   stage it belongs to, so the owner works down the page as the study moves on, and what a stage doesn't allow is
   closed.
2. **Images and models live in one place.** Images & Models shows every image with its model: none yet, unlocked,
   or locked (gold), how far it has been reviewed, who saved it last and what it counts.
3. **The owner asks and the tagger sees.** Request a model makes the image shine, marked *Wanted*, in the tagger's
   Open Image; the owner's tags and descriptions are on the tagger's cards; hidden images never reach them; Tagging
   settings shape their walk.
4. **The tagger's work comes back on its own.** A saved model appears on the owner's card, with no file sent.
5. **A lock is the owner's word.** Locking a model says it is correct: it becomes ground truth, scores the algorithm,
   counts in the results, and the tagger sees it can no longer change.

## 0. Two people, one study

### 0.1 The map

**Conveys:** two pages, two roles, and the colours of the five stages.

| Moment | By | Hold | Picture | Camera | Voice | Sound |
|---|---|---|---|---|---|---|
| the journey | both | 4 | **[B]** A slide under a confocal microscope; **[MG]** stacks fly into a Drive folder, then the page, then out as a table and an article. | `push@50,45` slow | "This is a study in RaunTruth: from the microscope to numbers you can publish, with the ground truth that proves them." | `bed:doc-warm` `sfx:whoosh` |
| two people | both | 4 | **[MG]** Split: `02-images-models-initialize` (Dana, Study Setup) beside `11-tagger-wanted` (Omer, the study page). | `still` | "It takes two kinds of people. The study's owner runs it from Study Setup. Taggers do their work on the study's page." |  |
| the colours | both | 4 | **[UI]** `02-images-models-initialize`, cropped to the stage strip: Initialize red, Tag & Optimize yellow, Finalize & Analyze green, Submitted blue, Published. | `push@50,8` | "A study moves through five stages, each with its colour. Wherever you see the colour, it's about that stage." |  |

## 1. Starting a study

### 1.1 Add my Study

**Conveys:** a study begins as a Drive folder and a request; the page checks the folder before it's sent.

| Moment | By | Hold | Picture | Camera | Voice | Sound |
|---|---|---|---|---|---|---|
| the request | both | 5 | **[UI]** `01-add-my-study`: **Add my Study**: the study's name, its Drive root folder checked as you type (*Missing: add a folder named Data, holding the study's images*), the study summary; **Send Request Email**. | `push@40,45` | "Start with Add my Study: the study's name, its folder on Google Drive, and a summary of what you're measuring. The page checks the folder as you go, and says what's missing." | `sfx:tick` |

## 2. Initialize · stage: Initialize (red)

### 2.1 Images and models, one place

**Conveys:** Study Setup opens on every image of the study, each with its model's state.

| Moment | By | Hold | Picture | Camera | Voice | Sound |
|---|---|---|---|---|---|---|
| the page | both | 4.5 | **[UI]** `02-images-models-initialize`: Images & Models: tags at the left, the images by folder, the chips *All · Locked · Unlocked · No model*; the rail below, its settings grouped under coloured dots. | `pull` | "Study Setup opens on Images & Models: every image in the study, and the state of its model. Below, the settings, grouped by the stage they belong to." |  |
| what the stage is | both | 3.5 | **[UI]** `02-stage-help-initialize`: hovering Initialize: what the stage is for, and what moves it on. | `push@20,12` | "Hover a stage to see what it's for, and what moves the study on." |  |
| previews | both | 3.5 | **[UI]** `03-previews`: a folder's *previews out of date · Update*, then every stack's preview. | `push@55,40` | "Each folder offers to update its previews, made in your browser and kept in the study's folder." | `sfx:pop` |

### 2.2 Tags

**Conveys:** tags carry the experimental design, set once per folder, and select images in one click.

| Moment | By | Hold | Picture | Camera | Voice | Sound |
|---|---|---|---|---|---|---|
| tag a folder | both | 3.5 | **[UI]** `04-tag-folder-dialog`: a folder's ⋯ menu, **Tag every image in Frontal cortex**: `region:frontal-cortex`; *Images added to the folder later get it too.* | `push@50,50` | "Tag a folder, and every image in it carries the tag, even ones added later." | `sfx:tick` |
| the tags pane | both | 3.5 | **[UI]** `04-tags-pane` → `04-tag-selects`: the tags with their counts; a click selects that region's images; the detail pane shows *2 images*. | `push@15,35` | "The tags pane lists every tag with its count. Click one to select its images." |  |
| one image | both | 3.5 | **[UI]** `05-detail-one`: one stack: its picture, folder, size, *No model*, its tags and a description. | `push@85,45` | "Select one image to see its facts, and describe it for the people who'll tag it." | `sfx:tick` |

### 2.3 The settings, in stage order

**Conveys:** the settings page reads top to bottom in the order the study needs them, each group in its stage's colour.

| Moment | By | Hold | Picture | Camera | Voice | Sound |
|---|---|---|---|---|---|---|
| people | both | 4 | **[UI]** `08-people-sharing`: People & sharing: who *sees*, who *hands in models*, who *manages*; the sharing check, with **Fix**. | `push@35,35` | "People & sharing shows who can see the study, who hands in models and who manages it, and checks Drive's sharing against what this stage needs." |  |
| literature | both | 3.5 | **[UI]** `08-literature`: the papers in the study's Literature folder, each with its *summary*. | `push@40,35` | "Literature pairs each paper in the study's folder with its summary, written by your AI software engineer." | `sfx:typing` |
| tagging settings | both | 4 | **[UI]** `08-tagging-settings`: under Tag & Optimize's yellow dot: *Areas per image* 4 × 4, *Ring colour*, and a preview. | `push@45,25` | "Tagging settings sit under the yellow of the next stage: how many areas each image is cut into, and the colour of the ring around what a tagger judges." |  |

## 3. The handoff · stage: Initialize → Tag & Optimize

### 3.1 Request a model

**Conveys:** the owner's request reaches the tagger as a mark on the image itself.

| Moment | By | Hold | Picture | Camera | Voice | Sound |
|---|---|---|---|---|---|---|
| request | both | 3.5 | **[UI]** `06-request-a-model`: two stacks selected, one per region; **Request a model**; *Asked for a model of 1 image.* | `push@85,60` | "Choose the images you want tagged first, and press Request a model." | `sfx:tick` |
| as members see it | both | 3.5 | **[UI]** `07-as-members-see-it`: **As members see it**: the list as a tagger gets it, the requested stacks shining. | `push@40,45` | "As members see it shows the list the way your taggers get it." |  |
| the tagger's list | both | 5 | **[UI]** `11-tagger-wanted`: Omer's **Open Image**: the requested stacks shine, a *Wanted* strip down their edge, Dana's tags and description on the cards. | `push@50,50` slow | "On Omer's side, nothing to read in an email: the images Dana asked for shine in his list, marked Wanted, with her tags and her description on them." | `sfx:chime` |

### 3.2 Promote

**Conveys:** moving the study on is one deliberate act, and the page says what it opens and closes.

| Moment | By | Hold | Picture | Camera | Voice | Sound |
|---|---|---|---|---|---|---|
| the menu | both | 3 | **[UI]** `09-promote-tag-optimize-menu`: the cogwheel beside the strip: **Promote to Tag & Optimize…** | `push@5,10` | "When the inputs are ready and the first tools work, the cogwheel promotes the study." | `sfx:tick` |
| the dialog | both | 4.5 | **[UI]** `09-promote-tag-optimize-dialog`: *Tag & Optimize: Locked models score the algorithm…*; *Moving from Initialize opens locking an image's model and the study's numbers.* | `push@60,45` | "Each change says what the next stage is for, and what it opens or closes, before you confirm." |  |
| yellow | both | 2.5 | **[UI]** `09-promote-tag-optimize-done`: the strip now yellow at Tag & Optimize. | `pull` | "The study turns yellow." | `sfx:chime` |

## 4. Tag & Optimize · stage: Tag & Optimize (yellow)

### 4.1 The tagger's turn

**Conveys:** the tagger always knows what's left, and corrects the algorithm's model area by area.

| Moment | By | Hold | Picture | Camera | Voice | Sound |
|---|---|---|---|---|---|---|
| what's left | both | 4 | **[UI]** `10-tagger-stage-popup`: the stage, hovered in the study switcher: the five stages, Tag & Optimize *now*, and *Analyse: 4 images still need it*. | `push@75,55` | "The study's stage, in the switcher, tells Omer what it's for and how many images still need a model." |  |
| open | both | 3 | **[UI]** `12-tagger-loaded`: the requested stack open in 3D, coloured by depth; **New**. | `push@60,50` slow | "He opens a wanted stack in 3D." |  |
| the draft | both | 4 | **[UI]** `13-tagger-new` → `13-tagger-started`: **New** opens an empty model in Edit Mode (*Press Run algorithm to draw its vessel model*); **Run algorithm** draws it: every vessel found, over the stack. | `push@60,50` | "New starts a model, and Run algorithm drafts it: every vessel the algorithm found, drawn over the stack." | `sfx:whoosh` |
| the walk | both | 5 | **[UI]** `13-tagger-started` → `14-tagger-answers`: Analysis Tasks, areas 4 × 4, the area map; Area 1: *Do the vessels meet here, or only pass each other at different depths?*, the two crops by depth; **Junction**, **They cross**, **Can't tell**. | `push@15,55` | "Then the model becomes a walk through the image, one area at a time, one question at a time, with the evidence beside it." | `sfx:tick` |
| save | both | 3.5 | **[UI]** `15-update-common-model` → `15-uploaded`: **Update Common Model**: the model saved beside the image, for everyone. | `push@20,75` | "Update Common Model saves it beside the image: one model per image, the same one for everyone." | `sfx:tick` |

### 4.2 It comes back on its own

**Conveys:** the owner sees the tagger's work arrive, with no file sent.

| Moment | By | Hold | Picture | Camera | Voice | Sound |
|---|---|---|---|---|---|---|
| arrived | both | 4 | **[UI]** `16-model-arrived` → `16-model-detail`: Dana's Images & Models: the stack now has a model, drawn over its thumbnail, how far it's reviewed, who saved it and when. | `push@55,45` | "Back in Study Setup, Dana sees the model arrive on its image: drawn over the thumbnail, how far it's been reviewed, and who saved it." |  |

### 4.3 The lock

**Conveys:** locking is the owner's word that a model is right, and everyone sees it.

| Moment | By | Hold | Picture | Camera | Voice | Sound |
|---|---|---|---|---|---|---|
| open it | both | 3.5 | **[UI]** `17-owner-common-model` → `17-owner-edit-mode`: on the study page, **Load Common Model**, then Edit Mode. | `push@15,40` | "She opens it on the study's page, checks it, corrects it if she must," |  |
| lock | both | 4.5 | **[UI]** `18-locked`: the lock beside Update Common Model, closed and gold: *Locking the model says it is correct…* | `push@20,75` | "and locks it. A locked model is the study's ground truth: it can't be changed, and only locked models count." | `sfx:stamp` |
| the tagger sees it | both | 4 | **[UI]** `19-tagger-sees-lock` → `19-tagger-locked-model`: Omer's list, the gold lock on that stack; his Update Common Model off. | `push@50,50` | "Omer sees the gold lock in his list, and that the model is done." |  |
| counted | both | 3.5 | **[UI]** `20-locked-in-setup`: Images & Models: *Locked 1*, and each folder's progress in the rail. | `push@20,30` | "In Study Setup the locked models are counted, folder by folder." |  |

### 4.4 The algorithm improves

**Conveys:** every version of the algorithm is scored against the owner's locked models.

| Moment | By | Hold | Picture | Camera | Voice | Sound |
|---|---|---|---|---|---|---|
| the ask | both | 4 | **[C]** "Improve the vessel model on the new locked models." The lab's log: tries scored, kept or dropped. | `drift` | "Your AI software engineer improves the algorithm against the locked models, scoring every try and keeping what's better." | `sfx:ticks` |
| the scores | both | 5 | **[UI]** `21-algorithm-scores`: Algorithm, under Finalize & Analyze's green: every version, the lab's grade and its precision, recall and F1 against the owner's models; the pseudocode. | `push@45,35` | "Algorithm shows every version's score against your locked models, and what each version does, in plain steps." |  |
| around again | voice | — | `21-algorithm-scores` holds. |  | "Then the next image goes faster, because the algorithm gets more of it right." |  |

## 5. Finalize & Analyze · stage: Finalize & Analyze (green)

### 5.1 The whole study

**Conveys:** the algorithm drafts a model for every image in one run; the owner reviews and locks.

| Moment | By | Hold | Picture | Camera | Voice | Sound |
|---|---|---|---|---|---|---|
| promote | both | 3 | **[UI]** `22-promote-finalize-dialog` → `22-promote-finalize-done`: green. | `push@60,45` | "When the analysis is valid, Dana promotes the study to Finalize & Analyze." | `sfx:chime` |
| batch | both | 4.5 | **[UI]** `23-batch-menu` → `23-batch-dialog` → `23-batch-running` → `23-batch-done`: the avatar's **Batch run…**: *All images*, **Run**, *Running 1 of 4…*, *Done: 3 models saved, 1 already had one.* | `push@50,50` | "Batch run drafts a model for every image that has none, while she does something else." | `sfx:whoosh` |
| review | both | 3.5 | **[UI]** `24-all-models`: Images & Models: every image with a model, locked or waiting for review. | `pull` | "Every image now has a model, waiting for her review and her lock." |  |

### 5.2 The numbers

**Conveys:** the study's numbers come from the locked models alone, ready for statistics.

| Moment | By | Hold | Picture | Camera | Voice | Sound |
|---|---|---|---|---|---|---|
| results | both | 4.5 | **[UI]** `25-results`: Results, **Show results**: one row per image with a locked model (here the one Omer tagged, *by hand*), its measures, the total; **Download CSV**. | `push@50,40` | "Results reads the locked models: one row per image, every measure, ready to download for your statistics." | `sfx:tick` |

## 6. Submitted and Published · stages: Submitted (blue), Published

### 6.1 Freeze

**Conveys:** submitting freezes the study, so the reviewed numbers are the published ones.

| Moment | By | Hold | Picture | Camera | Voice | Sound |
|---|---|---|---|---|---|---|
| freeze | both | 5 | **[UI]** `26-promote-submitted-dialog`: *Promoting to Submitted freezes the study: locking closes, and so does the study's data.* **Freeze**. | `push@55,45` | "When you submit the paper, freeze the study. Locking and the data close; anything saved later is kept, but not counted." | `sfx:stamp` |
| blue | both | 3 | **[UI]** `26-promote-submitted-done`: the strip blue at Submitted; *The study is in Submitted.* | `pull` | "Reviewers open the study by its link, and check the analysis themselves." |  |
| published | both | 3.5 | **[UI]** `27-promote-published-done`. | `push@50,10` | "Once the paper is accepted, Published lists the study for everyone." | `sfx:chime` |
| end | both | 3 | **[MG]** End card: the five stages in their colours. | `still` | "That's a study, start to finish." | `bed:doc-warm` |

## Notes the storyboard follows from the page

- **Names are the page's own**: Add my Study, Study Setup, Images & Models, Request a model, As members see it,
  Tagging settings, New, Run algorithm, Enter Edit Mode, Update Common Model, Load Common Model, the lock, Batch run,
  Show results, Download CSV, Freeze, and the five stages as the page names them. A rename on the page is a rename
  here.
- **One model per image, and the lock is ground truth**: there are no GT or official marks any more.
- **Batch runs are on the study's page** (the avatar's menu), not in Study Setup.
- **The agent is shown in a chat, not the page**: the algorithm and its tools are code the agent writes in the
  study's repository; the page only runs them.
