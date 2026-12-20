# RaunTruth

**Microscopy images into numbers you can check.**

[**Open the app**](https://rauntruth.com/app/) · [rauntruth.com](https://rauntruth.com/) · free · no account needed · nothing to install

A free tool for neuroscientists: open a fluorescence-microscopy image, and a *study* finds, counts and
measures what it is built for.

[![RaunTruth First Steps, the intro video](web/www/intro.jpg)](https://www.youtube.com/watch?v=M2W47TMjWwU)

Running a study with your lab? Watch the tutorial, [**A study, start to publication**](https://www.youtube.com/watch?v=C3OCNBpMqw0): the study's owner and a
tagger, from adding the study to publishing its results.

- **Runs in your browser.** Images are analysed on your own computer and never uploaded. Once
  opened, the app works offline too.
- **You keep the final say.** Every candidate shows why it was kept or rejected. Accept, reject or
  correct any of them.
- **Free and open source.** The code, the algorithms and the ground truth they are scored against are
  public, under the [MIT License](LICENSE).

## How it works

1. **Open an image** from your computer or a shared Google Drive folder, in a study: a viewer and an
   algorithm for one question about one kind of image.
2. **The study proposes; you decide.** It marks every candidate with why it kept or rejected it, and
   you accept, reject or correct each one.
3. **Export the numbers** as CSV: counts, densities and lengths for the whole image or a region you draw.

Your corrections can go back to the study as *ground truth*: what its algorithms are tested and
improved against, in the open.

![A study in the app: candidates marked on a microscopy image, one selected,
and the summary's histograms](web/www/screenshot-2d.jpg)
*Candidates found in a 2D image, each with why it was kept.*

![A study in the app: a vessel model traced through a tilted 3D z-stack,
beside its summary's densities](web/www/screenshot-3d.jpg)
*A vessel model traced through a 3D stack, with its summary.*


## Studies

The app's study switcher lists the studies open to you. A study still being built shows to its
members alone, and one under review opens only by the address its authors share.

## Signing in

Optional. Signing in with Google carries your settings between devices and lets you save ground truth
to a study's Drive folder. The site has no server of its own; the
[privacy policy](https://rauntruth.com/privacy) says what is kept and where.

## For contributors

Start with **[REPO_STRUCTURE.md](REPO_STRUCTURE.md)**, the map of the repository; adding a study, and the
contract it meets, is the `adding-a-study` skill.

- [dev/requirements/requirements.md](dev/requirements/requirements.md): what the shell must do, and
  the repository's checks. Each study's own is `studies/<id>/requirements.md`.
- `studies/<id>/`: each study, its brief, literature, algorithm, lab and data; its own
  `docs/STATE.md` is its warm-up.

A study's image analysis is its own Python (`studies/<id>/algorithm/`), run in the page under Pyodide
in a Web Worker; the same code runs in the lab (`lab/`), which scores every version against the
ground truth people submitted. The site is plain static files served by Cloudflare.
