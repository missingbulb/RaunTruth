// The lengths an ImageJ header gives, in µm: which units are lengths, however they are spelled, and what each is worth.
"use strict";

/** @type {Record<string, number>} */
const MICRONS_IN = {
  "µm": 1, um: 1, micron: 1, microns: 1, micrometer: 1, micrometers: 1, micrometre: 1, micrometres: 1,
  nm: 1e-3, nanometer: 1e-3, nanometers: 1e-3, nanometre: 1e-3, nanometres: 1e-3,
  mm: 1e3, millimeter: 1e3, millimeters: 1e3, millimetre: 1e3, millimetres: 1e3,
  cm: 1e4, centimeter: 1e4, centimeters: 1e4, centimetre: 1e4, centimetres: 1e4,
  m: 1e6, meter: 1e6, meters: 1e6, metre: 1e6, metres: 1e6,
  inch: 25400, inches: 25400,
};

// a header's text with its \uXXXX escapes, as ImageJ keeps any letter past ASCII, as the letters they stand for
export const unescaped = (/** @type {string} */ text) => text.replace(/\\u([0-9a-f]{4})/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)));

// the µm in one of a unit; null for one that is no length
/** @param {string | undefined} unit */
function micronsIn(unit) {
  // µ comes as the micro sign or the Greek mu, and as Âµ where UTF-8 was read a byte at a time
  const said = (unit || "").trim().toLowerCase().replace("\u03bc", "\u00b5").replace("\u00e2\u00b5", "\u00b5");
  return Object.hasOwn(MICRONS_IN, said) ? MICRONS_IN[said] : null;
}

// the µm in one of the units a header measures in: across a pixel, down it, and between slices, the last two in
// the first's unit unless the header names their own
/** @param {Record<string, string>} ij the header's fields, unescaped */
export const headerUnits = (ij) => ({ across: micronsIn(ij.unit), down: micronsIn(ij.yunit || ij.unit), deep: micronsIn(ij.zunit || ij.unit) });
