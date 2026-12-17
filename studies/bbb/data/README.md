# Raw data — where it lives and how to get it

The stacks are **not in this repository**. They live in the study's Google Drive root,
[`BBB Leakage`](https://drive.google.com/drive/folders/19dCY10P9qYdFsCoSpO7ak3JvlPz2MFSD) (shared "Anyone with
the link"): `Data/` holds the stacks, `Literature/` the articles (taken into
[`../docs/literature/`](../docs/literature/README.md)), and beside them the owner's specification
(`CD31_IgG_Project_10.12.docx`, carried in [`../docs/BRIEF.md`](../docs/BRIEF.md)), the lab's Fiji protocol in
Hebrew ([`../docs/IMAGEJ-PROTOCOL.md`](../docs/IMAGEJ-PROTOCOL.md)) and the study file `rauntruth-study.json`.

```
python3 lab/fetch.py bbb
```

## Sources

| File | Shape | SHA-256 |
|---|---|---|
| `4.2.26.sld - CD312_488_IGG_555_197-5_2B.tif` | ImageJ hyperstack ZCYX 32 × 3 × 1200 × 1200, uint16 (12-bit, max 4095), 0.1746 µm/px, no z-step recorded | `e7d48fa788d856514a0241352f82c72181421b00197233960fc3c0262062617a` |

Exported from a 3i SlideBook file (`F:\gal\CD31\CD31 IGG 14.10.26\4.2.26.sld`, series 21 of at least 22: the
`.sld` also holds 197-5 1A, 1B, 2A and 199-5 A). Channels by place: 0 DAPI, 1 CD31 (488), 2 IgG (555), by eye on
the projections. The 12-bit camera saturates IgG at 4095 in about 8.6 k voxels.
