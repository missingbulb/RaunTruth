// What an OME-TIFF's XML says that the page shows up front (req/shell/image/file-info): the size of a pixel and the
// step between slices, and the microscope, the objective and the date.
"use strict";
import { headerUnits } from "./length_units.js";
import { attr, named, xmlTree } from "./text_fields.js";

/**
 * @param {string} desc the file's description
 * @returns {{ um: number | null, umY: number | null, spacing: number | null, scope: string, lens: string, date: string } | null} null for no OME
 */
export function omeSays(desc) {
  if (!desc.includes("<OME") && !desc.includes(":OME")) return null;
  const tree = xmlTree(desc.replace(/<(\/?)\w+:(?=[A-Z])/g, "<$1")), px = named(tree, "Pixels")[0], scope = named(tree, "Microscope")[0], lens = named(tree, "Objective")[0];
  const size = (/** @type {string} */ d) => {
    const one = headerUnits({ unit: attr(px, `PhysicalSize${d}Unit`) || "µm" }).across, n = Number(attr(px, `PhysicalSize${d}`));
    return one && n > 0 ? n * one : null;
  };
  const times = attr(lens, "NominalMagnification"), aperture = attr(lens, "LensNA");
  return { um: size("X"), umY: size("Y"), spacing: size("Z"), scope: [attr(scope, "Manufacturer"), attr(scope, "Model")].filter(Boolean).join(" "),
    lens: [attr(lens, "Model"), times && `${times}×`, aperture && `NA ${aperture}`].filter(Boolean).join(", "), date: named(tree, "AcquisitionDate")[0]?.text.trim() || "" };
}
