// What a study's SVG drawing may hold (web/sandbox/svg_allowed.js): each element and attribute on the list comes through
// with its value, whatever else is refused with the whole drawing, and what is built is new elements holding the list's
// own names alone. The elements are made by a document made up here; a browser's are drawings_driver.mjs's to show.
//   node web-tests/test_svg_allowed.mjs
import crypto from "node:crypto";
import { check } from "./checks.mjs";
import { svgElements, svgTree } from "../web/sandbox/svg_allowed.js";

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const read = (text) => { try { return svgTree(text); } catch (e) { return e.why ?? `threw ${e}`; } };
const REFUSED = "malformed", LONG = "too long";
const refuses = (cases, why = REFUSED) => { for (const [name, text] of Object.entries(cases)) check(read(text) === why, `refused: ${name}`, read(text)); };

// ---- each on the list
const COMMON = { transform: "translate(1 2) rotate(-30, 4,5) scale(2)", fill: "#1a2B3c", stroke: "rgba(255, 0, 20%, .4)", "stroke-width": "1.5", "stroke-dasharray": "4 2,1", "stroke-linecap": "round", "stroke-linejoin": "bevel",
  opacity: ".5", "fill-opacity": "0", "stroke-opacity": "1", "font-size": "12", "text-anchor": "middle", "dominant-baseline": "central", "pointer-events": "none", "vector-effect": "non-scaling-stroke", "data-id": "a <\"'> & é 1", cursor: "pointer", "data-near": "10 -2.5 8 4" };
const OWN = { g: {}, path: { d: "M0 0l1,1.5e1-3 4A1 1 0 0 1 5 5Zm-1-.5H3v4C1 2 3 4 5 6s1 2 3 4q1 2 3 4t1 2" }, circle: { cx: "-1", cy: "2e3", r: "+3" }, ellipse: { cx: "1", cy: "2", rx: "3", ry: "4" }, line: { x1: "1", y1: "2", x2: "3", y2: "4" },
  polyline: { points: "1,2 3 4" }, polygon: { points: "" }, rect: { x: "0", y: "0", width: "5", height: "6", rx: "1", ry: "1" }, text: { x: "1", y: "2", dx: "1", dy: "2" }, tspan: { x: "1", y: "2", dx: "1", dy: "2" }, title: {} };
const said = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
const tag = (name, attrs) => `<${name}${Object.entries(attrs).map(([k, v]) => ` ${k}="${said(v)}"`).join("")}/>`;
for (const [name, own] of Object.entries(OWN)) {
  const attrs = name === "title" ? {} : { ...own, ...COMMON }, text = tag(name, attrs), at = name === "tspan" ? `<text>${text}</text>` : text, [got] = read(at);
  check(same(name === "tspan" ? got.children[0] : got, { name, attrs, children: [] }), `${name} comes through with every attribute it may have`, read(at));
  for (const other of new Set(Object.values(OWN).flatMap(Object.keys))) if (!(other in own)) check(read(at.replace("/>", ` ${other}="1"/>`)) === REFUSED, `${name} has no ${other}`);
}
for (const [name, value] of [["fill", "none"], ["fill", "currentColor"], ["stroke", "transparent"], ["stroke", "Tomato"], ["fill", "#abc"], ["fill", "#abcd"], ["fill", "#aabbccdd"], ["stroke", "hsl(120deg 50% 50% / 0.5)"], ["stroke-dasharray", "none"]])
  check(read(`<g ${name}='${value}'/>`)[0]?.attrs?.[name] === value, `${name} may be ${value}`);
check(same(read('<g data-fixed="10 -2.5"><rect/></g>')[0].attrs, { "data-fixed": "10 -2.5" }), "a group may name the point it keeps its size about");
check(same(read(' <g>\n <text>a &lt;b&gt; &amp;amp; <tspan>c</tspan> d</text>\t</g> <title >t</title ><path\n d="M0 0"\t/> '),
  [{ name: "g", attrs: {}, children: [{ name: "text", attrs: {}, children: ["a <b> &amp; ", { name: "tspan", attrs: {}, children: ["c"] }, " d"] }] }, { name: "title", attrs: {}, children: ["t"] }, { name: "path", attrs: { d: "M0 0" }, children: [] }]), "words are kept where words may stand, the space between shapes is not", read(' <g>\n <text>a</text></g>'));
check(same(read(""), []) && same(read("  \n"), []), "an empty drawing is one");

// ---- what is not on it
refuses(Object.fromEntries(["script", "a", "image", "use", "foreignObject", "style", "animate", "set", "animateTransform", "animateMotion", "defs", "mask", "clipPath", "filter", "feImage", "marker", "pattern", "symbol", "svg", "switch", "textPath", "linearGradient", "metadata",
  "iframe", "html", "body", "link", "meta", "base", "img", "input", "form", "object", "embed", "video", "math", "template", "slot", "div", "G", "Path", "svg:path", "x:script", "constructor", "__proto__", "toString", "hasOwnProperty"]
  .map((name) => [`the element ${name}`, `<g><${name}></${name}></g>`])));
refuses(Object.fromEntries(['onclick="1"', 'onload="1"', 'ONLOAD="1"', 'onbegin="1"', 'href="#a"', 'xlink:href="#a"', 'src="a"', 'class="a"', 'style="fill:red"', 'id="a"', 'name="a"', 'is="a"', 'slot="a"', 'tabindex="0"', 'filter="none"', 'mask="none"', 'clip-path="none"', 'marker-end="none"', 'cursor="auto"',
  'xmlns="http://www.w3.org/1999/xhtml"', 'xmlns:x="a"', 'xml:base="a"', 'xml:space="preserve"', 'data-kind="edit"', 'data-layer="ring"', 'data-study-panel=""', 'aria-label="a"', 'role="button"', 'Fill="red"', 'FILL="red"', 'constructor="1"', '__proto__="1"', 'font-family="a"', 'hidden=""', 'popover=""', 'autofocus=""', 'lang="a"']
  .map((attr) => [`the attribute ${attr}`, `<path ${attr}/>`])));
refuses(Object.fromEntries(Object.entries(COMMON).filter(([k]) => k !== "data-id").flatMap(([k]) => ["url(#a)", "url(https://x.example/)", "URL(#a)", "u\\72l(#a)", "none url(#a)", "var(--x)", "red;fill:url(#a)", "expression(1)", "javascript:alert(1)", "attr(x)", "image-set('a' 1x)", "1/**/", "<g>".replace(/</g, "&lt;"), "inherit red", "", " "].map((v) => [`${k} holding ${JSON.stringify(v)}`, `<g ${k}="${v}"/>`]))));
refuses({ "a number with a unit": '<circle r="1px"/>', "a number of percents": '<circle r="1%"/>', "a number that is none": '<circle r="NaN"/>', "one with no end": '<circle r="Infinity"/>', "one past every number": '<circle r="1e999"/>', "a number too great to draw": '<circle r="1e10"/>', "a number in hexadecimal": '<circle r="0x10"/>', "two numbers for one": '<circle r="1 2"/>', "no number": '<circle r=""/>',
  "a path past its letters": '<path d="M0 0 url(#a)"/>', "a path with a bracket": '<path d="M(0)"/>', "points with a letter": '<polygon points="1,2 a"/>', "points past every number": '<polygon points="1,1e999"/>', "a transform of another kind": '<g transform="translate3d(1,2,3)"/>', "a transform unclosed": '<g transform="scale(2"/>', "a transform and words": '<g transform="scale(2) red"/>', "a transform of words": '<g transform="scale(a)"/>', "a dash of words": '<g stroke-dasharray="4 a"/>',
  "a colour of three and a half": '<g fill="#abcde"/>', "a colour that calls": '<g fill="rgb(calc(1))"/>', "a colour that nests": '<g fill="rgb(rgb(1))"/>', "a value of another list": '<g stroke-linecap="bevel"/>', "a value every object has": '<g stroke-linecap="constructor"/>',
  "a fixed point of one number": '<g data-fixed="1"/>', "a fixed point of three": '<g data-fixed="1 2 3"/>', "a fixed point of words": '<g data-fixed="a b"/>', "a fixed point on a shape": '<path data-fixed="1 2"/>', "a fixed point and a transform": '<g data-fixed="1 2" transform="scale(2)"/>', "a fixed point inside another": '<g data-fixed="1 2"><g data-fixed="1 2"/></g>',
  "a point to be met by of three numbers": '<g data-near="1 2 3"/>', "one of words": '<g data-near="a b c d"/>', "an id of nothing": '<g data-id=""/>', "one id twice": '<g data-id="a"/><g><path data-id="a"/></g>' });
refuses({ "a comment": "<g><!-- a --></g>", "a comment that ends oddly": "<!--><script>1</script>-->", "a doctype": "<!DOCTYPE svg><g/>", "a doctype with an entity": '<!DOCTYPE g [<!ENTITY a "b">]><text>&a;</text>', "a processing instruction": '<?xml-stylesheet href="a"?><g/>', "CDATA": "<text><![CDATA[<script>]]></text>",
  "an entity of its own": "<text>&a;</text>", "an entity of HTML's": "<text>&nbsp;</text>", "a numbered character": "<text>&#60;</text>", "one in hexadecimal": '<g data-id="&#x3c;"/>', "an entity unended": "<text>&lt</text>", "a bare &": '<g data-id="a & b"/>', "a < in a value": '<g data-id="<"/>', "a > among words": "<text>a > b</text>",
  "words outside a text": "words<g/>", "words in a group": "<g>words</g>", "words in a shape": "<path>words</path>", "a shape in a shape": "<path><path/></path>", "a shape in a title": "<title><path/></title>", "a shape in a text": "<text><path/></text>", "a tspan on its own": "<tspan>a</tspan>", "a text in a text": "<text><text/></text>", "a group in a title": "<title><g/></title>",
  "a tag unclosed": "<g>", "a tag closed twice": "<g></g></g>", "another closed": "<g><path></g></path>", "a tag cut short": "<g", "a value unended": '<g data-id="a', "a value with no quotes": "<circle r=1/>", "an attribute with no value": "<g fill/>", "an attribute twice": '<g fill="red" fill="blue"/>', "attributes run together": '<circle r="1"cx="1"/>', "a slash within a tag": '<circle / r="1"/>', "a space before the name": "< g/>", "a closing tag with an attribute": '<g></g fill="red">', "an attribute with no name": '<g ="1"/>', "nothing in a tag": "<>", "an end of nothing": "</>",
  "a zero character": "<g\0/>", "a zero character in words": "<text>\0</text>", "a control character in a value": '<g data-id="\u0001"/>', "half of a character": "<text>\ud800</text>", "a wide space within a tag": "<g\u00a0fill='red'/>" });
refuses({ "a drawing past its length": `<text>${"a".repeat(5e6)}</text>`, "too many elements": "<g/>".repeat(50001), "too deep": "<g>".repeat(41) + "</g>".repeat(41), "an id too long": `<g data-id="${"a".repeat(201)}"/>` }, LONG);
for (const other of [null, undefined, 1, {}, ["<g/>"], new String("<g/>")]) check(read(other) === REFUSED, `refused: no text but ${String(other)}`, read(other));
check(read("<g/>".repeat(50000)).length === 50000 && read("<g>".repeat(40) + "</g>".repeat(40)).length === 1 && read(`<g data-id="${"a".repeat(200)}"/>`).length === 1, "as many elements, as deep and as long an id as may be are taken");

// a value written to take long to read is refused as soon as any other
{
  const n = 2e5, long = { spaces: `<g transform="scale(1)${" ".repeat(n)}x"/>`, digits: `<circle r="${"1".repeat(n)}x"/>`, numbers: `<polygon points="1${" ".repeat(n)}x"/>`, dots: `<circle r="${"1.".repeat(n)}"/>`, colour: `<g fill="rgb(${"1".repeat(n)}"/>`, blanks: `<g${" ".repeat(n)}x>`, ands: `<text>${"&a".repeat(n)}</text>`, path: `<path d="${"M0 0".repeat(n)}x"/>` };
  for (const [what, text] of Object.entries(long)) { const from = performance.now(), got = read(text), took = performance.now() - from; check(got === REFUSED && took < 1000, `a long run of ${what} is refused without delay`, { got, took: Math.round(took) }); }
}

// every list of the shapes above, cut and joined at random: what is taken holds nothing but the list, and nothing throws but a refusal
{
  const bits = ["<g", "<path", "<script", "<text", "</g>", "</text>", "/>", ">", " ", '"', "'", "=", "&lt;", "&", "<!--", "-->", "]]>", "<![CDATA[", "onload", "fill", "data-id", "d", "url(", "red", "#abc", "M0 0", "<", "\n", "javascript:", "\0", "href", "style", "é", "<title", "</title>", "/", "1"];
  let seed = 7, taken = 0;
  const next = (n) => { seed = (seed * 48271) % 2147483647; return seed % n; };
  const holds = (n) => typeof n === "string" || (Object.hasOwn(OWN, n.name) && Object.keys(n.attrs).every((k) => k in COMMON || k in OWN[n.name] || k === "data-fixed") && n.children.every(holds));
  let bad = null;
  for (let k = 0; k < 40000 && !bad; k++) {
    const text = Array.from({ length: 1 + next(12) }, () => bits[next(bits.length)]).join(""), got = read(text);
    if (Array.isArray(got)) { taken++; if (!got.every(holds)) bad = text; } else if (got !== REFUSED) bad = `${text}: ${got}`;
  }
  check(!bad && taken > 100, "forty thousand made at random: each refused, or holding the list's alone", { bad, taken });
}

// ---- what is built
{
  const made = [];
  const node = (ns, name) => { const n = { ns, name, attrs: [], children: [], setAttribute: (k, v) => n.attrs.push([k, v]), append: (...c) => n.children.push(...c.map((x) => (typeof x === "string" ? x : { ns: x.ns, name: x.name, attrs: x.attrs, children: x.children }))) }; made.push(name); return n; };
  const hostile = `<g data-id="&lt;img src=x onerror=alert(1)&gt;" fill="red"><title>&lt;/title&gt;&lt;script&gt;alert(1)&lt;/script&gt;</title><path d="M0 0L9 9"/><text x="1" y="2">&amp;lt;script&amp;gt; javascript:alert(1) <tspan data-id="&quot; onload=&quot;x">url(#a)</tspan></text></g>`;
  const [built] = svgElements(svgTree(hostile), { createElementNS: node });
  const out = JSON.stringify({ ns: built.ns, name: built.name, attrs: built.attrs, children: built.children });
  check(same(made, ["g", "title", "path", "text", "tspan"]) && !out.includes('"ns":"http://www.w3.org/1999'), "a drawing of words that read as code builds its five elements and no other", made);
  const hash = crypto.createHash("sha256").update(out).digest("hex").slice(0, 16);
  check(hash === "98b71a433228d456", "and holds them as words", { hash, out });
}
