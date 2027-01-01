# Studies out of the build

A study here is not built, shipped, listed, tested or counted. It is kept unported: its own relative paths
and imports still assume it sits under `studies/`.

- `shelves/` (Bookshelf Reader): out since issue 1879, returns with issue 1880, which loads a study's
  non-Python libraries (Tesseract, onnxruntime, their data).
