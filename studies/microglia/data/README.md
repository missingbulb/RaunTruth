# Raw data — where it lives and how to get it

The microscope files are **not in this repository**. They live in the study's Google Drive root,
[`Microglia`](https://drive.google.com/drive/folders/1XCcmpzU8D1JBoIZvpITMS7sik-zZrASn) (shared
"Anyone with the link"), in `Data/Folder_20250728/`; the articles are in `Literature/` and are taken into
[`../docs/literature/`](../docs/literature/README.md).

Fetch the whole root into the scratchpad (it is small) and read an image:

```
pip install gdown slideio
python3 -c "import gdown; gdown.download_folder(id='1XCcmpzU8D1JBoIZvpITMS7sik-zZrASn', output='microglia-drive')"
python3 studies/microglia/py/read_vsi.py "microglia-drive/Data/Folder_20250728/20250728_HIPP  iba1_488 cd68_555x20 112-3_current_3667.vsi"
```

What the files are and what was found in them: [`../docs/DATA-REVIEW.md`](../docs/DATA-REVIEW.md).

## Sources

The owner replaced the data on 2026-12-08: `Data/Folder_20250728/` holds 17 sections, each a `.vsi`
(cellSens container, metadata only) and, in a folder `_<vsi name>_` beside it, `stack1/frame_t_0.ets` (the pixels:
2048 × 2048 × 3 channels, uint16, uncompressed, 25 MB). Every name is
`20250728_HIPP  iba1_488 cd68_555x20 <section>.vsi`, two spaces after `HIPP`; the table gives `<section>` and the
`.ets`'s SHA-256.

| section | `.ets` SHA-256 |
|---|---|
| `112-3_current_3667` | `ff65fe36bbcdf521a25c6db427332cedb91440a66caf57bd62f85be66efd513f` |
| `113-3_current_3668` | `00691bcc41d78453f732099200dd75838edf034cfe98d03198abb1cfe855a986` |
| `113-5_current_3669` | `56fe6a33d8328490b2d08ba949e9f47852acdd4cc84fc4dd11fcbf3dc6485e9f` |
| `114-4_current_3670` | `e77b47088d6bbc88f08591177c78a2ae2d3544b6b4eeec71983cc073b1c67619` |
| `114-6_current_3671` | `604c90f2143b88f9be6c83de7c04abbd72a0d90b442aa7f9787f5c37bca9c14f` |
| `115-1_current_3672` | `7d994df10b1dd0b97cc0da7fa8e2217fd6434edb2079fba2ca56a7d87957e28b` |
| `115-3_current_3673` | `1784dd26c07d38f93d353163a1b6653bc452db35296b29854eea8ad831fedb9d` |
| `116-1_current_3674` | `c3840972c9d9a2ce52ac1bd5d741863c89be72d805e31a13a711f8dcc28b9843` |
| `116-3_current_3675` | `dda14345c0724b546be0b3b36044fb6bb96968117bc9169d7db4f1c4ee0a029a` |
| `117-1_current_3676` | `5eea10cdcbc9e13c77d80c2d2af690723147818bc1d5933bb32f636a90685946` |
| `118-4_current_3677` | `451febd8ba91633952270c2c6724a56d5bdbb6f9ef774324813e0444371c3c26` |
| `118-5_current_3678` | `46b8d9cd3df389f5c079d4ed244358bc31cb02de46d389ad6b1d7c52668b548f` |
| `118-6_current_3679` | `d96c434acb339bd641013d40d25c1f453a900c076477b4f8bc42024ce5d60844` |
| `118-7_current_3680` | `d9a691965296a664c38807150cba880d92d0df8ef316abf2ab1f43e485991848` |
| `119-5_current_3681` | `55288f1fc11867a311118e802aca5f230e6d1808f4f954b62b93ce36e00aa36e` |
| `119-7_current_3682` | `3fb941cf9abea12f82a9866c658e2e94ad1e99391945740aea3a795dbc8d4a34` |
| `119-8_current_3683` | `01738b54941f0af3a89bec17280aff531f11c137948b1f68d2705dfb83d5484f` |

Both files of a section are needed: the `.vsi` names the image and its calibration, and the `.ets` holds the pixels.
Download them together and keep the names; a reader finds the `.ets` from the `.vsi`'s name. The first file reviewed
in [`../docs/DATA-REVIEW.md`](../docs/DATA-REVIEW.md), section `11-2_current_3666`, is no longer in the root.
