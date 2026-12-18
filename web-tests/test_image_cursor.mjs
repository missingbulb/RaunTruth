// The image's cursor a study declares (web/study/image/cursor.js, req/shell/image/cursor): the first of the study's
// cursors whose states all hold is the image's, a keyword as it is or an icon drawn as the pointer at its hotspot, and
// none holding leaves the viewer's own.
// Run: node web-tests/test_image_cursor.mjs
import assert from "node:assert/strict";
import { cursorOf, iconCursor } from "../web/study/image/cursor.js";

const cases = [];
const test = (name, fn) => cases.push([name, fn]);
const holding = (...on) => (c) => (c[0] === "!" ? !on.includes(c.slice(1)) : on.includes(c));
const PEN = { viewBox: "0 0 24 24", inner: '<path d="m11 10 3 3"/>' };
const svgs = { "#acme-pen > svg": PEN, "#acme-rub > svg": { viewBox: "0 0 48 48", inner: '<path d="M1 1h2"/>' } };
const svgOf = (sel) => svgs[sel] || null;
const DECLARED = [
  { when: ["tagging", "pen"], icon: "#acme-pen > svg", hotspot: [3, 21] },
  { when: ["tagging", "rub"], icon: "#acme-rub > svg", hotspot: [8, 40] },
  { when: ["drawing", "!tagging"], cursor: "crosshair" },
];

test("no cursor declared, or none whose states all hold, leaves the viewer's own", () => {
  assert.equal(cursorOf(undefined, holding("tagging"), svgOf), null);
  assert.equal(cursorOf(DECLARED, holding("tagging"), svgOf), null);
  assert.equal(cursorOf(DECLARED, holding("pen"), svgOf), null, "every state of its when must hold");
});

test("a keyword is the cursor as it is, a ! state holding while it is not reported", () => {
  assert.equal(cursorOf(DECLARED, holding("drawing"), svgOf), "crosshair");
  assert.equal(cursorOf(DECLARED, holding("drawing", "tagging"), svgOf), null);
});

test("an icon is drawn as the pointer, its hotspot the point it acts at, a crosshair where the browser draws no icon", () => {
  const c = /** @type {string} */ (cursorOf(DECLARED, holding("tagging", "pen"), svgOf));
  assert.equal(c, iconCursor(PEN, [3, 21]));
  assert.match(c, /^url\("data:image\/svg\+xml,[^"]+"\) 3 21, crosshair$/);
  const svg = decodeURIComponent(c.slice('url("data:image/svg+xml,'.length, c.indexOf('")')));
  assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" width="24" height="24" viewBox="0 0 24 24"/);
  assert.equal(svg.split('<path d="m11 10 3 3"/>').length, 3, "the icon drawn twice: a dark outline under a white line, seen on dark and bright alike");
  assert.match(svg, /stroke="#000"[^>]*>.*stroke="#fff"/);
});

test("a hotspot is in the icon's own units, scaled to the cursor's 24 pixels", () => {
  assert.match(/** @type {string} */ (cursorOf(DECLARED, holding("tagging", "rub"), svgOf)), /\) 4 20, crosshair$/);
});

test("a hotspot on the cursor's far edge is kept inside it", () => {
  assert.match(iconCursor(PEN, [24, 24]), /\) 23 23, crosshair$/);
});

test("the first cursor whose states hold wins", () => {
  const both = [{ when: ["a"], cursor: "cell" }, { when: ["a"], cursor: "crosshair" }];
  assert.equal(cursorOf(both, holding("a"), svgOf), "cell");
});

test("an icon its selector finds no svg for falls back to the crosshair, and says so", () => {
  const said = [];
  const c = cursorOf([{ when: ["a"], icon: "#gone > svg", hotspot: [0, 0] }], holding("a"), svgOf, (m) => said.push(m));
  assert.equal(c, "crosshair");
  assert.match(said.join(), /#gone > svg/);
});

let failed = 0;
for (const [name, fn] of cases) {
  try { fn(); console.log(`ok - ${name}`); } catch (e) { failed++; console.error(`not ok - ${name}\n${e.stack}`); }
}
process.exit(failed ? 1 : 0);
