# How bioimage-analysis tools get published and adopted

What the field that RaunTruth serves rewards in a new tool or method, read from what its journals
publish and how those papers are built: what a paper must show, which claims reviewers and readers
expect, and where a tool's own users are cited. The page covers the field's publishing and adoption
practice, not its biology, and what each finding means for RaunTruth: what to highlight, what to
drop or reword, and what is missing.

Seeded 2026-12-20 from one paper read end to end: Bilodeau, Beaupré et al., "A self-supervised
foundation model for robust and generalizable representation learning in STED microscopy",
*Nature Methods* (2026), called **STED-FM** below. The paper is licensed CC BY-NC-ND 4.0, so this
page summarises it and copies none of its figures. One paper from one lab is a single voice: claims
below about "the field" are what this paper shows and cites, unless a second source is named.

## Key insights

- A top methods paper here took about 16 months from submission to acceptance and had 10 authors.
- The paper names scarce expert annotation as the field's main bottleneck. Collecting ground truth is RaunTruth's job.
- Experts judging outputs side by side is accepted evidence. Pixel scores like SSIM were shown to reward blurry results.
- A tool paper needs a biological finding the tool made possible, checked against real data afterwards.
- Released datasets get their own DOIs and citations: the paper cites seven of its own on Zenodo.
- Ground truth made by Claude cannot be presented as ground truth: the field validates against experts and crowds.
- RaunTruth has no DOI or citation file yet, so a lab using it in a paper cannot cite it.

## What the paper is

STED-FM is a vision transformer (ViT-S) pretrained by masked autoencoding on 976,022 crops cut from
37,387 STED images of more than 20 proteins, all from one lab's Abberior STED microscope. Its
features are then used for clustering, retrieval, classification, segmentation, denoising,
super-resolution, image generation and choosing where and how to image on the microscope. Received
4 July 2025, accepted 23 October 2026, published 2 December 2026 (open access) [1].

The content itself is far from RaunTruth: a GPU-trained model, a microscope modality none of our
studies uses. What transfers is how the paper is built and argued.

## How a methods paper in this field is built

The paper's evidence, by kind, as the field's reviewers accepted it [1]:

| Kind of evidence | What STED-FM did | Note for RaunTruth |
|---|---|---|
| Breadth of datasets | 15 downstream classification and segmentation sets, labelled in-domain, out-of-domain STED and other microscopy; 20 super-resolution and 7 confocal sets in all | One study on one lab's images would read as a case study, not a method |
| Baselines | The same backbone pretrained on ImageNet, JUMP Cell Painting, HPA and SIM; CARE, Noise2Void, Pix2Pix and UNet-RCAN for restoration | Every claim is relative to the field's known tools |
| Small-data curves | Fine-tuning with 10, 25, 50 and 100 labels; restoration with 50 to 3,000 training images | "Works with few labels" is shown as a curve, not asserted |
| Expert user studies | Experts chose preferred attention maps (6 experts), ranked retrieved patches (4), picked the most faithful generated image (8), named the structure in real and synthetic images | A blind expert preference is primary evidence, not decoration |
| Distrust of pixel metrics | MSE, PSNR and SSIM "tended to reward blurry images"; they added a high-frequency Fourier metric and LPIPS and leaned on the user study | A single overlap or pixel score as the headline invites the objection |
| Random baseline | Segmentation precision is reported against a random reassignment of the expert annotations and against a threshold method | Scores are read against chance and against the naive method |
| Statistics | Bootstrap resampling (10,000 repetitions) and stated n for every comparison | |
| A biological finding | Moving images through the model's feature space suggested more perforated synapses in older neurons; the authors then counted them in real images and found the same, consistent with older reports | The tool is sold by what it let biologists see |
| Closing the loop | The features pick regions on the microscope and score image quality as the reward for tuning laser settings | "Smart microscopy" is a named trend the paper cites |
| Open release | Code on GitHub, a project website, a napari plugin for interactive annotation, and seven datasets on Zenodo (the pretraining set and the annotated sets), each with a DOI and each cited as a reference, and exact library versions | Each dataset is a separate citable object |

Ten authors from one university are listed, two of them sharing first authorship, with three
supervising PIs, about ten funding sources and named user-study participants in the acknowledgements. The three named
referees work in STED or super-resolution imaging and deep-learning restoration [1].

## What the field says it needs

In the paper's own framing [1]:

- **Annotation is the bottleneck.** "One of the most substantial challenges ... is the scarcity of
  high-quality annotated datasets", explained by the cost of acquisition and "the in-domain expertise
  and time required to annotate". Every method in the paper is argued as a way to need fewer labels.
- **Variation between labs and set-ups.** Batch effects and variation in modality and conditions
  "increase the complexity of dataset aggregation and curation". The paper measures how far apart two
  datasets are from their power spectra and calls a robust, domain-specific measure "an open challenge".
- **Shared data.** It asks for "broader dissemination of acquired super-resolution datasets into
  public repositories" and cites the FAIR principles: the authors could gather only 3,656 SIM images
  from four public sets.
- **Little user interaction.** The microscope pipeline is sold as "automated subregion selection
  with minimal user interaction": a microscopist marks a few regions, a random forest on the model's
  features finds the rest, with an F1 above 0.75 from 5% of the image annotated.
- **Crowd ground truth is accepted.** One segmentation set (the Synaptic Protein Zoo) was annotated
  by Zooniverse volunteers, 10 annotations per cluster combined by majority, kept as a per-pixel
  probability, and openly called "weak labels" because not every cluster was marked [1][2].
- **Weak labels are named, not hidden.** The F-actin masks are polygons around a structure, and the
  paper says so.

## What this means for RaunTruth

### To highlight

- **Ground truth as the product.** The paper's stated bottleneck is expert annotation. RaunTruth
  collects corrections as ground truth and scores every algorithm version against it in the open:
  that answers the problem the paper opens with, and is a stronger pitch than "a free counter".
- **The person keeps the final say.** The field treats expert judgement as evidence. RaunTruth's
  accept, reject or correct on each candidate is the same act, recorded.
- **Public, versioned scoring as a benchmark.** The paper presents its released results as "a
  benchmark [that] paves the way" for others. Each RaunTruth study's ground truth and scores could be
  offered the same way.
- **No install.** The paper cites ZeroCostDL4Mic and DL4MicEverywhere, tools whose pitch is making
  deep learning usable without setup [1]. A browser page with nothing to install sits in that lane.
- **Few labels.** The paper's most quotable number is a detector at F1 above 0.75 from 5% of an image
  annotated. A claim of the same shape for a study, so many accepts and rejects to a scored detector,
  fits what the field rewards.
- **A permissive licence.** The paper is CC BY-NC-ND, and the code of the same lab's earlier
  MICRA-Net carries a non-commercial licence [6]. RaunTruth's MIT licence is worth stating.
- **The owner's version review as an expert study.** RaunTruth already shows the owner old and new
  answers side by side before a version merges. Run blind and counted, that is the paper's user study.

### To drop or reword

- **Claude-made labels called ground truth.** Much of the lab's ground truth so far is labelled by
  Claude or Fable (see the repo's improvement list). Next to a paper whose evidence is experts and
  10-volunteer consensus, scores on such labels read as self-validation. Call them draft labels, keep
  them apart from human ground truth, and report scores on human ground truth only.
- **A single score as the headline.** Report precision and recall with n, against a random and a
  naive baseline, with resampled intervals, as the paper does.
- **Competing with deep learning.** The field's frontier is foundation models. RaunTruth's
  lightweight, classical studies are better placed as the layer that makes and checks ground truth
  for any method than as a rival to one.
- **"Nothing is uploaded" as the whole data story.** It stays true and valuable, but the paper asks
  for shared public data. Saying that a lab may also share its ground truth, by choice, matches both.
- **AI-written code in a software paper.** JOSS, the usual venue for research software, stated in
  its pre-2026 policy that a codebase generated through AI prompts alone "does not necessarily
  constitute the scholarly contribution" it publishes, and has since changed its scope rules [3].
  A paper about RaunTruth must state how it was built and what the human contribution is.

### Missing

- **A way to cite it.** No DOI, no citation file, no suggested methods sentence. A lab that uses a
  study in a paper has nothing to cite, so RaunTruth earns no citations from the papers it serves.
- **Released datasets.** STED-FM's own datasets each carry a DOI. A study's ground truth, once it is
  human-made, could be released the same way and cited apart from the tool.
- **Expert agreement figures.** No study yet reports how far two human annotators agree, the ceiling
  any algorithm score should be read against.

## Routes to publication

Ordered from the nearest to the farthest, each with what it would need:

1. **Lab papers that use a study.** The tutorial already walks a lab from adding a study to
   publishing its results. The citation route above is what turns each such paper into a citation.
2. **A dataset or benchmark paper** from one study's human ground truth with its scores across
   versions. *Scientific Data* publishes such benchmarks: the paper cites MedSegBench there [1].
3. **A software paper.** JOSS asks for a substantial scholarly effort (about three months of one
   person's work, by its reviewer guide) shown in the commit history, and reviews the code [3][4].
4. **A methods paper in a journal like *Nature Methods*.** By this example: many datasets from
   several labs, the field's tools as baselines, a blind expert study, a biological finding, and
   code a referee can run. *Nature Methods*' editors ask referees to test code that is central to
   a paper's claims, and email-only code is not accepted [5].

## Algorithm ideas from the paper

What the paper uses that bears on RaunTruth's studies and scorer; the reference-by-reference reading
is in the repo's algorithm-improvement list, which this page does not duplicate:

- A random forest trained on a few clicks over pretrained patch features (FeatureForest) finds
  regions with 5% of an image annotated.
- Crowd consensus: many annotators per object, majority vote, a per-pixel probability rather than
  one mask.
- A random baseline made by shuffling the annotations over the image's foreground.
- Segmentation scores fell with the outline complexity of the target (Pearson r = -0.92), a way to
  say which images are hard before blaming the algorithm.
- Image quality and resolution can be scored without ground truth: the paper uses an image-quality
  ranking from the Fourier domain and a parameter-free resolution estimate.

## Sources

- [1] Bilodeau, A., Beaupré, F. et al. A self-supervised foundation model for robust and generalizable
  representation learning in STED microscopy. *Nature Methods* (2026),
  https://doi.org/10.1038/s41592-026-03358-6. Code and data: https://github.com/FLClab/STED-FM,
  project page https://flclab.github.io/stedfm/. Read in full, 2026-12-20, from the owner's PDF.
- [2] Synaptic Protein Zoo, Zooniverse project pages (about, FAQ),
  https://www.zooniverse.org/projects/reber199/synaptic-protein-zoo. Search snippets only, 2026-12-20:
  the project is marked finished, and several volunteers' classifications are combined per protein.
- [3] JOSS documentation, submitting and review criteria,
  https://joss.readthedocs.io/en/latest/submitting.html and the pre-2026 review criteria
  https://joss.readthedocs.io/en/pre-2026-submission/review_criteria.html. Search snippets only,
  2026-12-20; the current scope rules were not opened.
- [4] JOSS review criteria, https://joss.readthedocs.io/en/latest/review_criteria.html (search
  snippet, 2026-12-20).
- [5] Nature Methods, "Guidelines for algorithms and software in Nature Methods",
  https://blogs.nature.com/blog/guidelines-for-algorithms-and-software-in-nature-methods/, and the
  Nature journals' code guidelines https://media.nature.com/full/nature-cms/documents/GuidelinesCodePublication.pdf.
  Search snippets only, 2026-12-20; the policy text is from 2014 to 2018 and may have changed.
- [6] MICRA-Net repository and licence, https://github.com/FLClab/MICRA-Net (seen through a search
  result by the references research, 2026-12-20; the licence text was not opened).

## Growth log

- **2026-12-20** — page created from the STED-FM paper, read in full, with search-level checks of
  JOSS and Nature Methods code policies and the Synaptic Protein Zoo project. A reading of the
  paper's 128 references added the few-labels, licence and expert-review points; its algorithm
  ideas went to the repo's algorithm-improvement list.

## Open questions

- What do the field's software papers about annotation or ground-truth tools (Piximi, napari plugins,
  ZeroCostDL4Mic) report as their evidence of adoption?
- Which venue fits a browser-only, no-install analysis tool best, and what is JOSS's current scope
  rule on AI-assisted code?
- Do labs cite the tools they use in a methods section, and how often a free tool without a DOI is
  cited at all, is not known.
- How many human annotators per item does a reviewer in this field expect for a ground-truth set?
- What would the labs who use RaunTruth themselves count as a reason to cite it? Nothing on this page
  comes from them.

## Gaps / not verified

- One paper from one lab is the only primary source; the pattern was not checked against other
  *Nature Methods* tool papers.
- The JOSS, Nature Methods and Zooniverse claims come from search snippets, not the pages themselves.
- The paper's Supplementary Information and Reporting Summary were not read.
