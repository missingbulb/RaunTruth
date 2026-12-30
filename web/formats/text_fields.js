// The text an image file carries, as fields (req/shell/image/file-info): XML (OME, XMP, MetaMorph), JSON
// (Micro-Manager), lines of "key = value" (ImageJ's Info, a microscope's own header), or else the text as it stands.
// Each field is [label, text], its label opening with the name of the block it is read from.
"use strict";
/** @import { Field } from "./file_fields.js" */

const LONGEST = 20000;
export const short = (/** @type {string} */ s) => { const t = s.trim(); return t.length > LONGEST ? t.slice(0, LONGEST) + "…" : t; };
const ENTITY = /** @type {Record<string, string>} */ ({ amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" });
const plain = (/** @type {string} */ s) => s.replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (all, hex, dec, name) => {
  const code = hex ? parseInt(hex, 16) : dec ? +dec : 0;
  return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : ENTITY[name] ?? all;
});

/**
 * @typedef {{ name: string, attrs: [string, string][], text: string, kids: XmlNode[] }} XmlNode
 */
// the elements of an XML text, under a root of no name
/** @param {string} s @returns {XmlNode} */
export function xmlTree(s) {
  const root = /** @type {XmlNode} */ ({ name: "", attrs: [], text: "", kids: [] }), open = [root];
  for (const m of s.replace(/<!--[\s\S]*?-->|<\?[\s\S]*?\?>/g, "").matchAll(/<!\[CDATA\[([\s\S]*?)\]\]>|<(\/?)([\w:.-]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g)) {
    const [, cdata, close, name, attrs, alone, text] = m, at = open[open.length - 1];
    if (cdata != null) at.text += cdata;
    else if (text != null) at.text += plain(text);
    else if (close) { if (open.length > 1) open.pop(); }
    else {
      const node = { name, attrs: [...attrs.matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)].map((a) => /** @type {[string, string]} */ ([a[1], plain(a[2] ?? a[3])])), text: "", kids: [] };
      at.kids.push(node);
      if (!alone) open.push(node);
    }
  }
  return root;
}
// every element of a name in an XML tree
/** @param {XmlNode} n @param {string} name @returns {XmlNode[]} */
export const named = (n, name) => n.kids.flatMap((k) => [...(k.name === name ? [k] : []), ...named(k, name)]);
export const attr = (/** @type {XmlNode | undefined} */ n, /** @type {string} */ k) => n?.attrs.find(([a]) => a === k)?.[1] ?? "";

// elements that only wrap others, whose names say nothing of the value
const WRAPS = /^(x:xmpmeta|rdf:(RDF|Description|Seq|Bag|Alt|li))$/;
// an XML's attributes and texts, each named by its element and its own name, the second of two alike numbered; an
// element giving a name and a value (a key with its value, a property by its id) is the one field; what only says where the
// file keeps its planes (OME's TiffData) is left out
/** @param {string} label @param {string} s @returns {Field[]} */
export function xmlFields(label, s) {
  const out = /** @type {Field[]} */ ([]), add = (/** @type {string[]} */ names, /** @type {string} */ said) => { if (said.trim()) out.push([[label, ...names].filter(Boolean).join(" "), short(said)]); };
  /** @param {XmlNode} n @param {string} at */
  const walk = (n, at) => {
    const seen = /** @type {Record<string, number>} */ ({});
    for (const k of n.kids) {
      if (k.name === "TiffData") continue;
      const nth = (seen[k.name] = (seen[k.name] || 0) + 1), own = WRAPS.test(k.name) ? at : k.name + (nth > 1 ? ` ${nth}` : "");
      const of = (/** @type {string} */ name) => k.kids.find((x) => x.name === name && !x.kids.length)?.text.trim();
      const key = attr(k, "id") && k.attrs.some(([a]) => a === "value") ? attr(k, "id") : of("Key");
      if (key) { add([key], of("Value") ?? attr(k, "value")); continue; }
      for (const [a, val] of k.attrs) if (!/^(xmlns|xsi|xml|rdf|x)\b/.test(a)) add(WRAPS.test(k.name) ? [a] : [own, a], val);
      add([own], k.text);
      walk(k, own);
    }
  };
  walk(xmlTree(s), "");
  return out;
}

// a JSON value's leaves
/** @param {string} label @param {unknown} val @returns {Field[]} */
function jsonFields(label, val) {
  if (Array.isArray(val) && val.every((x) => typeof x !== "object" || x === null)) return val.length ? [[label, short(val.join(", "))]] : [];
  if (val && typeof val === "object") return Object.entries(val).flatMap(([k, x]) => jsonFields(`${label} ${k}`, x));
  return val == null || val === "" ? [] : [[label, short(String(val))]];
}

// a text as its fields: what it holds, or where it holds none, itself
/** @param {string} label @param {string} said @returns {Field[]} */
export function textFields(label, said) {
  const s = said.trim();
  if (/^<[?!\w]/.test(s) && />$/.test(s)) { const f = xmlFields(/<(\w+:)?OME\b/.test(s) ? "OME" : label, s); if (f.length) return f; }
  if (/^[{[]/.test(s)) {
    try { const f = jsonFields(label, JSON.parse(s)); if (f.length) return f; } catch { /* a text that only opens as JSON does: read as lines */ }
  }
  const lines = s.split(s.includes("|") && !/[\r\n]\S+.*=/.test(s) ? /[\r\n|]+/ : /[\r\n]+/).map((l) => l.trim()).filter(Boolean), pair = /^([^=:]{1,120}?)\s*(?:=|:(?=\s))\s*(.*)$/;
  if (lines.length < 2 || lines.filter((l) => pair.test(l) || /^\[.*\]$/.test(l)).length * 2 < lines.length) return s ? [[label, short(s)]] : [];
  const out = /** @type {Field[]} */ ([]), rest = [];
  let part = "";
  for (const l of lines) {
    const head = l.match(/^\[(.*)\]$/), m = l.match(pair);
    if (head) part = `${head[1]} `;
    else if (m) { if (m[2]) out.push([`${label} ${part}${m[1]}`, short(m[2])]); }
    else rest.push(l);
  }
  return rest.length ? [...out, [label, short(rest.join("\n"))]] : out;
}
