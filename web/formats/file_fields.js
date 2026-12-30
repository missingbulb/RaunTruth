// What an image file says about itself, read from its own bytes with no decoding of its pixels
// (req/shell/image/file-info): a TIFF's tags, page by page, with ImageJ's, OME's and the microscopes' own blocks, a photo's EXIF,
// XMP and captions, a HEIC's container, a PNG's chunks, a WebP's and a BMP's header. Each field is [label, text]; a binary blob (a maker note, a profile's bytes) is named, with BLOB for
// its text, and a list of more than MOST values with how many it holds.
"use strict";
import { unescaped } from "./length_units.js";
import { short, textFields, xmlFields } from "./text_fields.js";
import { ifdAt, readIJ } from "./tiff_file.js";
/** @import { Ifd, ImageJMeta, Rational, TagValue } from "./tiff_file.js" */

const MOST = 16;
// what stands for a value that is bytes
export const BLOB = "base64…";

// {format, fields, facts: {camera?, taken?, bits?}}
/**
 * @typedef {[label: string, text: string]} Field
 * @typedef {{ camera?: string, taken?: string, bits?: number }} PhotoFacts
 * @typedef {"tiff" | "heic" | "jpeg" | "png" | "webp" | "bmp" | "image"} FileFormat
 * @typedef {{ format: FileFormat, fields: Field[], facts: PhotoFacts }} FileFields
 * @typedef {{ fields?: Field[], facts?: PhotoFacts }} FormatFields
 * @typedef {{ type: string, at: number, end: number }} Box
 */
/**
 * @param {Uint8Array} b
 * @returns {Promise<FileFields>}
 */
export async function fileFields(b) {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength), four = (/** @type {number} */ at) => String.fromCharCode(...b.subarray(at, at + 4));
  /** @type {FileFields} */
  const out = { format: "image", fields: [], facts: {} };
  try {
    if ((b[0] === 0x49 && b[1] === 0x49) || (b[0] === 0x4d && b[1] === 0x4d)) Object.assign(out, { format: "tiff" }, tiff(b, v));
    else if (b[0] === 0xff && b[1] === 0xd8) Object.assign(out, { format: "jpeg" }, jpeg(b, v));
    else if (b[0] === 0x89 && four(1) === "PNG\r") Object.assign(out, { format: "png" }, await png(b, v));
    else if (four(4) === "ftyp") Object.assign(out, { format: "heic" }, heif(b, v));
    else if (four(0) === "RIFF" && four(8) === "WEBP") Object.assign(out, { format: "webp" }, webp(b, v));
    else if (b[0] === 0x42 && b[1] === 0x4d) Object.assign(out, { format: "bmp" }, bmp(v));
  } catch (e) { console.warn("the file's details could not all be read:", e); }
  return out;
}

// ---------- EXIF and TIFF tags ----------
/** @type {Record<number, string>} */
const TAGS = {
  0x00fe: "NewSubfileType", 0x0100: "ImageWidth", 0x0101: "ImageLength", 0x0102: "BitsPerSample", 0x0103: "Compression",
  0x0106: "PhotometricInterpretation", 0x010d: "DocumentName", 0x010e: "ImageDescription", 0x010f: "Make", 0x0110: "Model",
  0x0112: "Orientation", 0x0115: "SamplesPerPixel", 0x0116: "RowsPerStrip", 0x011a: "XResolution", 0x011b: "YResolution",
  0x011c: "PlanarConfiguration", 0x0128: "ResolutionUnit", 0x0131: "Software", 0x0132: "DateTime", 0x013b: "Artist",
  0x013c: "HostComputer", 0x013d: "Predictor", 0x0142: "TileWidth", 0x0143: "TileLength", 0x0152: "ExtraSamples",
  0x0153: "SampleFormat", 0x0213: "YCbCrPositioning", 0x0211: "YCbCrCoefficients", 0x0212: "YCbCrSubSampling",
  0x013e: "WhitePoint", 0x013f: "PrimaryChromaticities", 0x0214: "ReferenceBlackWhite", 0x8298: "Copyright",
  0x829a: "ExposureTime", 0x829d: "FNumber", 0x8822: "ExposureProgram", 0x8824: "SpectralSensitivity", 0x8827: "ISOSpeedRatings",
  0x8830: "SensitivityType", 0x8832: "RecommendedExposureIndex", 0x9000: "ExifVersion", 0x9003: "DateTimeOriginal",
  0x9004: "DateTimeDigitized", 0x9010: "OffsetTime", 0x9011: "OffsetTimeOriginal", 0x9012: "OffsetTimeDigitized",
  0x9101: "ComponentsConfiguration", 0x9102: "CompressedBitsPerPixel", 0x9201: "ShutterSpeedValue", 0x9202: "ApertureValue",
  0x9203: "BrightnessValue", 0x9204: "ExposureBiasValue", 0x9205: "MaxApertureValue", 0x9206: "SubjectDistance",
  0x9207: "MeteringMode", 0x9208: "LightSource", 0x9209: "Flash", 0x920a: "FocalLength", 0x9214: "SubjectArea",
  0x9286: "UserComment", 0x9290: "SubsecTime", 0x9291: "SubsecTimeOriginal", 0x9292: "SubsecTimeDigitized",
  0xa000: "FlashpixVersion", 0xa001: "ColorSpace", 0xa002: "PixelXDimension", 0xa003: "PixelYDimension",
  0xa20e: "FocalPlaneXResolution", 0xa20f: "FocalPlaneYResolution", 0xa210: "FocalPlaneResolutionUnit",
  0xa214: "SubjectLocation", 0xa215: "ExposureIndex", 0xa217: "SensingMethod", 0xa300: "FileSource", 0xa301: "SceneType",
  0xa401: "CustomRendered", 0xa402: "ExposureMode", 0xa403: "WhiteBalance", 0xa404: "DigitalZoomRatio",
  0xa405: "FocalLengthIn35mmFilm", 0xa406: "SceneCaptureType", 0xa407: "GainControl", 0xa408: "Contrast",
  0xa409: "Saturation", 0xa40a: "Sharpness", 0xa40c: "SubjectDistanceRange", 0xa420: "ImageUniqueID",
  0xa430: "CameraOwnerName", 0xa431: "BodySerialNumber", 0xa432: "LensSpecification", 0xa433: "LensMake",
  0xa434: "LensModel", 0xa435: "LensSerialNumber", 0xa460: "CompositeImage", 0xa461: "CompositeImageCount",
  0xa462: "CompositeImageExposureTimes", 0x8769: "ExifIFD", 0x8825: "GPSIFD", 0xa005: "InteropIFD",
  0x927c: "MakerNote", 0x8773: "ICCProfile", 0x02bc: "XMLPacket", 0x83bb: "IPTC",
  0x0107: "Threshholding", 0x010a: "FillOrder", 0x0118: "MinSampleValue", 0x0119: "MaxSampleValue", 0x011d: "PageName", 0x011e: "XPosition",
  0x011f: "YPosition", 0x0122: "GrayResponseUnit", 0x0123: "GrayResponseCurve", 0x0129: "PageNumber", 0x012d: "TransferFunction", 0x0140: "ColorMap",
  0x0154: "SMinSampleValue", 0x0155: "SMaxSampleValue", 0x4746: "Rating", 0x8649: "Photoshop", 0x9400: "AmbientTemperature", 0x9401: "Humidity",
  0x9402: "Pressure", 0xa500: "Gamma", 0x9c9b: "XPTitle", 0x9c9c: "XPComment", 0x9c9d: "XPAuthor", 0x9c9e: "XPKeywords", 0x9c9f: "XPSubject",
  51123: "Micro-Manager", 34118: "Zeiss metadata", 34682: "FEI metadata", 34680: "FEI metadata", 33628: "MetaMorph UIC1", 33629: "MetaMorph UIC2",
  33630: "MetaMorph UIC3", 33631: "MetaMorph UIC4", 34361: "FluoView", 34362: "FluoView stamp", 34412: "Zeiss LSM",
};
const GPS_TAGS = ["GPSVersionID", "GPSLatitudeRef", "GPSLatitude", "GPSLongitudeRef", "GPSLongitude", "GPSAltitudeRef",
  "GPSAltitude", "GPSTimeStamp", "GPSSatellites", "GPSStatus", "GPSMeasureMode", "GPSDOP", "GPSSpeedRef", "GPSSpeed",
  "GPSTrackRef", "GPSTrack", "GPSImgDirectionRef", "GPSImgDirection", "GPSMapDatum", "GPSDestLatitudeRef", "GPSDestLatitude",
  "GPSDestLongitudeRef", "GPSDestLongitude", "GPSDestBearingRef", "GPSDestBearing", "GPSDestDistanceRef", "GPSDestDistance",
  "GPSProcessingMethod", "GPSAreaInformation", "GPSDateStamp", "GPSDifferential", "GPSHPositioningError"];
/** @type {Record<number, string>} */
const INTEROP_TAGS = { 1: "InteroperabilityIndex", 2: "InteroperabilityVersion" };
// tags that hold only where other data lies: the pixels' offsets and sizes, a thumbnail's, the IFDs under this one
const SKIP = new Set([0x0111, 0x0117, 0x0144, 0x0145, 0x0201, 0x0202, 50838, 50839, 0x014a, 0x8769, 0x8825, 0xa005]);
// tags whose value is bytes, whatever type the file gives them
const BYTES = new Set([0x927c, 0x8773, 0x83bb, 0x8649]);
// tags Windows writes as UTF-16 bytes
const WIDE = new Set([0x9c9b, 0x9c9c, 0x9c9d, 0x9c9e, 0x9c9f]);

// a rational as its fraction where that is how it is read (1/8 s), else as a short decimal
const ratio = (/** @type {Rational} */ [n, d], /** @type {boolean} */ fraction) => (!d ? String(n) : d === 1 ? String(n) : fraction && n > 0 && n < d && d % n === 0 ? `1/${d / n}` : String(+(n / d).toPrecision(6)));
const printable = (/** @type {number[]} */ u) => u.every((c) => c === 0 || (c >= 32 && c < 127));

// a tag's text
/**
 * @param {number} tag
 * @param {TagValue} val
 * @returns {string}
 */
function text(tag, val) {
  if (BYTES.has(tag)) return BLOB;
  if (typeof val === "string") return short(val);
  if (val instanceof Uint8Array) {
    if (WIDE.has(tag)) return short(new TextDecoder("utf-16le").decode(val).replace(/\0+$/, ""));
    if (tag === 0x9286 && String.fromCharCode(...val.subarray(0, 7)) === "UNICODE") return short(new TextDecoder(val[8] ? "utf-16le" : "utf-16be").decode(val.subarray(8)).replace(/\0+$/, ""));
    if (tag === 0x9286 && val.length > 8 && String.fromCharCode(...val.subarray(0, 5)) === "ASCII") val = val.subarray(8);
    if (val.length <= 64 && printable([...val]) && val.some((c) => c >= 32)) return String.fromCharCode(...val).replace(/\0+$/, "").trim();
    return val.length <= 8 ? [...val].join(", ") : BLOB;
  }
  if (val.length > MOST) return `${val.length} values…`;
  const seconds = tag === 0x829a;
  return val.map((x) => (Array.isArray(x) ? ratio(x, seconds) : seconds && x > 0 && x < 1 && Number.isInteger(+(1 / x).toFixed(6)) ? `1/${Math.round(1 / x)}`
    : String(Number.isInteger(x) ? x : +x.toPrecision(6)))).join(", ");
}

const bytesOf = (/** @type {TagValue} */ val) => (typeof val === "string" ? new TextEncoder().encode(val) : new Uint8Array(/** @type {ArrayLike<number>} */ (val)));
// a tag that holds a block of its own, as the block's fields; null for one that is a single value
/** @param {number} tag @param {TagValue} val @param {string} name @returns {Field[] | null} */
function blockFields(tag, val, name) {
  if (tag === 0x02bc) return xmp(bytesOf(val));
  if (tag === 0x83bb) return iptc(bytesOf(val));
  if (tag === 0x8649) return photoshop(bytesOf(val));
  if (tag === 0x8773) { const p = iccName(bytesOf(val)); return p ? [["Colour profile", p]] : null; }
  return typeof val === "string" ? textFields(name, val) : null;
}

// the fields of an IFD and the EXIF, GPS and interoperability IFDs it points at, offsets counted from v's start
/**
 * @param {DataView} v
 * @param {number} at
 * @param {boolean} little
 * @param {Set<number>} [skip]
 * @returns {{ fields: Field[], all: Record<string, string> }}
 */
function exifFields(v, at, little, skip = new Set()) {
  /** @type {Field[]} */
  const fields = [], all = /** @type {Record<string, string>} */ ({});
  const take = (/** @type {Ifd} */ ifd, /** @type {Record<number, string> | string[]} */ names) => {
    for (const [k, val] of Object.entries(/** @type {Record<number, TagValue>} */ (ifd))) {
      const tag = +k;
      if (SKIP.has(tag) || skip.has(tag)) continue;
      const t = text(tag, val), name = names[tag], label = name || `Tag 0x${tag.toString(16).padStart(4, "0")}`, within = blockFields(tag, val, label);
      if (within?.length) fields.push(...within);
      else if (t !== "") fields.push([label, t]);
      if (t !== "") all[name] = t;
    }
  };
  const ifd0 = ifdAt(v, at, little);
  take(ifd0, TAGS);
  const sub = (/** @type {number} */ tag) => ifd0[tag]?.[0] ?? null;
  /** @type {Ifd} */
  let exif = {};
  if (sub(0x8769) !== null) take((exif = ifdAt(v, /** @type {number} */ (sub(0x8769)), little)), TAGS);
  if (sub(0x8825) !== null) take(ifdAt(v, /** @type {number} */ (sub(0x8825)), little), GPS_TAGS);
  if (exif[0xa005]?.[0] != null) take(ifdAt(v, exif[0xa005][0], little), INTEROP_TAGS);
  return { fields, all };
}
// the EXIF block that starts at a TIFF header (MM or II), as fields and the camera and when it was taken
/**
 * @param {Uint8Array} b
 * @param {number} start
 * @returns {{ fields: Field[], facts: PhotoFacts }}
 */
function exifAt(b, start) {
  const v = new DataView(b.buffer, b.byteOffset + start, b.byteLength - start), little = v.getUint16(0) === 0x4949;
  const { fields, all } = exifFields(v, v.getUint32(4, little), little);
  return { fields, facts: photoFacts(all) };
}
/**
 * @param {Record<string, string>} all
 * @returns {PhotoFacts}
 */
function photoFacts(all) {
  const make = all.Make || "", model = all.Model || "";
  const camera = model.toLowerCase().startsWith(make.toLowerCase()) ? model : [make, model].filter(Boolean).join(" ");
  const when = all.DateTimeOriginal || all.DateTime || "", m = when.match(/^(\d{4}):(\d\d):(\d\d) (.*)$/);
  const taken = m ? [`${m[1]}-${m[2]}-${m[3]} ${m[4]}`, all.OffsetTimeOriginal || ""].filter(Boolean).join(" ") : when;
  return { ...(camera ? { camera } : {}), ...(taken ? { taken } : {}) };
}

/**
 * @param {Uint8Array} b
 * @param {DataView} v
 * @returns {FormatFields}
 */
function tiff(b, v) {
  const little = b[0] === 0x49;
  if (v.getUint16(2, little) !== 42) return {};
  const ifd = v.getUint32(4, little), first = ifdAt(v, ifd, little), desc = first[270];
  const ij = typeof desc === "string" && desc.startsWith("ImageJ=");
  const { fields, all } = exifFields(v, ifd, little, new Set(ij ? [270] : []));
  if (ij) for (const l of unescaped(desc).split("\n")) { const m = l.match(/^([^=]+)=(.*)$/); if (m && m[2].trim()) fields.push([`ImageJ ${m[1].trim()}`, short(m[2])]); }
  fields.push(...imageJFields(readIJ(first[50838], first[50839], little)));
  // each later page's tags that differ from the first's; ImageJ repeats its header on every one
  const said = new Map(fields), seen = new Set([ifd]), next = (/** @type {number} */ at) => { const o = at + 2 + 12 * v.getUint16(at, little); return o + 4 <= v.byteLength ? v.getUint32(o, little) : 0; };
  let pages = 1;
  for (let at = next(ifd); at && !seen.has(at) && at + 2 <= v.byteLength; at = next(at)) {
    seen.add(at); pages++;
    for (const [k, t] of exifFields(v, at, little, new Set(ifdAt(v, at, little)[270] === desc ? [270] : [])).fields) if (said.get(k) !== t) fields.push([`Page ${pages} ${k}`, t]);
  }
  if (pages > 1) fields.push(["Pages", String(pages)]);
  return { fields, facts: photoFacts(all) };
}
// what ImageJ keeps in a TIFF's own tags beside its header: the image's Info, its slices' labels, each channel's display range,
// the properties; its lookup tables, regions and overlays are bytes
/** @param {ImageJMeta} meta @returns {Field[]} */
function imageJFields(meta) {
  const out = /** @type {Field[]} */ ([]), { info, labels = [], ranges = [], props = [], luts, other = [] } = meta;
  if (info) out.push(...textFields("Info", info));
  labels.forEach((l, k) => { if (l.trim()) out.push([`Slice label ${k + 1}`, short(l)]); });
  for (let k = 0; k + 1 < ranges.length; k += 2) out.push([`Display range ${k / 2 + 1}`, `${+ranges[k].toPrecision(6)} – ${+ranges[k + 1].toPrecision(6)}`]);
  for (let k = 0; k + 1 < props.length; k += 2) if (props[k + 1].trim()) out.push(...textFields(props[k], props[k + 1]));
  if (luts?.length) out.push(["Lookup tables", BLOB]);
  return [...out, ...other.map((name) => /** @type {Field} */ ([name, BLOB]))];
}

// ---------- JPEG ----------
/**
 * @param {Uint8Array} b
 * @param {DataView} v
 * @returns {FormatFields}
 */
function jpeg(b, v) {
  /** @type {Field[]} */
  const fields = [], icc = /** @type {Uint8Array[]} */ ([]), more = /** @type {Uint8Array[]} */ ([]);
  /** @type {PhotoFacts} */
  let facts = {};
  for (let at = 2; at + 4 <= b.length && b[at] === 0xff;) {
    const kind = b[at + 1], n = v.getUint16(at + 2), body = b.subarray(at + 4, at + 2 + n), tag = (/** @type {string} */ s) => String.fromCharCode(...body.subarray(0, s.length)) === s;
    if (kind === 0xda || kind === 0xd9) break;
    if (kind === 0xe0 && tag("JFIF\0")) {
      fields.push(["JFIF version", `${body[5]}.${body[6]}`]);
      const x = (body[8] << 8) | body[9], y = (body[10] << 8) | body[11];
      fields.push(["Density", body[7] === 0 ? `${x}:${y} (no unit)` : `${x} × ${y} ${body[7] === 1 ? "dpi" : "dots/cm"}`]);
    } else if (kind === 0xe1 && tag("Exif\0\0")) {
      const e = exifAt(b, at + 10); fields.push(...e.fields); facts = { ...facts, ...e.facts };
    } else if (kind === 0xe1 && tag("http://ns.adobe.com/xap/1.0/\0")) fields.push(...xmp(body.subarray(29)));
    else if (kind === 0xe1 && tag("http://ns.adobe.com/xmp/extension/\0")) more.push(body.subarray(75));
    else if (kind === 0xe2 && tag("ICC_PROFILE\0")) icc.push(body.subarray(14));
    else if (kind === 0xed && tag("Photoshop 3.0\0")) fields.push(...photoshop(body.subarray(14)));
    else if (kind === 0xee && tag("Adobe")) fields.push(["Adobe transform", ["none", "YCbCr", "YCCK"][body[11]] || String(body[11])]);
    else if (kind >= 0xe0 && kind <= 0xef) fields.push([`APP${kind - 0xe0} ${String.fromCharCode(...body.subarray(0, 32)).match(/^[ -~]*/)?.[0] || ""}`.trim(), BLOB]);
    else if (kind === 0xfe) fields.push(["Comment", textOf(body)]);
    else if (kind >= 0xc0 && kind <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(kind)) {
      facts.bits = body[0];
      fields.push(["Coding", [0xc2, 0xc6, 0xca, 0xce].includes(kind) ? "progressive" : kind === 0xc3 || kind === 0xc7 ? "lossless" : "baseline"]);
      fields.push(["Components", String(body[5])]);
      if (body[5] > 1) fields.push(["Sampling", Array.from({ length: body[5] }, (_, i) => `${body[7 + 3 * i] >> 4}×${body[7 + 3 * i] & 15}`).join(", ")]);
    }
    at += 2 + n;
  }
  if (more.length) fields.push(...xmp(concat(more)));
  if (icc.length) { const p = iccName(concat(icc)); if (p) fields.push(["Colour profile", p]); }
  return { fields, facts };
}
const concat = (/** @type {Uint8Array[]} */ parts) => { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out; };

// a text in the file's bytes: UTF-8, or where it is not, a byte a letter
/** @param {Uint8Array} u */
function textOf(u) {
  try { return short(new TextDecoder("utf-8", { fatal: true }).decode(u).replace(/\0+$/, "")); } catch { return short(new TextDecoder("latin1").decode(u).replace(/\0+$/, "")); }
}
/** @param {Uint8Array} u @returns {Field[]} */
const xmp = (u) => xmlFields("XMP", new TextDecoder().decode(u));
// Photoshop's resource blocks: the caption block among them, the rest bytes under their numbers
/** @param {Uint8Array} u @returns {Field[]} */
function photoshop(u) {
  const out = /** @type {Field[]} */ ([]), v = new DataView(u.buffer, u.byteOffset, u.byteLength);
  for (let at = 0; at + 12 <= u.length && String.fromCharCode(...u.subarray(at, at + 4)) === "8BIM";) {
    const id = v.getUint16(at + 4), o = at + 6 + ((u[at + 6] + 2) & ~1);
    if (o + 4 > u.length) break;
    const n = v.getUint32(o), d = u.subarray(o + 4, o + 4 + n);
    if (id === 0x0404) out.push(...iptc(d)); else out.push([`Photoshop ${id}`, BLOB]);
    at = o + 4 + n + (n & 1);
  }
  return out;
}
/** @type {Record<number, string>} */
const IPTC = { 5: "Title", 10: "Urgency", 15: "Category", 20: "Supplemental category", 25: "Keyword", 40: "Instructions", 55: "Date created",
  60: "Time created", 62: "Digitized date", 63: "Digitized time", 65: "Program", 70: "Program version", 80: "By-line", 85: "By-line title", 90: "City", 92: "Sublocation",
  95: "Province", 100: "Country code", 101: "Country", 103: "Job", 105: "Headline", 110: "Credit", 115: "Source", 116: "Copyright", 118: "Contact", 120: "Caption",
  122: "Caption writer" };
// a photo's captions, as IPTC writes them
/** @param {Uint8Array} u @returns {Field[]} */
function iptc(u) {
  const out = /** @type {Field[]} */ ([]);
  for (let at = 0; at + 5 <= u.length && u[at] === 0x1c;) {
    const part = u[at + 1], id = u[at + 2], n = (u[at + 3] << 8) | u[at + 4];
    if (n & 0x8000) break;
    if (part === 2 && id) out.push([`IPTC ${IPTC[id] || id}`, textOf(u.subarray(at + 5, at + 5 + n))]);
    at += 5 + n;
  }
  return out.filter(([, t]) => t);
}
// an ICC profile's description: its desc tag, as v2 ('desc') or v4 ('mluc') writes it
/**
 * @param {Uint8Array} p
 * @returns {string | null}
 */
function iccName(p) {
  if (p.length < 132) return null;
  const v = new DataView(p.buffer, p.byteOffset, p.byteLength), n = v.getUint32(128);
  for (let i = 0; i < n && 144 + 12 * i <= p.length; i++) {
    const e = 132 + 12 * i;
    if (String.fromCharCode(...p.subarray(e, e + 4)) !== "desc") continue;
    const at = v.getUint32(e + 4), kind = String.fromCharCode(...p.subarray(at, at + 4));
    if (kind === "desc") return String.fromCharCode(...p.subarray(at + 12, at + 12 + v.getUint32(at + 8))).replace(/\0+$/, "").trim();
    if (kind === "mluc") { const len = v.getUint32(at + 20), off = v.getUint32(at + 24); return new TextDecoder("utf-16be").decode(p.subarray(at + off, at + off + len)).replace(/\0+$/, "").trim(); }
  }
  return null;
}

// ---------- PNG ----------
/** @type {Record<number, string>} */
const PNG_COLOUR = { 0: "grey", 2: "RGB", 3: "palette", 4: "grey and alpha", 6: "RGBA" };
/**
 * @param {Uint8Array} b
 * @param {DataView} v
 * @returns {Promise<FormatFields>}
 */
async function png(b, v) {
  /** @type {Field[]} */
  const fields = [], latin = (/** @type {Uint8Array} */ u) => new TextDecoder("latin1").decode(u);
  /** @type {PhotoFacts} */
  let facts = {};
  for (let at = 8; at + 12 <= b.length;) {
    const n = v.getUint32(at), kind = latin(b.subarray(at + 4, at + 8)), d = b.subarray(at + 8, at + 8 + n), dv = new DataView(d.buffer, d.byteOffset, d.byteLength);
    if (kind === "IEND") break;
    if (kind === "IHDR") { facts.bits = d[8]; fields.push(["Colour type", PNG_COLOUR[d[9]] || String(d[9])], ["Interlace", d[12] ? "Adam7" : "none"]); }
    else if (kind === "pHYs") fields.push(["Pixel density", `${dv.getUint32(0)} × ${dv.getUint32(4)} ${d[8] === 1 ? "px/m" : "(aspect, no unit)"}`]);
    else if (kind === "tEXt") { const z = d.indexOf(0); fields.push([latin(d.subarray(0, z)), short(latin(d.subarray(z + 1)))]); }
    else if (kind === "zTXt") { const z = d.indexOf(0); fields.push([latin(d.subarray(0, z)), textOr(await inflate(d.subarray(z + 2)), latin)]); }
    else if (kind === "iTXt") {
      const z = d.indexOf(0), key = latin(d.subarray(0, z));
      const o = d.indexOf(0, d.indexOf(0, z + 3) + 1) + 1, said = d[z + 1] ? await inflate(d.subarray(o)) : d.subarray(o);
      if (said && key === "XML:com.adobe.xmp") fields.push(...xmp(said)); else fields.push([key, textOr(said, textOf)]);
    } else if (kind === "tIME") fields.push(["Modified", `${dv.getUint16(0)}-${String(d[2]).padStart(2, "0")}-${String(d[3]).padStart(2, "0")} ${[d[4], d[5], d[6]].map((x) => String(x).padStart(2, "0")).join(":")}`]);
    else if (kind === "gAMA") fields.push(["Gamma", String(dv.getUint32(0) / 100000)]);
    else if (kind === "sRGB") fields.push(["sRGB intent", String(d[0])]);
    else if (kind === "iCCP") fields.push(["Colour profile", latin(d.subarray(0, d.indexOf(0)))]);
    else if (kind === "acTL") fields.push(["Frames", String(dv.getUint32(0))]);
    else if (kind === "eXIf") { const e = exifAt(b, at + 8); fields.push(...e.fields); facts = { ...facts, ...e.facts }; }
    else if (kind === "cHRM") ["White point", "Red primary", "Green primary", "Blue primary"].forEach((name, i) => fields.push([name, [0, 4].map((o) => dv.getUint32(8 * i + o) / 100000).join(", ")]));
    else if (kind === "oFFs") fields.push(["Offset", `${dv.getInt32(0)}, ${dv.getInt32(4)} ${d[8] === 1 ? "µm" : "px"}`]);
    else if (kind === "sCAL") fields.push(["Pixel scale", `${latin(d.subarray(1)).split("\0").join(" × ")} ${d[0] === 1 ? "m" : "rad"}`]);
    else if (kind === "PLTE") fields.push(["Palette colours", String(n / 3)]);
    else if (kind === "sBIT") fields.push(["Significant bits", [...d].join(", ")]);
    else if (kind === "bKGD") fields.push(["Background", (n === 1 ? [d[0]] : Array.from({ length: n >> 1 }, (_, i) => dv.getUint16(2 * i))).join(", ")]);
    else if (kind === "cICP") fields.push(["Colour primaries", String(d[0])], ["Transfer", String(d[1])]);
    else if (kind === "cLLI") fields.push(["Brightest light", `${dv.getUint32(0) / 10000} cd/m²`]);
    // the pixels, and what an animation's frames are made of, are no property of the image
    else if (!["IDAT", "fcTL", "fdAT"].includes(kind) && !fields.some(([k]) => k === `Chunk ${kind}`)) fields.push([`Chunk ${kind}`, BLOB]);
    at += 12 + n;
  }
  return { fields, facts };
}

// a compressed text's bytes, null where they do not come apart
/** @param {Uint8Array} u */
async function inflate(u) {
  try { return new Uint8Array(await new Response(new Blob([/** @type {Uint8Array<ArrayBuffer>} */ (u)]).stream().pipeThrough(new DecompressionStream("deflate"))).arrayBuffer()); } catch { return null; }
}
const textOr = (/** @type {Uint8Array | null} */ u, /** @type {(u: Uint8Array) => string} */ read) => (u ? short(read(u)) : BLOB);

// ---------- WebP and BMP ----------
/** @param {Uint8Array} b @param {DataView} v @returns {FormatFields} */
function webp(b, v) {
  const fields = /** @type {Field[]} */ ([]);
  let facts = /** @type {PhotoFacts} */ ({});
  for (let at = 12; at + 8 <= b.length;) {
    const kind = String.fromCharCode(...b.subarray(at, at + 4)), n = v.getUint32(at + 4, true), o = at + 8, d = b.subarray(o, o + n);
    if (kind === "VP8 " || kind === "VP8L") fields.push(["Coding", kind === "VP8L" ? "lossless" : "lossy"]);
    else if (kind === "VP8X") fields.push(["Transparency", d[0] & 16 ? "yes" : "no"], ["Animated", d[0] & 2 ? "yes" : "no"]);
    else if (kind === "EXIF") { const e = exifAt(b, String.fromCharCode(...d.subarray(0, 4)) === "Exif" ? o + 6 : o); fields.push(...e.fields); facts = e.facts; }
    else if (kind === "XMP ") fields.push(...xmp(d));
    else if (kind === "ICCP") { const p = iccName(d); if (p) fields.push(["Colour profile", p]); }
    else if (!["ALPH", "ANIM", "ANMF"].includes(kind)) fields.push([`Chunk ${kind.trim()}`, BLOB]);
    at = o + n + (n & 1);
  }
  return { fields, facts };
}
const BMP_CODING = ["none", "RLE8", "RLE4", "bit fields", "JPEG", "PNG", "bit fields and alpha"];
/** @param {DataView} v @returns {FormatFields} */
function bmp(v) {
  const head = v.getUint32(14, true), fields = /** @type {Field[]} */ ([]);
  if (head < 40) return { fields: [["Bits per pixel", String(v.getUint16(24, true))]] };
  const coding = v.getUint32(30, true), across = v.getInt32(38, true), down = v.getInt32(42, true), colours = v.getUint32(46, true);
  fields.push(["Bits per pixel", String(v.getUint16(28, true))], ["Compression", BMP_CODING[coding] || String(coding)]);
  if (across && down) fields.push(["Pixel density", `${across} × ${down} px/m`]);
  if (colours) fields.push(["Palette colours", String(colours)]);
  return { fields };
}

// ---------- HEIC ----------
// the boxes in b from start to end: [{type, at (its contents), end}]
/**
 * @param {Uint8Array} b
 * @param {DataView} v
 * @param {number} start
 * @param {number} end
 * @returns {Box[]}
 */
function boxes(b, v, start, end) {
  /** @type {Box[]} */
  const out = [];
  for (let at = start; at + 8 <= end;) {
    let size = v.getUint32(at), head = 8;
    const type = String.fromCharCode(...b.subarray(at + 4, at + 8));
    if (size === 1) { size = Number(v.getBigUint64(at + 8)); head = 16; } else if (size === 0) size = end - at;
    if (size < head) break;
    out.push({ type, at: at + head, end: Math.min(end, at + size) });
    at += size;
  }
  return out;
}
/**
 * @param {Uint8Array} b
 * @param {DataView} v
 * @returns {FormatFields}
 */
function heif(b, v) {
  /** @type {Field[]} */
  const fields = [], facts = /** @type {PhotoFacts} */ ({}), top = boxes(b, v, 0, b.length), ftyp = top.find((x) => x.type === "ftyp");
  const four = (/** @type {number} */ at) => String.fromCharCode(...b.subarray(at, at + 4));
  if (ftyp) {
    const brands = []; for (let at = ftyp.at + 8; at + 4 <= ftyp.end; at += 4) brands.push(four(at));
    fields.push(["Brand", four(ftyp.at)], ["Compatible brands", brands.join(", ")]);
  }
  const meta = top.find((x) => x.type === "meta");
  if (!meta) return { fields, facts };
  const kids = boxes(b, v, meta.at + 4, meta.end), get = (/** @type {string} */ t) => kids.find((x) => x.type === t);
  const primary = get("pitm") ? (b[/** @type {Box} */ (get("pitm")).at] ? v.getUint32(/** @type {Box} */ (get("pitm")).at + 4) : v.getUint16(/** @type {Box} */ (get("pitm")).at + 4)) : null;
  // the items: id → type
  /** @type {Map<number, string>} */
  const items = new Map(), iinf = get("iinf");
  if (iinf) {
    const ver = b[iinf.at];
    for (const e of boxes(b, v, iinf.at + (ver ? 8 : 6), iinf.end).filter((x) => x.type === "infe")) {
      const ev = b[e.at], wide = ev >= 3, id = wide ? v.getUint32(e.at + 4) : v.getUint16(e.at + 4), o = e.at + 4 + (wide ? 4 : 2) + 2;
      if (ev >= 2) items.set(id, four(o));
    }
  }
  // references: thmb, auxl, dimg, cdsc from an item to the ones it names
  /** @type {{ type: string, from: number, to: number[] }[]} */
  const refs = [], iref = get("iref");
  if (iref) {
    const wide = b[iref.at] === 1;
    for (const r of boxes(b, v, iref.at + 4, iref.end)) {
      const from = wide ? v.getUint32(r.at) : v.getUint16(r.at), n = v.getUint16(r.at + (wide ? 4 : 2)), to = [];
      for (let i = 0; i < n; i++) to.push(wide ? v.getUint32(r.at + 6 + 4 * i) : v.getUint16(r.at + 4 + 2 * i));
      refs.push({ type: r.type, from, to });
    }
  }
  // the item properties, and which item has which
  /** @type {Box[]} */
  const props = [], assoc = /** @type {Map<number, Box[]>} */ (new Map()), iprp = get("iprp");
  if (iprp) {
    const parts = boxes(b, v, iprp.at, iprp.end), ipco = parts.find((x) => x.type === "ipco"), ipma = parts.find((x) => x.type === "ipma");
    if (ipco) props.push(...boxes(b, v, ipco.at, ipco.end));
    if (ipma) {
      const ver = b[ipma.at], flags = b[ipma.at + 3];
      let o = ipma.at + 8;
      for (let i = 0, n = v.getUint32(ipma.at + 4); i < n; i++) {
        const id = ver < 1 ? v.getUint16(o) : v.getUint32(o); o += ver < 1 ? 2 : 4;
        const k = b[o++], list = [];
        for (let j = 0; j < k; j++) { const x = flags & 1 ? v.getUint16(o) & 0x7fff : b[o] & 0x7f; o += flags & 1 ? 2 : 1; list.push(props[x - 1]); }
        assoc.set(id, list.filter(Boolean));
      }
    }
  }
  const prop = (/** @type {number} */ id, /** @type {string} */ t) => (assoc.get(id) || []).find((p) => p.type === t);
  const derived = new Set(refs.filter((r) => ["thmb", "auxl", "cdsc"].includes(r.type)).map((r) => r.from));
  const tiles = new Set(refs.filter((r) => r.type === "dimg").flatMap((r) => r.to));
  const images = [...items].filter(([id, t]) => t !== "Exif" && t !== "mime" && !derived.has(id) && !tiles.has(id));
  fields.push(["Images", String(images.length)]);
  const size = (/** @type {number} */ id) => { const p = prop(id, "ispe"); return p ? `${v.getUint32(p.at + 4)} × ${v.getUint32(p.at + 8)} px` : null; };
  const thumbs = refs.filter((r) => r.type === "thmb" && r.to.includes(/** @type {number} */ (primary))).map((r) => size(r.from)).filter(Boolean);
  if (thumbs.length) fields.push(["Thumbnails", thumbs.join(", ")]);
  const aux = refs.filter((r) => r.type === "auxl" && r.to.includes(/** @type {number} */ (primary))).map((r) => {
    const c = prop(r.from, "auxC"); return c ? new TextDecoder().decode(b.subarray(c.at + 4, c.end)).replace(/\0[\s\S]*$/, "") : "auxiliary";
  });
  if (aux.length) fields.push(["Auxiliary images", aux.join(", ")]);
  if (primary !== null) {
    const pixi = prop(primary, "pixi");
    if (pixi) { facts.bits = b[pixi.at + 5]; fields.push(["Channels in file", String(b[pixi.at + 4])]); }
    const irot = prop(primary, "irot");
    const turn = irot ? (b[irot.at] & 3) * 90 : 0;
    if (turn) fields.push(["Rotation", turn === 270 ? "90° clockwise" : `${turn}° anticlockwise`]);
    const coded = prop(primary, "hvcC") || prop((refs.find((r) => r.type === "dimg" && r.from === primary)?.to || [])[0], "hvcC");
    if (coded) fields.push(["Coding", `HEVC, profile ${b[coded.at + 1] & 31}, level ${b[coded.at + 12] / 30}`], ["Chroma", ["4:0:0", "4:2:0", "4:2:2", "4:4:4"][b[coded.at + 16] & 3]]);
    const mirror = prop(primary, "imir"), pasp = prop(primary, "pasp"), light = prop(primary, "clli");
    if (mirror) fields.push(["Mirrored", b[mirror.at] & 1 ? "left to right" : "top to bottom"]);
    if (pasp) fields.push(["Pixel shape", `${v.getUint32(pasp.at)}:${v.getUint32(pasp.at + 4)}`]);
    if (light) fields.push(["Brightest light", `${v.getUint16(light.at)} cd/m²`]);
    const colr = prop(primary, "colr");
    if (colr) {
      const k = four(colr.at);
      if (k === "prof" || k === "rICC") { const p = iccName(b.subarray(colr.at + 4, colr.end)); if (p) fields.push(["Colour profile", p]); }
      else if (k === "nclx") fields.push(["Colour primaries", String(v.getUint16(colr.at + 4))], ["Transfer", String(v.getUint16(colr.at + 6))]);
    }
  }
  // the EXIF item the primary image carries, where iloc says it lies
  const exifId = [...items].find(([id, t]) => t === "Exif" && refs.some((r) => r.type === "cdsc" && r.from === id && r.to.includes(/** @type {number} */ (primary))))?.[0]
    ?? [...items].find(([, t]) => t === "Exif")?.[0];
  const iloc = get("iloc"), idat = get("idat"), bytesAt = (/** @type {number | undefined} */ id) => (id != null && iloc ? itemBytes(b, v, iloc, idat, id) : null);
  const held = bytesAt(exifId);
  if (held && held.length > 4) {
    const e = exifAt(held, 4 + new DataView(held.buffer, held.byteOffset).getUint32(0));
    fields.push(...e.fields); Object.assign(facts, e.facts);
  }
  for (const [id, t] of items) if (t === "mime") {
    const said = bytesAt(id);
    if (said && new TextDecoder().decode(said.subarray(0, 200)).includes("xmpmeta")) fields.push(...xmp(said));
  }
  return { fields, facts };
}
// an item's bytes, from the iloc box: its extents one after another, in the file or in the box of the metadata's own data; null
// for one that lies elsewhere
/**
 * @param {Uint8Array} b
 * @param {DataView} v
 * @param {Box} iloc
 * @param {Box | undefined} idat
 * @param {number} want
 * @returns {Uint8Array | null}
 */
function itemBytes(b, v, iloc, idat, want) {
  const ver = b[iloc.at], sizes = (b[iloc.at + 4] << 8) | b[iloc.at + 5];
  const offSize = sizes >> 12, lenSize = (sizes >> 8) & 15, baseSize = (sizes >> 4) & 15, idxSize = ver ? sizes & 15 : 0;
  const num = (/** @type {number} */ o, /** @type {number} */ n) => (n === 8 ? Number(v.getBigUint64(o)) : n === 4 ? v.getUint32(o) : n === 2 ? v.getUint16(o) : 0);
  let o = iloc.at + 6;
  const count = ver < 2 ? v.getUint16(o) : v.getUint32(o); o += ver < 2 ? 2 : 4;
  for (let i = 0; i < count; i++) {
    const id = ver < 2 ? v.getUint16(o) : v.getUint32(o); o += ver < 2 ? 2 : 4;
    const method = ver ? v.getUint16(o) & 15 : 0; if (ver) o += 2;
    o += 2;
    const base = num(o, baseSize); o += baseSize;
    const n = v.getUint16(o), parts = []; o += 2;
    const from = base + (method === 1 && idat ? idat.at : 0);
    for (let j = 0; j < n; j++) { o += idxSize; const at = from + num(o, offSize); o += offSize; const len = num(o, lenSize); o += lenSize; parts.push(b.subarray(at, len ? at + len : b.length)); }
    if (id === want) return method === 0 || (method === 1 && idat) ? concat(parts) : null;
  }
  return null;
}
