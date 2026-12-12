# Video 1 — "A study, start to publication" (the walkthrough)

**Job:** show a researcher who has decided to try RaunTruth every action of a study, in order, so they can do it
themselves. It is a how-to, watched with a purpose and often paused; each chapter stands alone and is published
as its own clip as well as in the whole, chaptered.
**Tone:** documentary: unhurried camera moves onto the control in use, a light piano bed, a soft tick for each press.
**Length:** whatever its moments take (see [how a scene is built](README.md#how-a-scene-is-built)). A how-to moment is
an action the viewer must be able to repeat, so most are carried by both: the picture shows where the control is and
what it does, while the voice names it and says why. The Camera and Sound columns are direction for the edit.

The study shown is **Vascular Measurements**: CD31 confocal z-stacks of mouse frontal cortex and hippocampus CA1,
whose vessels the algorithm finds, counts and measures in 3D. Every **[UI]** moment is a screenshot of the page as
built (site 0.11129.182), captured on the tests' stand-in Google with the study's own stacks on its Drive and its
own Python answering; the shot named in each row is the frame to use. **[MG]** is a motion graphic, **[B]** real-world
footage or illustration, **[C]** the chat with the AI software engineer, never named as a product. A stage ribbon
(the five stages, the current one lit) sits in a corner throughout, and each chapter opens on a card.

The page has two apps: the **study's page**, where anyone with access opens an image, runs the analysis and corrects
it, and **Study Setup**, the owner's page, with the study's five stages across the top and a rail of Images, Ground
Truth, Literature, People and Results.

## 0. The map

### 0.1 What a study is

**Conveys:** where this goes, and that you can jump to your part.

| Moment | By | Hold | Picture | Camera | Voice | Sound |
|---|---|---|---|---|---|---|
| the whole journey | both | 4 | **[B]** A slide under a confocal microscope; **[MG]** stacks fly into a Drive folder, then the page, then out as a table and an article. | `push@50,45` slow | "This is a study in RaunTruth: from the microscope to numbers you can publish, with the ground truth that proves them." | `bed:doc-warm` `sfx:whoosh` |
| five stages | both | 3.5 | **[UI]** `1.3-study-setup`, cropped to the stage bar: Setup, Develop, Analyze, Review, Public. | `pull` | "A study moves through five stages. Each opens some actions and closes others. Jump to the one you need." |  |

## 1. Your images, your study · stage: Setup

### 1.1 Study Setup

**Conveys:** the study is a Drive folder, and Study Setup is where its owner runs it.

| Moment | By | Hold | Picture | Camera | Voice | Sound |
|---|---|---|---|---|---|---|
| from the microscope | both | 3 | **[B]** Stacks exported from the confocal software into the study's Drive folder: Frontal cortex, Hippocampus CA1, Literature. | `push@50,45` slow | "Your stacks go where they always do: into the study's folder on Google Drive, one folder per region, as your lab already works." | `bed:doc-light` |
| where it opens | both | 3 | **[UI]** `1.2-open-study-setup`: the avatar's menu, **Study Setup…** | `push@85,20` onto the menu | "If Drive lets you write that folder, you're the study's owner, and your menu holds Study Setup." | `sfx:tick` |
| its layout | both | 4 | **[UI]** `1.3-study-setup`: the stages on top, the rail of Images, Ground Truth, Literature, People, Results; Folders, each marked Writable. | `pull` | "Study Setup has the stages across the top, and a rail down the side. It already lists the folders, and what it may do in each." |  |

### 1.2 Previews

**Conveys:** the page makes a light preview of every stack, so the study is browsable at a glance.

| Moment | By | Hold | Picture | Camera | Voice | Sound |
|---|---|---|---|---|---|---|
| a folder | both | 3 | **[UI]** `1.4-folder-no-previews`: Frontal cortex's two stacks, *No preview*; the Selected Folder box. | `push@60,40` | "Choose a folder to see its images." | `sfx:tick` |
| update previews | both | 3.5 | **[UI]** `1.4-folder-previews`: **Update previews**, and each stack's preview in the grid. | `push@60,40` | "Update previews makes a small picture of each stack, in your browser, and keeps it in the study's folder." | `sfx:pop` |

## 2. Describe the images · stage: Setup

### 2.1 Tags and grouping

**Conveys:** tags carry your experimental design; a folder's tags reach every image in it.

| Moment | By | Hold | Picture | Camera | Voice | Sound |
|---|---|---|---|---|---|---|
| tag a folder | both | 3.5 | **[UI]** `2.1-tag-folder`: the Tags box, `region:frontal-cortex` added to the folder. | `push@85,55` onto the Tags box | "Tag each folder with what matters to your design: here, the brain region. A folder's tags apply to every image in it." | `sfx:tick` |
| group by a tag | both | 3 | **[UI]** `2.1-group-by`: Study images, **Group Load by** set to `region`. | `push@15,85` | "Then choose the tag the study's image list is grouped by." |  |

### 2.2 One image

**Conveys:** each image can carry its own description, and its own areas to count in or leave out.

| Moment | By | Hold | Picture | Camera | Voice | Sound |
|---|---|---|---|---|---|---|
| a description | both | 3.5 | **[UI]** `2.2-image-chosen`: the stack chosen; Selected Image, its tags and a description: *CD31, 20x, right hemisphere*. | `push@85,55` | "Choose an image to describe it: the stain, the objective, the side." | `sfx:tick` |
| its areas | both | 4 | **[UI]** `2.3-image-dialog`: **Open image…**, the stack in its dialog, **Damaged areas** and **Area of interest**, each with **Mark**. | `pull` | "Open it to mark where the tissue is damaged, which the analysis leaves out, and where to measure, if not the whole field." |  |

### 2.3 Asking for ground truth

**Conveys:** the owner picks which images ground truth should be made on, across the design.

| Moment | By | Hold | Picture | Camera | Voice | Sound |
|---|---|---|---|---|---|---|
| request GT | both | 3.5 | **[UI]** `2.4-request-gt`: **Request GT** on a stack in each region, now *GT requested*. | `push@55,45` | "Request ground truth on a few images: one from each region, so the algorithm learns both." | `sfx:tick` |

## 3. Literature and people · stage: Setup

### 3.1 The papers

**Conveys:** the method rests on the study's literature, and each paper's summary lives with the study's code.

| Moment | By | Hold | Picture | Camera | Voice | Sound |
|---|---|---|---|---|---|---|
| the papers | both | 4.5 | **[UI]** `3.1-literature`: the Literature folder's papers, each paired with its *summary*; summaries with no paper here listed below. | `push@40,30` | "Put the papers your method rests on in the study's Literature folder. Your AI software engineer summarises each one into the study, and Literature shows which have a summary." | `sfx:typing` |

### 3.2 Who sees, who hands in work

**Conveys:** membership is Drive sharing; the page checks it against the stage and fixes it only when asked.

| Moment | By | Hold | Picture | Camera | Voice | Sound |
|---|---|---|---|---|---|---|
| the check | both | 4 | **[UI]** `3.2-people`: Sharing (Setup), *2 things to change for this stage*: the root to named people only, the Analysis folder to someone who may edit it; People below. | `push@35,30` | "People checks the study's sharing against what this stage needs, and says what to change." |  |
| fix | both | 3.5 | **[UI]** `3.3-sharing-fix` → `3.3-sharing-fixed`: **Fix**, what it will change, **Confirm**. | `push@30,25` | "Fix makes one change, and only after you confirm it." | `sfx:tick` |
| members | both | 3 | **[UI]** `3.3-sharing-fixed`, People: each member with *sees*, *hands in work* or *manages*, and links to the root's and the Analysis folder's sharing. | `push@30,70` | "Members are whoever you share the study with in Drive." |  |

## 4. The first draft · stage: Setup → Develop

### 4.1 Ask for a rough algorithm

**Conveys:** the start is cheap: the agent drafts a computer-vision algorithm and the tools to correct it, with nothing to train.

| Moment | By | Hold | Picture | Camera | Voice | Sound |
|---|---|---|---|---|---|---|
| the ask | both | 3.5 | **[C]** "Write a first algorithm that finds the vessels in these stacks, and the tools to correct it." | `drift` | "Ask your AI software engineer for a first draft: an algorithm, and the tools to correct it." |  |
| what comes back | both | 4 | **[C]** The agent's plan, then the change: the vessel model, its scorer, the analysis tasks. | `drift` | "It writes computer vision, not machine learning, so there's nothing to train. It won't be good yet. It doesn't need to be." | `sfx:typing` |

### 4.2 Promote to Develop

**Conveys:** promoting is the owner's act, and the page says what each stage opens and closes.

| Moment | By | Hold | Picture | Camera | Voice | Sound |
|---|---|---|---|---|---|---|
| the dialog | both | 4.5 | **[UI]** `4.2-promote-develop`: **Promote to Develop**: what Develop is, and *moving from Setup opens marking an Analysis File GT or official*. | `push@50,50` | "When the images are ready and the tools work, promote the study. Every change says what the next stage opens and closes, and waits for you to confirm." | `sfx:tick` |
| in Develop | both | 2.5 | **[UI]** `4.2-in-develop`: Develop current; the line under the stages says what Develop is for. | `pull` | "The study is in Develop." | `sfx:chime` |

## 5. The double loop · stage: Develop

### 5.1 Open a stack

**Conveys:** the study's images open from its own list, grouped as the owner set it.

| Moment | By | Hold | Picture | Camera | Voice | Sound |
|---|---|---|---|---|---|---|
| the list | both | 3.5 | **[UI]** `5.1-load-study-images` → `5.1-load-study-images-open`: Open Image, grouped by region; the requested stack marked *GT wanted*, its description beside it. | `push@50,45` | "On the study's page, the images are listed by region, and the ones that need ground truth say so." | `sfx:tick` |
| the stack | both | 3.5 | **[UI]** `5.1-loaded`: the stack in 3D, coloured by depth; **Start**. | `push@60,50` slow | "The stack opens in 3D, coloured by depth: red the first slice, blue the last." |  |

### 5.2 Start

**Conveys:** the analysis is the algorithm's first, and it reports at once.

| Moment | By | Hold | Picture | Camera | Voice | Sound |
|---|---|---|---|---|---|---|
| the model | both | 4 | **[UI]** `5.2-started`: the vessel model drawn over the stack; *212 vessels*; the Summary: vascular volume fraction, vessel length density, junctions, branches, sub-networks. | `push@60,50` | "Start runs the algorithm. It draws its vessel model over the stack, and the Summary has the numbers at once." | `sfx:whoosh` |

### 5.3 Correct it, area by area

**Conveys:** correcting is answering short questions, one area at a time.

| Moment | By | Hold | Picture | Camera | Voice | Sound |
|---|---|---|---|---|---|---|
| edit mode | both | 4 | **[UI]** `5.3-edit-mode`: **Enter Edit Mode**; Analysis Tasks, areas 4 × 4; Area 1: *Junctions 0/4, Vessels 0/10*; the map of areas. | `push@15,40` | "Enter Edit Mode, and the analysis becomes a walk through the image, area by area." |  |
| one question | both | 4.5 | **[UI]** `5.3-edit-mode`, the question: *Do the vessels meet here, or only pass each other at different depths?*, the two crops by depth; **Junction**, **They cross**, **Can't tell**. | `push@15,60` onto the crops | "Each step is one question, with the evidence beside it: do these vessels meet, or pass each other at different depths?" |  |
| answers | both | 3 | **[UI]** `5.3-verdicts` → `5.3-walk-on`: the answers given, the progress strip filling. | `still` | "Answer, and the next one comes." | `sfx:tick` |

### 5.4 Save

**Conveys:** the corrected model goes to the study, one file per person per image.

| Moment | By | Hold | Picture | Camera | Voice | Sound |
|---|---|---|---|---|---|---|
| update model | both | 4 | **[UI]** `5.4-update-model` → `5.4-saved`: **Update Model** asks first, *Upload Analysis*, saying how many areas are still unchecked; **Upload**. | `push@50,50` | "Update Model saves your corrected model to the study's Analysis folder, after saying how much of the image is still unchecked. Save Draft keeps it on this device only." | `sfx:tick` |

### 5.5 Mark ground truth

**Conveys:** ground truth is the owner's mark on one Analysis File.

| Moment | By | Hold | Picture | Camera | Voice | Sound |
|---|---|---|---|---|---|---|
| the files | both | 3 | **[UI]** `5.5-analysis-files`: in Study Setup, the image chosen; its Analysis Files. | `push@85,60` | "In Study Setup, each image lists its Analysis Files." |  |
| mark GT | both | 3 | **[UI]** `5.5-marked-gt`: **GT** pressed on the corrected file in the image's Analysis Files. | `push@85,60` | "Mark the corrected one as ground truth." | `sfx:tick` |

### 5.6 The agent improves it

**Conveys:** every version is scored on the study's own ground truth, and the tools grow too.

| Moment | By | Hold | Picture | Camera | Voice | Sound |
|---|---|---|---|---|---|---|
| the ask | both | 3.5 | **[C]** "Improve the vessel model on the new ground truth." The lab's log: tries scored against the GT, kept or dropped. | `drift` | "Ask your AI software engineer to improve the algorithm. It runs its lab, scoring every try against your ground truth, and keeps what's better." | `sfx:ticks` |
| tools too | both | 3 | **[C]** "The junction question needs the crops bigger." | `drift` | "Tell it what slowed you down, and the tagging tools improve too." |  |
| its score | both | 5 | **[UI]** `5.6-how-it-works`: on a stack not yet started, the **?** beside **Run algorithm**: what the algorithm does, *precision of 0.83 and recall of 0.81 on 3 images with ground truth*, and how both are scored. | `push@25,50` | "Beside Run algorithm, the question mark says what the algorithm does, its precision and recall, on how many images of ground truth, and exactly how they're scored." |  |

### 5.7 Around again, then on

**Conveys:** the page measures the stage's gate; moving on is the owner's call.

| Moment | By | Hold | Picture | Camera | Voice | Sound |
|---|---|---|---|---|---|---|
| the gate | both | 4 | **[UI]** `5.7-stage-popup`: the study's stage, hovered in the switcher: the five stages, what moves Develop on, the gate as measured, what is open to you. | `push@35,30` | "The next image goes faster, because the algorithm gets more of it right. The study's stage, in the switcher, says how far the gate is." |  |
| promote | both | 3.5 | **[UI]** `5.8-promote-analyze` → `5.8-in-analyze`. | `push@50,50` | "When you judge the analysis valid, promote the study to Analyze." | `sfx:chime` |

## 6. Analyze the whole study · stage: Analyze

### 6.1 A batch run

**Conveys:** the whole study is analysed in one action, and its results become official by the owner's mark.

| Moment | By | Hold | Picture | Camera | Voice | Sound |
|---|---|---|---|---|---|---|
| select | both | 3 | **[UI]** `6.1-batch-selected`: a folder's stacks selected; the bar: **Run analysis**, *Replace models*, **Hide**, **Request GT**. | `push@55,25` | "Select images, a folder at a time or all of them," | `sfx:tick` |
| run | both | 3.5 | **[UI]** `6.1-batch-running` → `6.1-batch-done`: *Running 1 of 2…*, then *Done*, each stack's branch segments listed. | `push@55,25` | "and Run analysis analyses each one, keeping a file per image." | `sfx:whoosh` |
| official | both | 3 | **[UI]** `6.1-batch-official`: **Mark official**, *Official ✓ · Undo*. | `push@55,25` | "Mark them official to make them the study's answer." | `sfx:tick` |

### 6.2 Correct an image

**Conveys:** any result can be opened and corrected, and the correction is what counts.

| Moment | By | Hold | Picture | Camera | Voice | Sound |
|---|---|---|---|---|---|---|
| open it | both | 4 | **[UI]** `6.2-load-marked` → `6.2-open-saved-chosen`: the stacks marked *Official file* in the list; **Open saved analysis**, its file chosen. | `push@50,45` | "Doubt one? Open it, and open its saved analysis." |  |
| correct it | both | 3 | **[UI]** `6.2-official-shown`: the official model in view; **Enter Edit Mode**. | `push@15,40` | "Correct it, update the model, and mark your file official." | `sfx:tick` |

### 6.3 The study's numbers

**Conveys:** the numbers come from the official files alone, one row per image, ready for statistics.

| Moment | By | Hold | Picture | Camera | Voice | Sound |
|---|---|---|---|---|---|---|
| the table | both | 4.5 | **[UI]** `6.3-results`: **Show results**: each image, the algorithm and version that made its official file (or *by hand*), its branch segments, and the total over 4 images. | `push@50,40` | "Results reads the official files: one row per image, which algorithm made it or whether it was by hand, and every measure." |  |
| download | both | 2.5 | **[UI]** `6.3-results`, **Download CSV**. | `push@70,25` | "Download them for your statistics." | `sfx:tick` |

## 7. Submit, review, publish · stage: Review → Public

### 7.1 Freeze at submission

**Conveys:** submitting freezes the study, so the reviewed numbers are the published ones.

| Moment | By | Hold | Picture | Camera | Voice | Sound |
|---|---|---|---|---|---|---|
| freeze | both | 5 | **[UI]** `7.1-freeze`: **Promote to Review**: *Promoting to Review freezes the study: marking GT and official closes, and so does the study's data.* **Freeze**. | `push@50,50` | "When you submit the paper, promote the study to Review. It freezes: the ground truth and the official results stop changing, and what's saved later is kept but not counted." | `sfx:stamp` |
| frozen | both | 2.5 | **[UI]** `7.1-in-review`. | `pull` | "The algorithm's score is published on that frozen ground truth." |  |

### 7.2 Reviewers

**Conveys:** reviewers can open the study by its link, with no account, and check the analysis themselves.

| Moment | By | Hold | Picture | Camera | Voice | Sound |
|---|---|---|---|---|---|---|
| share by link | both | 4 | **[UI]** `7.2-share-by-link` → `7.2-share-confirm` → `7.2-shared`: Sharing (Review) asks *Share the root by link*; **Fix**, **Confirm**; *Sharing is as this stage needs*. | `push@35,30` | "Review needs the study shared by link. People says so, and Fix does it." | `sfx:tick` |
| a reviewer | both | 3.5 | **[B]** A reviewer, signed out, opens the study's link: the stacks, the models, the numbers. | `push@50,45` slow | "Reviewers open it with no account, unlisted, and check the analysis for themselves." |  |

### 7.3 Public

**Conveys:** once the paper is accepted, the study is listed for everyone.

| Moment | By | Hold | Picture | Camera | Voice | Sound |
|---|---|---|---|---|---|---|
| publish | both | 4 | **[UI]** `7.3-promote-public` → `7.3-public`. | `push@50,50` | "When the paper is accepted, promote the study to Public, and it's listed for everyone." | `sfx:chime` |
| end | both | 3 | **[MG]** End card: the five stages, and the pitch. | `still` | "That's a study, start to finish." | `bed:doc-warm` |

## Notes the storyboard follows from the page

- **The freeze is at Review, not at publication**, so the reviewed numbers are the published ones; Public lists the
  study.
- **Develop and Analyze differ by purpose**: in Develop ground truth scores the algorithm; in Analyze official files,
  the algorithm's or a person's correction, are the study's answer.
- **Names are the page's own**: Study Setup, Analysis Files, the Analysis folder, Start, Enter Edit Mode, Update
  Model, Request GT, Run analysis, Mark official, Show results, Freeze. A rename on the page is a rename here.
- **The agent is shown in a chat, not the page**: the algorithm and its tools are code the agent writes in the
  study's repository; the page only runs them.
