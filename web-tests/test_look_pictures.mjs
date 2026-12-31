// A study's pictures of its looks (web/sandbox/look_pictures.js), as plain data: every study's own holds all its file
// writes, and what a picture may not hold has it refused.
//   node web-tests/test_look_pictures.mjs
import fs from "node:fs";
import path from "node:path";
import { check } from "./checks.mjs";
import { pictureTrees } from "../web/sandbox/look_pictures.js";

const ROOT = path.join(import.meta.dirname, "..");
const files = ["studies", "web-tests/studies"].flatMap((under) => fs.readdirSync(path.join(ROOT, under)).map((id) => path.join(ROOT, under, id, "web/looks"))).filter((d) => fs.existsSync(d))
  .flatMap((d) => fs.readdirSync(d).filter((f) => f.endsWith(".svg")).map((f) => path.join(d, f))).concat(path.join(ROOT, "web/study-management/panels/looks_areas.svg"));
check(files.length >= 15, "the studies' pictures are found", files.length);
// a tag with its attributes, in the order they are written, each id and each name of one without what was put before it
const listed = (els) => els.flatMap((e) => (typeof e === "string" ? [] : [`${e.name} ${Object.entries(e.attrs).map(([k, v]) => `${k}=${v.replace(/(^|#)picture\w+?-/, "$1")}`).join(" ")}`.trim(), ...listed(e.children)]));
for (const file of files) {
  const text = fs.readFileSync(file, "utf8"), wrote = [...text.matchAll(/<([a-zA-Z]+)((?:\s+[\w:-]+="[^"]*")*)\s*\/?>/g)].slice(1).map(([, name, attrs]) => `${name} ${[...attrs.matchAll(/([\w:-]+)="([^"]*)"/g)].map(([, k, v]) => `${k}=${v}`).join(" ")}`.trim());
  let got; try { got = listed(pictureTrees(text)); } catch (e) { got = [e.message]; }
  const at = wrote.findIndex((w, k) => w !== got[k]);
  check(wrote.length && got.length === wrote.length && at < 0, `${path.relative(ROOT, file)} is read whole`, at < 0 ? [got.length, wrote.length] : [wrote[at], got[at]]);
}
const inside = (s, attrs = "") => `<svg xmlns="http://www.w3.org/2000/svg"><svg viewBox="0 0 9 9"${attrs}>${s}</svg></svg>`;
const why = (text) => { try { pictureTrees(text); return null; } catch (e) { return e.why ?? `threw ${e}`; } };
{
  const [one] = pictureTrees(inside('<defs><mask id="a"><path d="M0 0"/></mask></defs><g mask="url(#a)"/>')), again = pictureTrees(inside('<defs><mask id="a"><path d="M0 0"/></mask></defs><g mask="url(#a)"/>')), [two] = pictureTrees(inside('<defs><mask id="a"/></defs><g mask="url(#a)"/>')), ids = [one, two].map((p) => [p.children[0].children[0].attrs.id, p.children[1].attrs.mask]);
  check(ids.every(([id, to]) => to === `url(#${id})` && id !== "a") && ids[0][0] !== ids[1][0] && JSON.stringify(again) === JSON.stringify([one]), "a name inside a picture is that picture's own on the page, the same each time it is read", ids);
}
const BAD = { "a script": "<script>1</script>", "an image": '<image href="a"/>', "a link": '<a href="a"/>', "a handler": '<path onclick="1"/>', "an address": '<g fill="url(https://x.example/a)"/>', "a name of nothing in it": '<g fill="url(#b)"/>', "a name twice": '<defs><mask id="a"/><mask id="a"/></defs>', "a style of another kind": '<g style="fill:red"/>', "a style and more": '<g style="stroke-width:var(--look-a-w);background:url(a)"/>',
  "a variable of the page's": '<g fill="var(--accent)"/>', "a variable with another value": '<g fill="var(--look-a, url(a))"/>', "a class of the page's": '<g class="study-mask"/>', "a use": '<use href="#a"/>', "a filter": '<g filter="url(#a)"/>', "a font from elsewhere": `<text font-family="url(a)">a</text>`, "an element of the model": '<g data-id="a"/>', "a fixed point": '<g data-fixed="1 1"/>' };
for (const [what, s] of Object.entries(BAD)) check(why(inside(s)) === "malformed", `refused: ${what}`, why(inside(s)));
check(why(inside("", ' onload="1"')) === "malformed" && why("<g/>") === "malformed" && why("") === "malformed" && why(`${inside("")}<svg/>`) === "malformed" && why('<svg xmlns="http://www.w3.org/1999/xhtml"/>') === "malformed", "and a file that is no picture");
