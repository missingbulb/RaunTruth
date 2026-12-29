# How bioimage-analysis tools get published and adopted

What the field that RaunTruth serves rewards in a new tool or method, read from what its journals
publish and how those papers are built: what a paper must show, which claims reviewers and readers
expect, and where a tool's own users are cited. The page covers the field's publishing and adoption
practice, not its biology.

Seeded 2026-12-20 from one paper read end to end: Bilodeau, Beaupré et al., "A self-supervised
foundation model for robust and generalizable representation learning in STED microscopy",
*Nature Methods* (2026), called **STED-FM** below. The paper is licensed CC BY-NC-ND 4.0, so this
page summarises it and copies none of its figures. One paper from one lab is a single voice: claims
below about "the field" are what this paper shows and cites, unless a second source is named.

## Key insights

- A top methods paper here took about 16 months from submission to acceptance and had 11 authors.
- The field answers scarce expert labels with models that need fewer. They still need labelled data to prove they work.
- Experts judging outputs side by side is accepted evidence. Pixel scores like SSIM were shown to reward blurry results.
- A tool paper needs a biological finding the tool made possible, checked against real data afterwards.
- Released datasets get their own DOIs and citations: the paper cites seven of its own on Zenodo.
- Labels from many people are accepted when combined by vote and honestly called weak.

## What the paper is

STED-FM is a vision transformer (ViT-S) pretrained by masked autoencoding on 976,022 crops cut from
37,387 STED images of more than 20 proteins, all from one lab's Abberior STED microscope. Its
features are then used for clustering, retrieval, classification, segmentation, denoising,
super-resolution, image generation and choosing where and how to image on the microscope. Received
4 July 2025, accepted 23 October 2026, published online 2 December 2026, as the PDF's first page reads
(open access) [1].

The content itself is a GPU-trained model for one microscope modality. What transfers to other tools
is how the paper is built and argued.

## How a methods paper in this field is built

The paper's evidence, by kind, as the field's reviewers accepted it [1]:

| Kind of evidence | What STED-FM did | What it tells a tool's authors |
|---|---|---|
| Breadth of datasets | 15 downstream classification and segmentation sets, labelled in-domain, out-of-domain STED and other microscopy; 20 super-resolution and 7 confocal sets in all | A tool tested on one lab's images reads as a case study, not a method |
| Baselines | The same backbone pretrained on ImageNet, JUMP Cell Painting, HPA and SIM; CARE, Noise2Void, Pix2Pix and UNet-RCAN for restoration | Every claim is relative to the field's known tools |
| Small-data curves | Fine-tuning with 10, 25, 50 and 100 labels; restoration with 50 to 3,000 training images | "Works with few labels" is shown as a curve, not asserted |
| Expert user studies | Experts chose preferred attention maps (6 experts), ranked retrieved patches (4), picked the most faithful generated image (8), named the structure in real and synthetic images | A blind expert preference is primary evidence, not decoration |
| Metrics chosen per task | For generating STED detail from confocal images, MSE, PSNR and SSIM "tended to reward blurry images", so they added a high-frequency Fourier metric and LPIPS and leaned on the user study; classification and segmentation still lead with accuracy and F1 | Say why each score fits its task |
| Random baseline | Patch-retrieval detection is reported against a random reassignment of the expert annotations and against an intensity-threshold method | Scores are read against chance and against the naive method |
| Statistics | Bootstrap resampling (10,000 repetitions) and stated n for every comparison | |
| A biological finding | Moving images through the model's feature space suggested more perforated synapses in older neurons; the authors then counted them in real images and found the same, consistent with older reports | The tool is sold by what it let biologists see |
| Closing the loop | The features pick regions on the microscope and score image quality as the reward for tuning laser settings | "Smart microscopy" is a named trend the paper cites |
| Open release | Code on GitHub, a project website, a napari plugin for interactive annotation, and seven datasets on Zenodo (the pretraining set and the annotated sets), each with a DOI and each cited as a reference, and exact library versions | Each dataset is a separate citable object |

Eleven authors are listed, at Université Laval and Mila, two of them sharing first authorship, with
three supervising PIs, about ten funding sources and named user-study participants in the
acknowledgements. Three referees are named [1].

## What the field says it needs

In the paper's own framing [1]:

- **Annotation is the bottleneck.** "One of the most substantial challenges ... is the scarcity of
  high-quality annotated datasets", explained by the cost of acquisition and "the in-domain expertise
  and time required to annotate", raised as the obstacle to building foundation models. The paper's
  answer is to need fewer labels: self-supervised pretraining, then a linear layer or a few clicks.
  Its evaluation still rests on annotated sets, seven of which it released.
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

## Where tools like this are published

From the nearest to the farthest, each with what it asks for:

1. **Inside a lab's biology paper**, named in its methods section, and citable where the tool has a
   DOI.
2. **A preprint.** With about 16 months from submission to acceptance at this level, a bioRxiv
   preprint is how work is seen in the meantime (the paper's own preprint status was not checked).
3. **A dataset or benchmark paper.** *Scientific Data* publishes such benchmarks: the paper cites
   MedSegBench there [1].
4. **A software paper.** JOSS asks for a substantial scholarly effort (about three months of one
   person's work, by its reviewer guide) shown in the commit history, and reviews the code [3][4].
   Its pre-2026 policy said a codebase generated through AI prompts alone "does not necessarily
   constitute the scholarly contribution" it publishes; it has since changed its scope rules [3].
5. **A methods paper in a journal like *Nature Methods*.** By this example: many datasets from
   several labs, the field's tools as baselines, a blind expert study, a biological finding, and
   code a referee can run. *Nature Methods*' editors ask referees to test code that is central to
   a paper's claims, and email-only code is not accepted [5].

## Meeting users where they work

The paper ships its interactive annotation as a napari plugin, inside a viewer microscopists already
use, and its data on Zenodo and code on GitHub, where the field looks [1]. For a browser tool the
equivalent places are an open question below.

## Algorithm ideas from the paper

What the paper uses that bears on RaunTruth's studies and scorer; the reference-by-reference reading
is in the repo's algorithm-improvement list, which this page does not duplicate:

- A random forest trained on a few clicks over pretrained patch features (FeatureForest) finds
  regions with 5% of an image annotated.
- Crowd consensus: many annotators per object, majority vote, a per-pixel probability rather than
  one mask.
- A random baseline made by shuffling the annotations over the image's foreground.
- Across six segmentation datasets, scores fell with the outline complexity of the target
  structure (Pearson r = -0.92), a way to say which tasks are hard before blaming the algorithm.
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

## Growth log

- **2026-12-20** — page created from the STED-FM paper, read in full, with search-level checks of
  JOSS and Nature Methods code policies and the Synaptic Protein Zoo project. A reading of the
  paper's 128 references added the few-labels, licence and expert-review points; its algorithm
  ideas went to the repo's algorithm-improvement list. A review then corrected the author count, the
  reading of the annotation bottleneck, the scope of the pixel-metric and complexity findings, and
  dropped an unchecked licence comparison.
- **2026-12-29** — the sections on what the findings mean for RaunTruth (what to highlight, reword,
  cut or add) and its own publication routes moved out of the public wiki at the owner's request, as
  product strategy rather than research; the routes became the field's venues. The key insight on
  Claude-made labels and the one on RaunTruth's missing DOI left with them, and one on crowd labels
  came in from the body. No field claim changed.

## Open questions

- Which community channels reach this field's users for a browser tool: the image.sc forum,
  bio.tools, the BioImage Model Zoo, the BioImage Archive? None was researched.

- What do the field's software papers about annotation or ground-truth tools (Piximi, napari plugins,
  ZeroCostDL4Mic) report as their evidence of adoption?
- Which venue fits a browser-only, no-install analysis tool best, and what is JOSS's current scope
  rule on AI-assisted code?
- Do labs cite the tools they use in a methods section, and how often a free tool without a DOI is
  cited at all, is not known.
- How many human annotators per item does a reviewer in this field expect for a ground-truth set?

## Gaps / not verified

- One paper from one lab is the only primary source; the pattern was not checked against other
  *Nature Methods* tool papers.
- The JOSS, Nature Methods and Zooniverse claims come from search snippets, not the pages themselves.
- The paper's Supplementary Information and Reporting Summary were not read.
