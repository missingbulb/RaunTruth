# The lab's Fiji/ImageJ protocol (translated from the Hebrew Google Doc in the study's Drive root)

The lab's current manual route. It is **2D**: each channel is max-projected first, so the protocol itself
warns that IgG off the vessel mask in the projection is not proven extravascular in 3D, and suggests the
names *vessel-associated* / *non-vessel-associated IgG*. The owner's specification ([`BRIEF.md`](BRIEF.md))
replaces this with a 3D analysis; the algorithm keeps the protocol's steps as its 2D baseline (`mip`
version) so the two can be compared on the same stack.

| # | Step | Fiji | Parameters |
|---|---|---|---|
| 1 | Flatten | Split Channels; Z Project → Max Intensity on CD31 and IgG; save `CD31_MAX`, `IgG_MAX` at the original bit depth | same z-range and processing for every sample |
| 2 | CD31 mask | Duplicate; Threshold set **by eye** to mark vessels and avoid background; Apply (vessels 255) | manual, per image |
| 3 | Clean | Analyze Particles, Show Masks, Exclude-on-edges **off** | size **2–∞ µm²**, circularity 0–1, the same for every sample; check no capillary was deleted |
| 4 | Vessel mask | Fill Holes on the clean mask → `Vessel_Mask` (lumens) | check which holes filled; keep `CD31_Mask_clean` for CD31 area and `Vessel_Mask` for IgG |
| 5 | CD31 area | Measure Area, Area Fraction, Limit to Threshold over the tissue ROI | the "92.1% coverage" error came from measuring background (inverted LUT): threshold 255–255 on the vessels |
| 6 | IgG mask | Threshold IgG_MAX, Apply → `IgG_Mask` | threshold from proper controls, checked across all samples; never measure intensity on a mask |
| 7 | Extravascular mask | Invert `Vessel_Mask`, limited to the tissue ROI | |
| 8 | Split IgG | Image Calculator AND: IgG_Mask ∧ Vessel_Mask → `Vascular_IgG`; IgG_Mask ∧ Extravascular_Mask → `Extravascular_IgG` | 8-bit binary 0/255 |
| 9 | IgG-positive area | Analyze Particles on each, Summarize | size 0–∞; % = positive area / region area |
| 10 | IgG intensity | Area, Mean, Integrated Density on the raw 16-bit `IgG_MAX` inside each mask's selection | includes sub-threshold pixels; measure a background and correct uniformly |
| 11 | Table | tissue ROI area (the whole image, constant), CD31 area and %, vessel mask area, and per compartment IgG-positive area, %, mean, integrated density | µm², %, AU, AU·µm² |

QC before all animals: one z-range, one threshold rule, cleaning removes no real vessel, Fill Holes fills
only lumens, masks verified 0/255, the same anatomical ROI (here the whole field), no saturation in the
intensity measurement, results per image and per mouse; images of one mouse are pooled to the mouse
before WT vs Het.
