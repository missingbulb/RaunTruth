# RaunTruth

**Microscopy images into numbers you can check.**

[**Open the app**](https://rauntruth.com/app/) · [rauntruth.com](https://rauntruth.com/) · free · no account needed · nothing to install

RaunTruth is a free research tool for neuroscientists. Open a fluorescence-microscopy image, and a
*study* finds, counts and measures what it is built for. You review every result and correct it.

[![RaunTruth First Steps, the intro video](site/intro.jpg)](https://www.youtube.com/watch?v=M2W47TMjWwU)

- **Runs in your browser.** Images are analysed on your own computer and never uploaded. Once
  opened, the app works offline too.
- **You keep the final say.** Every candidate shows why it was kept or rejected. Accept, reject or
  correct any of them.
- **Free and open source.** The code, the algorithms and the ground truth they are scored against are
  public, under the [MIT License](LICENSE).

## How it works

1. **Open an image** in a study, from your computer or a shared Google Drive folder. A study is a
   viewer and an algorithm for one question about one kind of image.
2. **The study proposes** every candidate it finds, with its reason for each, and reports counts,
   densities and lengths for the whole image or a region you draw.
3. **You review and export.** Correct what it got wrong, and export the numbers as CSV.

Your corrections can go back to the study as *ground truth*: what its algorithms are tested and
improved against, in the open.

## Studies

The app's study switcher lists the studies open to you. A study still being built shows to its
members alone, and one under review opens only by the address its authors share.

## Your images stay with you

Everything runs in your browser, and the site has no server. Signing in with Google is optional: it
carries your settings between devices and lets you save ground truth to a study's Drive folder. The
[privacy policy](https://rauntruth.com/privacy) says exactly what is kept, where, and what reaches
other services.

## For contributors

Start with **[docs/WARMUP.md](docs/WARMUP.md)**, the map of the repository: the shell, the study
contract and how to add a study.

- [dev/requirements/requirements.md](dev/requirements/requirements.md): what the shell must do, and
  the repository's checks. Each study's own is `studies/<id>/requirements.md`.
- [studies/nor/](studies/nor/docs/WARMUP.md): NoR Finder, its brief, literature, finders and ground
  truth.
- [studies/vascular/](studies/vascular/docs/WARMUP.md): Vascular Measurements, its literature,
  extraction lab and data.

A study's image analysis is its own Python (`studies/<id>/algorithm/`), run in the page under Pyodide
in a Web Worker; the same code runs in the lab (`lab/`), which scores every version against the
ground truth people submitted. The site is plain static files served by Cloudflare.
