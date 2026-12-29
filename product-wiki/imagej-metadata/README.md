# ImageJ image properties: what each one means, and what a study can take from it

Every property ImageJ keeps in a TIFF it saves, what it means, when it is missing, and how far it can be
trusted when a study is set up. How the bytes are laid out is in [tiff-format](../tiff-format/README.md) §2;
this page is about meaning.

Researched 2026-12-29 from the official documentation (ImageJ's User Guide, macro and API references; the
Bio-Formats manual), then from the source of ImageJ (1.54v) and Bio-Formats, since the documentation says what a
property is but rarely when it is written or lost (§6). **Ran** marks behaviour checked by
saving files with ImageJ 1.54p, the version our users' files name. **Our files** marks what the headers of all
135 TIFFs in our three TIFF studies say (50 and 30 stacks, 55 flat images; the first 4 MB of each).

## Key insights

- ImageJ never writes a z-step of exactly 1, so "1 µm" and "nobody set it" look the same in the file.
- None of our 80 stacks states a z-step; the owner says it is 1 µm in both studies, which fits that rule.
- A z-step equal to the pixel size is suspect: ImageJ's Set Scale fills it in by itself.
- Our page loses the pixel size and the z-step when the unit was typed as "um" in ImageJ.
- ImageJ's "Global" box overwrites the true pixel size and z-step of every image opened after it.
- Bio-Formats can write channel names into the file, but its default setting leaves them out.
- The hidden Info text can hold the original folder path, people's names included.

## 1. What Study Setup could fill in

| Study fact | Property | Trust | What to do |
|---|---|---|---|
| Pixel size | `XResolution`, `YResolution` with `unit` | Good when the unit is a length; Global can falsify it (§3) | Fill in; flag images that differ from the rest, and show it beside the objective in the name (`x20`) |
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

The User Guide's section on global settings lists Set Scale as setting "pixel width and height" only
([§24](https://imagej.net/ij/docs/guide/146-30.html)). The run above shows that it changes the voxel depth too. No
official page found says that a depth of 1 is left out of the file.

**Our files.** All 80 stacks have `unit=micron` and no `spacing`. They came from 3i SlideBook through Bio-Formats,
whose importer sets the depth whenever the source gives one
([Calibrator](
  https://github.com/ome/bioformats/blob/develop/components/bio-formats-plugins/src/loci/plugins/in/Calibrator.java)).
Both of 3i's own SlideBook readers do give one: the older takes the distance between the first two planes
([SlideBook6Reader, 5.1.8](
  https://github.com/ome/bioformats/blob/v5.1.8/components/formats-gpl/src/loci/formats/in/SlideBook6Reader.java)),
the newer the recorded interplane spacing
([SlideBook7Reader](
  https://github.com/ome/bioformats/blob/develop/components/formats-bsd/src/loci/formats/in/SlideBook7Reader.java)).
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
  images ([Calibrator](
  https://github.com/ome/bioformats/blob/develop/components/bio-formats-plugins/src/loci/plugins/in/Calibrator.java)).
  Intensities read without it are off by 32,768.
- **`unit`.** Typing `um` in ImageJ stores `\u00B5m`, six plain characters for µ, because ImageJ turns `um` into `µm`
  ([Calibration](https://github.com/imagej/ImageJ/blob/master/ij/measure/Calibration.java)) and escapes it on saving.
  Bio-Formats writes `micron`. **Ran.** Other lengths (`nm`, `mm`, `cm`, `inch`) are valid and need converting.
- **`XResolution`** is pixels per unit, so the pixel size is 1 ÷ it, e.g. 5.727272 → 0.1746 µm.

**Global calibration.** The Properties, Set Scale and Calibrate dialogs have a Global box: its settings are "applied to
all images opened during the current session instead of just the active image", and ImageJ shows `(G)` in the titles and
warns when an image's own calibration conflicts ([User Guide §24](https://imagej.net/ij/docs/guide/146-30.html)).
ImageJ's own calibration tutorial tells people to turn it on
([Spatial Calibration](https://imagej.net/imaging/spatial-calibration)). **Ran:** with Global on at 0.2 µm, an image
whose own scale was 0.55 µm with a 0.5 µm step was saved as 0.2 µm with a 0.2 µm step, and nothing in the file
says so.
All the images saved in such a session agree with each other, so comparing images does not catch it. Comparing the pixel
size with the objective does. Our files show no sign of it: the 30 at 0.55 µm all carry `x20` in their series name, and
0.55 and 0.1746 µm are what one 11 µm camera pixel gives behind a 20× and a 63× objective. The camera is
inferred from that fit; no file states it.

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

**Channel names can be had, by one setting.** Bio-Formats builds each label from a pattern the user can change, under
Plugins › Bio-Formats › Bio-Formats Plugins Configuration, General. `%w` is the channel name and `%A` the
acquisition time ([options](https://bio-formats.readthedocs.io/en/stable/users/imagej/options.html)).
The default pattern in the source is `%c%z%t- %n`, without either, which is what our files carry. With `%w` added, a lab's later exports would name
their channels, as far as the microscope's file does. Not run on a SlideBook file.

**What `Info` holds depends on the microscope's format.** From SlideBook, in our files, it is only each series' sizes,
bit depth and name, plus `Location = ` the original path. It has no objective, exposure, laser or z-step, although 3i's
reader passes the magnification, exposure times and stage positions to OME-XML. That OME-XML goes to ImageJ's
in-memory description, and ImageJ writes its own description on saving, so it is lost. It lists several of the source's
series, not only the saved one, so read a series' lines by its name.

**What ImageJ steps leave behind.** Duplicate and Make Substack keep `Info`; Split Channels and Z Project drop it
(**Ran**). That fits our files: the stacks have it, and 54 of 55 flat images do not.

**A removed channel shows.** In 17 of the 55 flat images the labels say `c:1/4` while the file holds 3 channels, so one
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

## 6. What the official documentation says

| Property | Official wording | Where |
|---|---|---|
| What a TIFF keeps | "the only format that saves spatial and density calibration"; selections and overlays too | User Guide §26.10 |
| Unit and pixel size | Unit of Length describes "the measuring unit of Pixel Width, Pixel Height and Voxel Depth" | User Guide §28.4 |
| Units it converts | `nm`, `μm` (or `um`, `micron`), `mm`, `cm`, `meter`, `km`, `inch` | User Guide §28.4 |
| `um` | "A "um" unit will be converted to "µm"" | Macro reference, `setVoxelSize` |
| Voxel depth of a flat image | "ignored if the current image is not a stack" | Macro reference, `setVoxelSize` |
| `finterval` | Seconds between frames, "reciprocal of the frame rate"; in `sec` it also sets the playback speed | User Guide §28.4 |
| Origin | "the reference point 0, 0 (always in pixels)" | User Guide §28.4 |
| `inverty` | The origin is "the lower left corner of the image window instead of the upper left" | User Guide §30.7 |
| `min`, `max` | "the two values displayed" in Brightness/Contrast, shown as Display range | User Guide §28.1 |
| `Info` | "DICOM tags or Bio-Formats" metadata, "saved as part of the TIFF header" | Macro reference |
| `Labels` | "saved as part of the TIFF header"; the first 60 characters show above the image | Macro reference |
| `Properties` | A key and value list, "persistent when the image is saved in TIFF format" | Macro reference |
| `info` | "Plugin writers can use this string to store information about the image" | API, `Calibration` |
| Save As TIFF | Does "not use Bio-Formats", so it gives "an ImageJ-specific TIFF" | Bio-Formats, ImageJ overview |

Pages: User Guide [§26](
  https://imagej.net/ij/docs/guide/146-26.html), [§28](https://imagej.net/ij/docs/guide/146-28.html),
[§30](https://imagej.net/ij/docs/guide/146-30.html);
[macro reference](https://imagej.net/ij/developer/macro/functions.html);
[API](https://imagej.net/ij/developer/api/ij/ij/measure/Calibration.html);
[Bio-Formats overview](https://bio-formats.readthedocs.io/en/stable/users/imagej/index.html).
The User Guide covers version 1.46r, of 2012, and is still the current one on the site.

**What the documentation does not say**, and so rests here on source and runs alone: the header's key names, that a
z-step of 1 is not written, what each command does to the z-step, that Set Scale changes it, the `\u00B5m` form in the
file, and which commands drop `Info`. ImageJ's [TIFF page](https://imagej.net/formats/tiff) covers only opening files.

## 7. If the lab wants more than this

The z-step's ambiguity, the channel names and the objective are all solved at export: OME-TIFF has a field for each
([tiff-format](../tiff-format/README.md) §3, §5), saved through Plugins › Bio-Formats › Bio-Formats Exporter. For
SlideBook the fields its reader can fill include the z size, channel name and objective magnification
([metadata table](https://bio-formats.readthedocs.io/en/stable/metadata/SlidebookReader.html)). Within ImageJ, the lab
can check Image › Properties before saving. A true 1 µm step cannot be made explicit in an ImageJ TIFF.

---

## Sources

- [ImageJ User Guide §26, File](https://imagej.net/ij/docs/guide/146-26.html)
- [ImageJ User Guide §28, Image](https://imagej.net/ij/docs/guide/146-28.html)
- [ImageJ User Guide §30, Analyze, and §24, Global Calibrations](https://imagej.net/ij/docs/guide/146-30.html)
- [ImageJ macro functions](https://imagej.net/ij/developer/macro/functions.html)
- [ImageJ API, Calibration](https://imagej.net/ij/developer/api/ij/ij/measure/Calibration.html)
- [ImageJ, TIFF](https://imagej.net/formats/tiff)
- [ImageJ, Spatial Calibration](https://imagej.net/imaging/spatial-calibration)
- [Bio-Formats, ImageJ overview](https://bio-formats.readthedocs.io/en/stable/users/imagej/index.html)
- [Bio-Formats, plugin options](https://bio-formats.readthedocs.io/en/stable/users/imagej/options.html)
- [Bio-Formats, SlideBook metadata](https://bio-formats.readthedocs.io/en/stable/metadata/SlidebookReader.html)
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
- [Bio-Formats Calibrator](
  https://github.com/ome/bioformats/blob/develop/components/bio-formats-plugins/src/loci/plugins/in/Calibrator.java)
- [Bio-Formats ImagePlusReader](
  https://github.com/ome/bioformats/blob/develop/components/bio-formats-plugins/src/loci/plugins/in/ImagePlusReader.java)
- [Bio-Formats LociPrefs](
  https://github.com/ome/bioformats/blob/develop/components/bio-formats-plugins/src/loci/plugins/util/LociPrefs.java)
- [Bio-Formats SlideBook6Reader, 5.1.8](
  https://github.com/ome/bioformats/blob/v5.1.8/components/formats-gpl/src/loci/formats/in/SlideBook6Reader.java)
- [Bio-Formats SlideBook7Reader](
  https://github.com/ome/bioformats/blob/develop/components/formats-bsd/src/loci/formats/in/SlideBook7Reader.java)
- [ImageJ 1.54p on Maven Central](https://repo1.maven.org/maven2/net/imagej/ij/), the build that was run

## Growth log

- **2026-12-29** — page created at the owner's request. Properties read from ImageJ's and Bio-Formats' source; the
  z-step, unit and `Info` behaviours run in ImageJ 1.54p; the headers of the 135 TIFFs of three studies read.
- **2026-12-29** — the official documentation read at the owner's request, and every property set against it (§6).
  Added: global calibration, run, and the label pattern that records channel names. Corrected: the header called the
  pixel size dependable, which global calibration can break without a trace.

## Open questions

- Which SlideBook reader made our files, and did it hand over a step of 1 µm? One look at Image › Properties
  right after importing the `.sld`, or an OME-TIFF export of one stack, would settle it.
- What does `Info` hold after importing Zeiss, Nikon, Leica and Olympus files? Those readers may record the objective,
  exposure and z-step there; only SlideBook's was seen.
- Do other labs' ImageJ files look like ours? All 135 come from one lab's microscope and one ImageJ version.
- Do Fiji plugins that save TIFFs by other routes (Bio-Formats Exporter, SCIFIO) keep the same properties?
