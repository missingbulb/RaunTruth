# Raw data — where it lives and how to get it

The photos are **not in this repository**. They are the owner's own photos of their shelves, shared for this study
(2026-11-04), in the `Data` folder of the study's Google Drive root. The study file's index names each with its
SHA-256, and the lab fetches the ones ground truth is on:

```
python3 lab/fetch.py shelves
```

They land in `data/raw/images/` (git-ignored, gone with the container); a photo whose checksum differs from the index
stops the fetch.
