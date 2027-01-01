// What a study's logic sends of what it draws (web/sandbox/inside/drawings.js): of a layer only what changed, in its
// order, whole where that is less to say or the image is another; a picture of pixels as the page takes it
// (web/sandbox/mask_drawn.js); and the zooms a study draws otherwise from, as the page tells it (sandboxed_state.js).
//   node web-tests/test_study_drawings.mjs
import { check } from "./checks.mjs";
import { pair } from "./state_pair.mjs";
import { changesOf, said, studyDrawings, svg } from "../web/sandbox/inside/drawings.js";
import { maskPixels } from "../web/sandbox/mask_drawn.js";
import { svgTree } from "../web/sandbox/svg_allowed.js";
import { KINDS } from "../web/sandbox/protocol.js";

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const items = (...ids) => ids.map((id) => ({ id, svg: `<g data-id="${id}"/>` }));

// ---- what changed, made of the layer again as the page does it: one element after another
const applied = (was, { replace, remove }) => {
  const list = was.filter(({ id }) => !remove.includes(id));
  for (const { id, svg, before } of replace) {
    const at = list.findIndex((i) => i.id === id);
    if (at >= 0) list[at] = { id, svg }; else list.splice(before === undefined ? list.length : list.findIndex((i) => i.id === before), 0, { id, svg });
  }
  return list;
};
{
  let seed = 3, whole = 0, wrong = null, more = 0;
  const next = (n) => { seed = (seed * 48271) % 2147483647; return seed % n; };
  for (let k = 0; k < 3000 && !wrong; k++) {
    const was = Array.from({ length: next(9) }, (_, i) => ({ id: `i${i}`, svg: "a" }));
    const now = was.filter(() => next(4)).map((i) => (next(3) ? i : { ...i, svg: "b" }));
    for (let n = next(4); n--;) now.splice(next(now.length + 1), 0, { id: `n${n}`, svg: "c" });
    if (!next(6)) now.reverse();
    const c = changesOf(was, now);
    if (!c) { whole++; continue; }
    if (!same(applied(was, c), now)) wrong = { was, now, c };
    if (c.replace.some(({ id, svg }) => was.some((i) => i.id === id && i.svg === svg))) more++;
  }
  check(!wrong && !more && whole > 50 && whole < 1000, "three thousand changes made at random come to the layer, naming nothing that stayed, but where the order is another", { wrong, more, whole });
  check(changesOf(items("a"), items("a", "b", "b")) === null, "an id twice is sent whole, for the page to refuse");
  const many = (n) => Array.from({ length: n }, (_, k) => ({ id: `m${k}`, svg: "" }));
  check(changesOf([], many(5000)).replace.length === 5000 && changesOf([], many(5001)) === null && changesOf(many(5001), []) === null, "as many as a message may hold go one by one, and more whole");
}

// ---- what is sent
{
  const sent = [];
  let canvas = null;
  const d = studyDrawings({ tell: (kind, p, moved = []) => sent.push({ kind, p, moved: moved.length }), canvas: () => canvas }), take = () => sent.splice(0);
  const layer = d.layer("shapes", "model"), pixels = d.layer("pixels", "tools"), words = d.layer("words", "edit");
  layer.items(items("a", "b")); words.svg("<g/>"); d.follow();
  check(!take().length, "with no image open nothing is sent");
  canvas = { n: 1, W: 2, H: 1 };
  layer.items(items("a", "b"));
  d.follow();
  let all = take();
  check(same(all.map(({ kind, p }) => [kind, p.image, p.layer, p.kind, p.svg]), [["draw", 1, "shapes", "model", '<g data-id="a"/><g data-id="b"/>'], ["draw", 1, "words", "edit", "<g/>"]]), "an image open, each layer is sent once, drawn since or not", all);
  layer.items(items("a", "b", "c")); words.svg("<g/>"); d.follow();
  all = take();
  check(all.length === 1 && same(all[0].p, { image: 1, layer: "shapes", replace: items("c"), remove: [] }), "then only what changed", all);
  const mask = { w: 2, h: 1, bytes: new Uint8Array([0, 1]), palette: [{ colour: "#ffffff", alpha: 1 }] };
  pixels.mask(mask);
  all = take();
  check(all[0].moved === 1 && all[0].p.mask.bytes !== mask.bytes && same([...all[0].p.mask.bytes], [0, 1]), "a picture goes as a copy handed over, the study keeping its own", all);
  canvas = { n: 2, W: 2, H: 1 }; d.follow();
  check(take().length === 3, "over another image each is sent again");
  canvas = { n: 3, W: 3, H: 1 }; d.follow();
  all = take();
  check(same(all.find(({ p }) => p.layer === "pixels").p, { image: 3, layer: "pixels", kind: "tools" }), "but a picture of another size is none of that image's", all);
  canvas = null; layer.items([]); canvas = { n: 4, W: 3, H: 1 }; d.follow();
  check(take().find(({ p }) => p.layer === "shapes").p.svg === "", "what changed while none was open is as it is by then");
  for (const m of [...all]) check(KINDS[m.kind].p(m.p), `${m.p.layer} is of its message's form`);
  let twice = null; try { d.layer("shapes", "model"); } catch (e) { twice = e.message; }
  check(/made already/.test(twice), "a layer is made once");
}
check(same(svgTree(svg("text", { "data-id": `a"<&'>`, x: 1, fill: null, y: undefined }, [said("<b> & 'c'"), svg("tspan", {}, "d")])),
  [{ name: "text", attrs: { "data-id": `a"<&'>`, x: "1" }, children: ["<b> & 'c'", { name: "tspan", attrs: {}, children: ["d"] }] }]), "an element made with the library is read back as what was asked");

// ---- a picture of pixels
{
  const image = { W: 2, H: 2 }, m = (over) => ({ w: 2, h: 2, bytes: new Uint8Array([0, 1, 2, 0]), palette: [{ colour: "#0102fF", alpha: 1 }, { colour: "#ffffff", alpha: 0 }], ...over });
  check(same([...maskPixels(m(), image)], [0, 0, 0, 0, 1, 2, 255, 255, 255, 255, 255, 0, 0, 0, 0, 0]), "each byte is its look's colour, 0 clear", [...maskPixels(m(), image)]);
  const why = (over, of = image) => { try { maskPixels(m(over), of); return null; } catch (e) { return e.why; } };
  const BAD = { "another height": { h: 3 }, "sides swapped to the same area": { w: 4, h: 1 }, "a byte too many": { bytes: new Uint8Array(5) }, "a byte past the last look": { bytes: new Uint8Array([0, 1, 3, 0]) }, "a colour by name": { palette: [{ colour: "red", alpha: 1 }, { colour: "#ffffff", alpha: 1 }] }, "a short colour": { palette: [{ colour: "#fff", alpha: 1 }, { colour: "#ffffff", alpha: 1 }] }, "less than nothing": { palette: [{ colour: "#ffffff", alpha: -0.01 }, { colour: "#ffffff", alpha: 1 }] } };
  for (const [what, over] of Object.entries(BAD)) check(why(over) === "malformed", `refused: ${what}`, why(over));
  check(why({}, { W: 2, H: 3 }) === "malformed", "refused: a mask of another image's size");
  check(!KINDS.draw.p({ image: 1, layer: "a", kind: "model", mask: { ...m(), look: "red" } }) && !KINDS.draw.p({ image: 1, layer: "a b", kind: "model", svg: "" }) && !KINDS.draw.p({ image: 1, layer: "", kind: "model" }) && !KINDS.draw.p({ image: 1, layer: "a\n", kind: "model" }), "nor does a message hold more of one, or another name than a layer may have");
}

// ---- the zooms it draws otherwise from
{
  const p = await pair({ study: { zooms: [8, 4], watches: { runtime: ["page.zoomed"] } } }), told = [];
  p.given.watched.watch("zoomed", (s) => s.page.zoomed, (z) => told.push(z));
  p.forget();
  for (const zoom of [3.99, 4, 7, 8, 20, 8, 7.99, 1]) { p.watched.setByShell({ zoom }); await p.settles(); }
  check(same(told.slice(1), [{ past: 4, zoom: 4 }, { past: 8, zoom: 8 }, { past: 4, zoom: 7.99 }, { past: null, zoom: 1 }]) && p.sent("study").length === 4, "a zoom that crosses none of them sends nothing, one on it has crossed it", { told, sent: p.sent("study") });
}
