# ImageJ image properties: what each one means, and what a study can take from it

Every property ImageJ keeps in a TIFF it saves, what it means, when it is missing, and how far it can be
trusted when a study is set up. How the bytes are laid out is in [tiff-format](../tiff-format/README.md) §2;
this page is about meaning.

Researched 2026-12-29 from ImageJ's source (1.54v) and Bio-Formats' source. **Ran** marks behaviour checked by
saving files with ImageJ 1.54p, the version our users' files name. **Our files** marks what the headers of all
135 TIFFs in our three TIFF studies say (BBB 50 stacks, Vascular 30 stacks, NoR 55 flat images; the first 4 MB of each).

## Key insights

- ImageJ never writes a z-step of exactly 1, so "1 µm" and "nobody set it" look the same in the file.
- None of our 80 stacks states a z-step; the owner says it is 1 µm in both studies, which fits that rule.
- A z-step equal to the pixel size is suspect: ImageJ's Set Scale fills it in by itself.
- Our page loses the pixel size and the z-step when the unit was typed as "um" in ImageJ.
- Pixel size is dependable: present in µm, and one value per study, in all 135 files.
- No property names a stain. In our files the only hint is the series name the lab typed at the microscope.
- The hidden Info text can hold the original folder path, people's names included.

## 1. What Study Setup could fill in

| Study fact | Property | Trust | What to do |
|---|---|---|---|
| Pixel size | `XResolution`, `YResolution` with `unit` | High when the unit is a length | Fill in; flag images that differ from the rest |
| Z-step | `spacing` with `zunit`, else `unit` | See §2 | Fill in or ask, by the table in §2 |
| 2D or 3D, slices, channels, time points | `slices`, `channels`, `frames` | High | Fill in; flag images that differ |
| Series name (often stain, animal, region) | slice `Labels`, after ` - ` | Free text the lab typed | Offer as suggested channel names and tags, for a person to confirm |
| Channel count at the microscope | `Labels`, `c:1/4` | High when present | If it exceeds `channels`, say a channel was removed |
| Channel display colours | `LUTs` | Display only | Starting colours, never identity |
| Black and white points | `Ranges` (all channels), `min`/`max` (one) | Display only | Starting contrast, never the data's range |
| Original file and series list | `Info`, `Location =` | High when present | Group images by source file; treat as private (§5) |
| Existing hand marks | `ROI`, `Overlays` | A person drew them, purpose unknown | Tell the owner they exist |
| Time between frames | `finterval` with `tunit` | High when present | Fill in for a time series |

Reading them is cheap. In our files everything here sits before the pixels, which start at byte 38,904 at the
latest, so the first 64 KB of each image is enough. This is not guaranteed: long `Info` text or many overlays push
the pixels further, and the pixel offset (tag 273) says how far to read.

## 2. The z-step

ImageJ calls it *voxel depth* and stores it as `spacing`. The writer's condition is
`if (fi.pixelDepth!=1.0)`, inside a block for files of more than one image
([FileSaver](https://github.com/imagej/ImageJ/blob/master/ij/io/FileSaver.java)). The default depth is also 1.0. So:

| What the file says | What it can mean | Suggested handling |
|---|---|---|
| `spacing=0.5`, `unit=micron` | The step is 0.5 µm | Use it |
| No `spacing`, stack, unit in µm | Exactly 1 µm, **or** never set | Suggest 1 µm and ask |
| `spacing` equal to the pixel size | Truly cubic voxels, **or** Set Scale filled it in | Ask |
| No `spacing`, no unit | Unknown | Ask |
| `spacing` negative | Same size; ImageJ drops the sign when it reads | Use the absolute value |
| `spacing=0.0` | Not a usable step | Ask |
| One image (a projection or a flat image) | Never stored | Not applicable |

**Ran:** a stack with depth 1 µm saved no `spacing`; depth 0.5 saved `spacing=0.5`.

**What ImageJ commands do to it:**

| Command | Effect on the z-step | Evidence |
|---|---|---|
| Analyze › Set Scale | If the depth is still 1, it becomes the **pixel size**, so the file gains a false `spacing` | **Ran**: scale 5 px/µm gave `spacing=0.2`; [ScaleDialog](https://github.com/imagej/ImageJ/blob/master/ij/plugin/filter/ScaleDialog.java) |
| Make Substack (slices 2, 4, 6) | **Unchanged**, though the slices are now twice as far apart | **Ran**; [SubstackMaker](https://github.com/imagej/ImageJ/blob/master/ij/plugin/SubstackMaker.java) |
| Stacks › Tools › Reduce | Multiplied by the factor, correctly | Source: [StackReducer](https://github.com/imagej/ImageJ/blob/master/ij/plugin/StackReducer.java) |
| Image › Adjust › Size, depth changed | Scaled, correctly | Source: [Resizer](https://github.com/imagej/ImageJ/blob/master/ij/plugin/Resizer.java) |
| Split Channels, Duplicate | Kept | **Ran** |
| Z Project | Gone, the result being one image | **Ran** |
| Import › Image Sequence | If the depth is 1 and the pixels are calibrated, it becomes the pixel size | Source: [FolderOpener](https://github.com/imagej/ImageJ/blob/master/ij/plugin/FolderOpener.java) |

After Make Substack the slice labels still carry their old numbers when the import wrote them (`z:2/30`, `z:4/30`),
so gaps between the labels' z numbers can reveal the skipped slices. That follows from the labels' form; it was not run.

**Our files.** All 80 stacks have `unit=micron` and no `spacing`. They came from 3i SlideBook through Bio-Formats,
whose importer sets the depth whenever the source gives one
([Calibrator](https://github.com/ome/bioformats/blob/develop/components/bio-formats-plugins/src/loci/plugins/in/Calibrator.java)).
Both of 3i's own SlideBook readers do give one: the older takes the distance between the first two planes
([SlideBook6Reader, 5.1.8](https://github.com/ome/bioformats/blob/v5.1.8/components/formats-gpl/src/loci/formats/in/SlideBook6Reader.java)),
the newer the recorded interplane spacing
([SlideBook7Reader](https://github.com/ome/bioformats/blob/develop/components/formats-bsd/src/loci/formats/in/SlideBook7Reader.java)).
The owner separately gave 1 µm for both studies. A real step of exactly 1 µm explains all of this, but the files alone
cannot prove it: a reader that found no step leaves the same trace.

## 3. The text header (`ImageDescription`), key by key

From [`FileSaver.getDescriptionString`](https://github.com/imagej/ImageJ/blob/master/ij/io/FileSaver.java) and
[`FileOpener`](https://github.com/imagej/ImageJ/blob/master/ij/io/FileOpener.java).

| Key | Meaning | If missing | Our files |
|---|---|---|---|
| `ImageJ` | Version that last saved the file, not the one that acquired it | Not an ImageJ TIFF | `1.54p` in all |
| `images` | Planes in the file: channels × slices × frames | 1 | in all |
| `channels` | Number of channels | 1 | 2 or 3 |
| `slices` | Number of z slices | 1 | the 80 stacks |
| `frames` | Number of time points | 1 | none |
| `hyperstack` | Open with separate channel, slice and frame sliders | Plain stack | the 80 stacks |
| `mode` | How channels were last shown: `composite`, `color`, `grayscale` | One channel | all three occur |
| `unit` | Length unit of the pixel size and, without `zunit`, of `spacing` | **Not calibrated**: ignore the resolution | `micron` in all |
| `yunit`, `zunit` | Unit of y or z, when it differs from `unit` | Same as `unit` | none |
| `spacing` | Z-step (§2) | 1, or unknown | none |
| `finterval` | Time between frames, in `tunit` | Not set | none |
| `tunit` | Time unit | `sec` | none |
| `fps` | Playback speed of the animation, **not** the acquisition rate | Not set | none |
| `loop` | Whether the animation plays back and forth | One image | `false` in all |
| `min`, `max` | Black and white points of the channel on screen when saved | 8-bit at 0–255, or RGB | in all |
| `cf`, `c0`…`c4` | Function turning stored pixel values into real ones, and its coefficients | Values are as stored | none |
| `vunit` | Unit of those real values, e.g. optical density | `Gray Value` | none |
| `zeroclip` | Negative calibrated values are shown as 0 | No | none |
| `xorigin`, `yorigin`, `zorigin` | Where the coordinate origin is, in pixels | 0 | none |
| `inverty` | Y counts upwards from the bottom | No | none |
| `info` | A short note of up to 64 characters attached to the calibration; not the `Info` text of §4 | None | none |
| `name` | Image title; written only when the TIFF is made for a zip | None | none |
| `8bitcolor` | An 8-bit image with a colour table | No | none |

Three of these change numbers, not just display:

- **`cf` with `c0=-32768`, `c1=1`** marks signed 16-bit data stored shifted by 32,768. Bio-Formats sets this for signed
  images ([Calibrator](https://github.com/ome/bioformats/blob/develop/components/bio-formats-plugins/src/loci/plugins/in/Calibrator.java)).
  Intensities read without it are off by 32,768.
- **`unit`.** Typing `um` in ImageJ stores `\u00B5m`, six plain characters for µ, because ImageJ turns `um` into `µm`
  ([Calibration](https://github.com/imagej/ImageJ/blob/master/ij/measure/Calibration.java)) and escapes it on saving.
  Bio-Formats writes `micron`. **Ran.** Other lengths (`nm`, `mm`, `cm`, `inch`) are valid and need converting.
- **`XResolution`** is pixels per unit, so the pixel size is 1 ÷ it, e.g. 5.727272 → 0.1746 µm.

## 4. The hidden block (`IJMetadata`), entry by entry

Read by [TiffDecoder](https://github.com/imagej/ImageJ/blob/master/ij/io/TiffDecoder.java).

| Entry | Meaning | Our files |
|---|---|---|
| `Info` | Free text shown by Image › Show Info. After a Bio-Formats import it is the source file's own metadata ([ImagePlusReader](https://github.com/ome/bioformats/blob/develop/components/bio-formats-plugins/src/loci/plugins/in/ImagePlusReader.java)) | all 80 stacks, 1 of 55 flat images |
| `Labels` | One line per plane. Bio-Formats' default pattern is channel, z, time, then the series name ([LociPrefs](https://github.com/ome/bioformats/blob/develop/components/bio-formats-plugins/src/loci/plugins/util/LociPrefs.java)): `c:1/3 z:1/30 - CD312_488_IGG_555_194-4_1A` | in all |
| `Ranges` | Black and white point of every channel | in all |
| `LUTs` | 256-step display colours of every channel; not written in `grayscale` mode ([CompositeImage](https://github.com/imagej/ImageJ/blob/master/ij/CompositeImage.java)) | 59 files |
| `ROI` | The selection active when saved | 1 flat image |
| `Overlays` | Shapes drawn over the image, also the ROI Manager's "Show All" list | 2 flat images, 9 and 8 shapes |
| `Properties` | Key and value pairs set by plugins and macros | 1 flat image, `CurrentLUT = red` |
| `Plot` | A plot's data, when the image is a plot | none |

**What `Info` holds depends on the microscope's format.** From SlideBook, in our files, it is only each series' sizes,
bit depth and name, plus `Location = ` the original path. It has no objective, exposure, laser or z-step, although 3i's
reader passes the magnification, exposure times and stage positions to OME-XML. That OME-XML goes to ImageJ's
in-memory description, and ImageJ writes its own description on saving, so it is lost. It lists several of the source's
series, not only the saved one, so read a series' lines by its name.

**What ImageJ steps leave behind.** Duplicate and Make Substack keep `Info`; Split Channels and Z Project drop it
(**Ran**). That fits our files: the stacks have it, and 54 of 55 flat images do not.

**A removed channel shows.** In 17 of the 55 NoR images the labels say `c:1/4` while the file holds 3 channels, so one
channel was taken out before saving.

## 5. What it means for the page

- **Bug, confirmed.** A file saved by ImageJ 1.54p with the unit typed as `um` opens in our page with no pixel size and
  no z-step, as the page knows `micron`, `um` and `µm` but not `\u00B5m`. tifffile writes the same escaped form when
  given `µm`. `microns`, `micrometer`, `nm` and `mm` are lost as well.
- **`zunit` is ignored.** With `unit=micron`, `zunit=nm`, `spacing=500`, the page reads a 500 µm step.
- **A missing z-step is unexplained.** The page could say that the file either means exactly 1 µm or has no step, and
  offer 1 µm for the owner to confirm. A suggestion a person accepts keeps the record of who set it.
- **Consistency is worth more than any single value.** Across a study's images, one with another pixel size, channel
  count or z-step is likely a wrong objective or a bad export, and is cheap to spot from the headers.
- **Privacy.** `Location` can carry a drive, a folder and a person's name. Our files show paths of that kind. It
  travels with every shared copy of the TIFF. Show it only to the study's own members, and never copy it to a study
  file or a public page unasked.

## 6. If the lab wants more than this

The z-step's ambiguity, the channel names and the objective are all solved at export: OME-TIFF states each one
explicitly ([tiff-format](../tiff-format/README.md) §3, §5). Within ImageJ, the lab can check Image › Properties before
saving. A true 1 µm step cannot be made explicit in an ImageJ TIFF.

---

## Sources

- [ImageJ FileSaver](https://github.com/imagej/ImageJ/blob/master/ij/io/FileSaver.java)
- [ImageJ FileOpener](https://github.com/imagej/ImageJ/blob/master/ij/io/FileOpener.java)
- [ImageJ TiffDecoder](https://github.com/imagej/ImageJ/blob/master/ij/io/TiffDecoder.java)
- [ImageJ Calibration](https://github.com/imagej/ImageJ/blob/master/ij/measure/Calibration.java)
- [ImageJ CompositeImage](https://github.com/imagej/ImageJ/blob/master/ij/CompositeImage.java)
- [ImageJ ScaleDialog](https://github.com/imagej/ImageJ/blob/master/ij/plugin/filter/ScaleDialog.java)
- [ImageJ SubstackMaker](https://github.com/imagej/ImageJ/blob/master/ij/plugin/SubstackMaker.java)
- [ImageJ StackReducer](https://github.com/imagej/ImageJ/blob/master/ij/plugin/StackReducer.java)
- [ImageJ Resizer](https://github.com/imagej/ImageJ/blob/master/ij/plugin/Resizer.java)
- [ImageJ FolderOpener](https://github.com/imagej/ImageJ/blob/master/ij/plugin/FolderOpener.java)
- [Bio-Formats Calibrator](https://github.com/ome/bioformats/blob/develop/components/bio-formats-plugins/src/loci/plugins/in/Calibrator.java)
- [Bio-Formats ImagePlusReader](https://github.com/ome/bioformats/blob/develop/components/bio-formats-plugins/src/loci/plugins/in/ImagePlusReader.java)
- [Bio-Formats LociPrefs](https://github.com/ome/bioformats/blob/develop/components/bio-formats-plugins/src/loci/plugins/util/LociPrefs.java)
- [Bio-Formats SlideBook6Reader, 5.1.8](https://github.com/ome/bioformats/blob/v5.1.8/components/formats-gpl/src/loci/formats/in/SlideBook6Reader.java)
- [Bio-Formats SlideBook7Reader](https://github.com/ome/bioformats/blob/develop/components/formats-bsd/src/loci/formats/in/SlideBook7Reader.java)
- [ImageJ 1.54p on Maven Central](https://repo1.maven.org/maven2/net/imagej/ij/), the build that was run

## Growth log

- **2026-12-29** — page created at the owner's request. Properties read from ImageJ's and Bio-Formats' source; the
  z-step, unit and `Info` behaviours run in ImageJ 1.54p; the headers of the 135 TIFFs of three studies read.

## Open questions

- Which SlideBook reader made our files, and did it hand over a step of 1 µm? One look at Image › Properties right after
  importing the `.sld`, or an OME-TIFF export of one stack, would settle it.
- What does `Info` hold after importing Zeiss, Nikon, Leica and Olympus files? Those readers may record the objective,
  exposure and z-step there; only SlideBook's was seen.
- Do other labs' ImageJ files look like ours? All 135 come from one lab's microscope and one ImageJ version.
- Do Fiji plugins that save TIFFs by other routes (Bio-Formats Exporter, SCIFIO) keep the same properties?
