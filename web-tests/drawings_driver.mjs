// What a study's logic draws over the image, from its own worker in the sandbox, on the study page
// (req/shell/study/sandbox/drawings): elements and a picture of pixels in their layer's kind; only what changed drawn
// again; what the list does not have refused, the layer kept; an element picked and marked by the page alone; a group
// that keeps its size; a message only where the zoom crosses a threshold; the looks in the theme on show; the menu, late or not.
//   node web-tests/drawings_driver.mjs ANSWERS IMAGE.png STUDIES
// How it works: TestStudy's logic is served with lines added that draw what a key of its view state, set through the
// shell's test handle, says; it runs in the study's own frame and worker as any does. MessagePort is wrapped before the page's
// scripts run, noting each message either way. The view's zoom is set through the test handle, for a chosen number.
import { check, expecting, frames, idle, look, testStudyFile, testWorld, unsettled, until } from "./world.mjs";

const [answers, image, studies] = process.argv.slice(2);
const w = await testWorld({ answers, studies });
w.studies.fromThisComputer("teststudy");

const logic = testStudyFile("web/logic.js")
  .replace("export const viewState = {", "export const zooms = [4, 8];\nexport const viewState = { probe: null,")
  .replace('runtime: ["model"', 'runtime: ["study.probe", "page.zoomed", "page.looks", "ui.zoom", "model"')
  .replace("  const w = shell.watched;\n", (m) => `${m}
  const probe = shell.layer("probe", "model"), over = shell.layer("over", "edit"), under = shell.layer("under", "tools"), told = [];
  const lit = shell.layer("lit", "tools");
  w.watch("lit", (s) => s.page.looks["fx-mark"].colour, (colour) => lit.svg(shell.svg("path", { d: "M0 0", fill: colour })));
  w.watch("zoomed", (s) => s.page.zoomed, (z) => told.push(z));
  let items = [];
  const answer = shell.layer("answer", "tools"), tells = (what) => answer.svg(shell.svg("text", { opacity: 0, "pointer-events": "none", x: Math.random() }, shell.said(JSON.stringify(what))));
  let late = () => {};
  const does = {
    waits: () => {}, answers: () => late(),
    items: (list) => { items = list; probe.items(list); }, svg: (text) => probe.svg(text), over: (text) => over.svg(text), under: (text) => under.svg(text), mask: (m) => probe.mask(m),
    tell: ([kind, p]) => shell.tell(kind, p), many: (all) => { for (const [kind, p] of all) shell.tell(kind, p); },
    looks: () => tells(w.get().page.looks), zoomed: () => tells(told), canvas: () => tells(w.get().page.canvas),
  };
  w.watch("probe", (s) => s.study.probe, (p) => { if (p) does[p.do](p.with); });
  shell.answers("picked", ({ id, open }) => shell.status(JSON.stringify([id, open])));
`).replace("shell.menu(({ at }) => {", (m) => `${m} if (w.get().study.probe?.do === "waits") return new Promise((ok) => { late = () => ok([{ note: "late" }]); });`)
  .replace(/  shell\.answers\("picked", \(\{ id \}\) =>[^\n]*\n/, "");

const noted = (ctx) => ctx.addInitScript(() => {
  if (window !== window.top) return;
  window.sent = []; window.came = []; window.toldOf = new Map();
  const send = MessagePort.prototype.postMessage, on = Object.getOwnPropertyDescriptor(MessagePort.prototype, "onmessage");
  MessagePort.prototype.postMessage = function (m, ...a) { if (m?.t) window.sent.push(m.t); if (m?.t === "snapshot") window.toldOf.set(this, (window.toldOf.get(this) ?? 0) + 1); return send.call(this, m, ...a); };
  Object.defineProperty(MessagePort.prototype, "onmessage", { ...on, set(fn) { on.set.call(this, fn && function (e) { if (e.data?.t) window.came.push(e.data.t); return fn.call(this, e); }); } });
});
const device = w.device().with({ viewport: { width: 900, height: 640 } }).servesTestStudyFile("web/logic.js", logic);
await noted(await device.context());
const page = await device.opens("teststudy");
await page.setInputFiles("#file", image);
await idle(page);

// the study does this, and has drawn it
const does = async (what, arg) => { await look(page, (probe) => window.shellForTests.watched.set({ probe }), { do: what, with: arg, k: Math.random() }); await idle(page); };
const says = async (what) => { await does(what); return JSON.parse(await page.textContent('[data-layer="study:answer"]')); };
const zoom = async (z) => { await look(page, (z) => { shellForTests.viewer.setZoom(z); $("#scroller").scrollTo({ left: 0, top: 0, behavior: "instant" }); }, z); await idle(page); };
const messages = () => look(page, () => ({ sent: window.sent.splice(0), came: window.came.splice(0), most: (() => { const n = Math.max(0, ...window.toldOf.values()); window.toldOf.clear(); return n; })() }));
const drawn = (layer = "probe") => look(page, (l) => document.querySelector(`#overlay g[data-layer="study:${l}"]`)?.innerHTML ?? null, layer);
const kindOf = (layer) => look(page, (l) => document.querySelector(`#overlay g[data-layer="study:${l}"]`)?.parentElement.dataset.kind, layer);
const screen = (x, y) => look(page, ([x, y]) => { const b = $("#base").getBoundingClientRect(); return [b.left + x * st.zoom, b.top + y * st.zoom]; }, [x, y]);
const boxOf = (id) => look(page, (id) => { const { width, height, left, top } = document.querySelector(`#overlay g[data-kind] [data-id="${id}"]`).getBoundingClientRect(); return { width, height, left, top }; }, id);
const marked = () => look(page, () => [...document.querySelectorAll('#overlay g[data-layer="marked"] > g')].map((g) => [g.dataset.id, g.dataset.of]));
const over = async (x, y) => { await page.mouse.move(...await screen(x, y)); await frames(page, 3); };
const W = await look(page, () => st.W), H = await look(page, () => st.H);
await zoom(2);

// ---- elements, and only what changed of them
const dot = (id, x, y, more = "") => ({ id, svg: `<circle data-id="${id}" cx="${x}" cy="${y}" r="2" fill="#ff0000"${more}/>` });
{
  await does("items", [dot("a", 5, 5), dot("b", 12, 5), dot("c", 19, 5)]);
  check(await kindOf("probe") === "model" && (await look(page, () => [...document.querySelectorAll('[data-layer="study:probe"] > *')].map((e) => [e.localName, e.namespaceURI, e.dataset.id, e.getAttribute("cx")]))).join() === ["a,5", "b,12", "c,19"].map((s) => `circle,http://www.w3.org/2000/svg,${s}`).join(), "a layer's elements are in its kind, as they were sent", await drawn());
  await look(page, () => { window.stood = [...document.querySelectorAll('[data-layer="study:probe"] > *')]; window.changes = []; new MutationObserver((all) => window.changes.push(...all.map((m) => [m.type, m.target.dataset?.id ?? m.target.dataset?.layer]))).observe(document.querySelector('[data-layer="study:probe"]'), { subtree: true, childList: true, attributes: true }); });
  await messages();
  await does("items", [dot("a", 5, 5), dot("b", 12, 9), dot("c", 19, 5)]);
  check((await messages()).came.filter((t) => t.startsWith("draw")).join() === "draw.patch" && await look(page, () => window.stood.every((e, k) => e === document.querySelector('[data-layer="study:probe"]').children[k]) && window.changes.splice(0).join() === "attributes,b"), "one element moved is one message, and one change of the page", await drawn());
  await does("items", [dot("n", 1, 1), dot("a", 5, 5), dot("m", 8, 1), dot("m2", 9, 1), dot("c", 19, 5), dot("z", 25, 5)]);
  check(await look(page, () => [...document.querySelectorAll('[data-layer="study:probe"] > *')].map((e) => e.dataset.id).join()) === "n,a,m,m2,c,z" && await look(page, () => window.stood[0].isConnected && window.stood[2].isConnected && !window.stood[1].isConnected), "elements added and taken stand in the study's order, the others as they were", await drawn());
  await does("items", [dot("c", 19, 5), dot("a", 5, 5)]);
  check(await look(page, () => [...document.querySelectorAll('[data-layer="study:probe"] > *')].map((e) => e.dataset.id).join()) === "c,a" && await look(page, () => window.stood[0].isConnected), "and in another order are drawn in it", await drawn());
  await messages();
  await does("items", [dot("c", 19, 5), dot("a", 5, 5)]);
  check(!(await messages()).came.some((t) => t.startsWith("draw")), "the same again sends nothing");
}

// ---- what may be in one: built from new elements, whatever it reads as
{
  const words = `<g data-id="&lt;img src=x onerror=alert(1)&gt;"><title>&lt;/title&gt;&lt;script&gt;window.ran=1&lt;/script&gt;</title><text x="3" y="9">&lt;/text&gt;&lt;image href="https://x.example/a.png"/&gt; url(#a)</text></g><g data-id="out"><g data-id="in"/></g>`;
  await does("svg", words);
  check(await look(page, () => { const g = document.querySelector('[data-layer="study:probe"]'); return [...g.querySelectorAll("*")].map((e) => e.localName).join() === "g,text,g,g" && g.firstChild.dataset.id === "<img src=x onerror=alert(1)>" && g.firstChild.dataset.words === '</title><script>window.ran=1</script>' && g.textContent === '</text><image href="https://x.example/a.png"/> url(#a)' && !window.ran; }), "words that read as code are words", await drawn());
  const was = await drawn();
  const FORBIDDEN = ["<script>window.ran=1</script>", '<image href="https://x.example/a.png"/>', '<a href="javascript:window.ran=1"><path d="M0 0H9V9"/></a>', '<path onload="window.ran=1" d="M0 0"/>', '<foreignObject><iframe xmlns="http://www.w3.org/1999/xhtml" src="https://x.example/"/></foreignObject>', '<use href="#overlay"/>', '<g style="background:url(https://x.example/a)"/>', '<g fill="url(#a)"/>', '<g class="ring"/>', '<!DOCTYPE g [<!ENTITY e SYSTEM "https://x.example/">]><text>&e;</text>', "<g><path></g>", "<svg/>"];
  const asked = [];
  page.on("request", (r) => { if (r.url().includes("x.example")) asked.push(r.url()); });
  await expecting(/malformed/, async () => {
    for (const text of FORBIDDEN) { await does("svg", `<g data-id="ok"/>${text}`); check(await drawn() === was, `refused whole, the layer as it was: ${text.slice(0, 40)}`, await drawn()); }
  });
  await expecting(/ignored a message/, async () => {
    const { n } = await says("canvas"), tells = async (what, kind, p) => { await does("tell", [kind, p]); check(await drawn() === was, `refused: ${what}`, await drawn()); };
    await tells("a layer named to leave its own", "draw", { image: n, layer: 'x"],#overlay [id="', kind: "model", svg: "" });
    await tells("a kind there is none of", "draw", { image: n, layer: "probe", kind: "top", svg: "<g/>" });
    await tells("a layer that turned into another kind", "draw", { image: n, layer: "probe", kind: "edit", svg: "<g/>" });
    await tells("a change of a layer never drawn", "draw.patch", { image: n, layer: "never", replace: [], remove: [] });
    await tells("a change holding two elements", "draw.patch", { image: n, layer: "probe", replace: [{ id: "a", svg: '<g data-id="a"/><g/>' }], remove: [] });
    await tells("a change of another id than it says", "draw.patch", { image: n, layer: "probe", replace: [{ id: "a", svg: '<g data-id="b"/>' }], remove: [] });
    await tells("a change whose second element is refused", "draw.patch", { image: n, layer: "probe", replace: [{ id: "a", svg: '<g data-id="a"/>' }, { id: "b", svg: '<g data-id="b" id="b"/>' }], remove: [] });
    for (const [how, p] of Object.entries({ changed: { replace: [{ id: "in", svg: '<g data-id="in"><g/></g>' }], remove: [] }, taken: { replace: [], remove: ["in"] }, "stood under": { replace: [{ id: "q", svg: '<g data-id="q"/>', before: "in" }], remove: [] } }))
      await tells(`an element inside another ${how} by itself`, "draw.patch", { image: n, layer: "probe", ...p });
    await tells("an id twice", "draw.patch", { image: n, layer: "probe", replace: [{ id: "a", svg: '<g data-id="a"/>' }, { id: "b", svg: '<g data-id="b"><g data-id="a"/></g>' }], remove: [] });
  });
  const { n } = await says("canvas");
  await does("tell", ["draw", { image: n - 1, layer: "probe", kind: "model", svg: '<g data-id="old"/>' }]);
  await does("tell", ["draw", { image: n + 1, layer: "probe", kind: "model", svg: '<g data-id="new"/>' }]);
  check(await drawn() === was, "a drawing of another image than the one open is left out, and nothing said of it", await drawn());
  check(!asked.length && await look(page, () => !window.ran), "nothing refused ran, or was fetched", asked);
}

// ---- a picture of pixels
const pixelsOf = () => look(page, () => { const c = document.querySelector('canvas[data-layer="study:probe"]'); if (!c) return null; const read = new OffscreenCanvas(3, 1).getContext("2d", { willReadFrequently: true }); read.drawImage(c, 0, 0); return { data: [...read.getImageData(0, 0, 3, 1).data], wide: c.getBoundingClientRect().width, high: c.getBoundingClientRect().height, shown: c.checkVisibility(), under: !!(c.compareDocumentPosition(document.querySelector("#overlay")) & 4) }; });
{
  const mask = (over) => ({ w: W, h: H, bytes: Uint8Array.from({ length: W * H }, (_, i) => [0, 1, 2][i] ?? 0), palette: [{ colour: "#ff0000", alpha: 1 }, { colour: "#0000ff", alpha: 0.5 }], ...over });
  const sets = async (m) => { await look(page, ({ w, h, bytes, palette }) => window.shellForTests.watched.set({ probe: { do: "mask", with: { w, h, bytes: Uint8Array.from(bytes), palette } } }), { ...m, bytes: [...m.bytes] }); await idle(page); };
  await sets(mask());
  let p = await pixelsOf();
  check(p?.data.slice(0, 8).join() === "0,0,0,0,255,0,0,255" && p.data[10] === 255 && p.data[11] === 128 && p.under, "a mask is each pixel's look, 0 clear, between the image and the shapes", p);
  check(Math.abs(p.wide - 2 * W) < 0.01 && Math.abs(p.high - 2 * H) < 0.01 && p.shown, "over the image, at its zoom", p);
  await zoom(3);
  p = await pixelsOf();
  check(Math.abs(p.wide - 3 * W) < 0.01, "and at the next", p);
  const was = JSON.stringify(p.data);
  // the page's log tells of only so many ignored, so these may go unsaid
  await expecting(/malformed/, async () => {
    for (const [what, m] of Object.entries({ "another width": mask({ w: W - 1, bytes: new Uint8Array((W - 1) * H) }), "fewer bytes": mask({ bytes: new Uint8Array(W * H - 1) }), "a byte of no look": mask({ palette: [{ colour: "#ff0000", alpha: 1 }] }), "a colour that is an address": mask({ palette: [{ colour: "url(a)", alpha: 1 }, { colour: "#0000ff", alpha: 1 }] }), "more than whole": mask({ palette: [{ colour: "#ff0000", alpha: 2 }, { colour: "#0000ff", alpha: 1 }] }) })) {
      await sets(m);
      check(JSON.stringify((await pixelsOf())?.data) === was, `a mask of ${what} is refused, and the one there kept`, await pixelsOf());
    }
  }, { maybe: true });
  await look(page, () => window.shellForTests.page.set({ modelShown: false }));
  check(!(await pixelsOf()).shown, "with the markings off it is not seen");
  await look(page, () => window.shellForTests.page.set({ modelShown: true }));
  check((await pixelsOf()).shown, "and on, it is");
  await does("mask", null);
  check(await pixelsOf() === null, "taken away, it is gone");
}

// ---- what is under the pointer, and the marks round it and round the one selected
{
  await zoom(2);
  await does("over", '<rect data-id="handle" x="28" y="3" width="4" height="4" fill="red" pointer-events="all"/>');
  await does("items", [dot("a", 5, 5), { id: "line", svg: '<path data-id="line" d="M10 12H22" stroke="#00ff00" stroke-width="0.5" fill="none"/>' }, { id: "r", svg: '<g data-id="r"><path d="M28 3H32V7H28Z" fill="#0000ff"/></g>' }, { id: "still", svg: '<circle data-id="still" cx="15" cy="20" r="3" pointer-events="none"/>' }, { id: "none", svg: '<g data-id="none"/>' }]);
  // the handles showing, as while annotating
  const was = await look(page, () => { const was = window.shellForTests.page.get("analysis"); window.shellForTests.page.set({ analysis: "edit" }); return was; });
  await over(30, 5);
  check(await look(page, () => document.querySelector('[data-id="handle"]').checkVisibility()) && (await marked()).join() === "hovered,r", "a handle is no element of the model, and what is under it is found", await marked());
  await look(page, (analysis) => window.shellForTests.page.set({ analysis }), was);
  await over(W - 1, H - 1); await messages();
  await over(5, 5);
  check((await marked()).join() === "hovered,a", "the element under the pointer is marked", await marked());
  await over(16, 14);
  check((await marked()).join() === "hovered,line", "a thin line is, from a few pixels off it", await marked());
  await over(16, 12 + 9 / 2);
  check(!(await marked()).length, "and not from further", await marked());
  await over(15, 20);
  check(!(await marked()).length, "what lets the pointer by is not", await marked());
  await over(30, 5);
  check((await marked()).join() === "hovered,r" && await look(page, () => window.shellForTests.watched.get().ui.hover) === null, "a group is, by a shape in it, the study told nothing", await marked());
  await look(page, () => document.querySelector('[data-layer="study:probe"] [data-id="r"]').setAttribute("opacity", "0"));
  await over(W - 1, H - 1); await over(30, 5);
  check(!(await marked()).length && await look(page, () => window.shellForTests.watched.get().ui.hover) === "r", "one wholly clear is met, with no mark round it, and the study is told", await marked());
  await look(page, () => document.querySelector('[data-layer="study:probe"] [data-id="r"]').removeAttribute("opacity"));
  await over(W - 1, H - 1);
  check(await look(page, () => window.shellForTests.watched.get().ui.hover) === null, "and told as the pointer leaves it");
  await over(30, 5);
  await look(page, () => window.shellForTests.watched.set({ selected: "a" })); await idle(page);
  check(JSON.stringify(await marked()) === '[["selected","a"],["hovered","r"]]', "the one selected is marked beside it", await marked());
  // the logic and the tasks' panel both watch what is selected, each told of it once
  const { sent, came, most } = await messages();
  check(!came.length && !sent.some((t) => t !== "snapshot") && most <= 1, "for which the study is asked nothing, and sends nothing", { sent, came, most });
  // each ring of the page's round an element: where it is, how far clear of the element on the screen, and how it is drawn
  const rings = () => look(page, () => Object.fromEntries([...document.querySelectorAll('[data-layer="marked"] > g')].map((g) => {
    const [edge, r] = g.querySelectorAll("circle"), css = getComputedStyle(r), dark = getComputedStyle(edge), by = (k) => +r.getAttribute(k);
    return [g.dataset.id, { at: [by("cx"), by("cy")].join(), r: +(by("r") * st.zoom).toFixed(2), wide: parseFloat(css.strokeWidth), kept: css.vectorEffect, fill: css.fill, colour: css.stroke, edge: dark.stroke, edged: parseFloat(dark.strokeWidth), under: !!(g.compareDocumentPosition(document.querySelector('[data-layer="study:probe"]')) & 4), ids: g.querySelectorAll("[data-id]").length, all: g.querySelectorAll("*").length }];
  })));
  const mark = await look(page, () => { const t = document.createElement("i"); t.style.color = "var(--gt-ring, var(--mark))"; $("#view").append(t); const c = getComputedStyle(t).color; t.remove(); return c; });
  let { selected: on, hovered: under } = await rings();
  check(on?.at === "5,5" && on.r === 2 * 2 + 4 && on.wide === 2 && on.kept === "non-scaling-stroke" && on.fill === "none" && on.colour === mark && on.under && !on.ids && on.all === 2, "the one selected has a thin ring round it in the Ring colour, clear of it, under what the study draws", { on, mark });
  check(on.edge === "rgb(0, 0, 0)" && on.edged > on.wide, "with a dark edge, to be seen over a bright image", on);
  check(under?.at === "30,5" && under.r === +(Math.hypot(4, 4) / 2 * 2 + 4).toFixed(2) && under.wide < on.wide && under.colour === mark, "and the one under the pointer a thinner one, round its corners", under);
  await zoom(4); await over(W - 1, H - 1);
  check((await rings()).selected.r === 2 * 4 + 4, "as far clear of it at any zoom", await rings());
  await zoom(2);
  await does("items", [dot("a", 7, 6)]);
  on = (await rings()).selected;
  check(on?.at === "7,6" && (await marked()).join() === "selected,a", "moved, its ring moves with it, and one that is gone has none", [on, await marked()]);
  await messages();
  await page.mouse.click(...await screen(7, 6)); await idle(page);
  check(await page.textContent("#status") === '["a",false]' && (await messages()).sent.filter((t) => t === "picked").length === 1, "a click tells the study the element's id", await page.textContent("#status"));
  await page.mouse.click(...await screen(W - 1, H - 1)); await idle(page);
  check(await page.textContent("#status") === "[null,false]", "and one on nothing, none", await page.textContent("#status"));
  await page.mouse.dblclick(...await screen(7, 6)); await idle(page);
  check(await page.textContent("#status") === '["a",true]', "a double click that it was one", await page.textContent("#status"));
  await look(page, () => window.shellForTests.watched.set({ selected: "nobody" })); await idle(page); await over(W - 1, H - 1);
  check(!(await marked()).length, "an id nothing drawn carries marks nothing", await marked());
  const tip = () => look(page, () => { const t = document.querySelector("#tip"); return t.checkVisibility() ? t.textContent : null; });
  await does("svg", '<g data-id="said"><title>What it is</title><circle cx="8" cy="8" r="3" fill="#ff0000"/></g>');
  await over(8, 8);
  check(await tip() === "What it is" && !await look(page, () => document.querySelector("#overlay title")), "an element's title is said in the page's own help, and by nothing of the browser's", await tip());
  await over(W - 1, H - 1);
  check(await tip() === null, "and away from it no longer", await tip());
}

// ---- an element met by how near a point it is, and one that shows the pointer it can be picked
{
  await zoom(4);
  const ringAt = (id, x, y, r, stroke = "#00ff00") => ({ id, svg: `<circle data-id="${id}" cx="${x}" cy="${y}" r="${r}" fill="none" stroke="${stroke}" stroke-width="1" data-near="${x} ${y} ${r} 4" cursor="pointer"/>` });
  await does("items", [ringAt("wide", 10, 12, 8), ringAt("small", 15, 12, 4), ringAt("unseen", 26, 12, 3, "none")]);
  const picked = async (x, y) => { await page.mouse.click(...await screen(x, y)); await idle(page); return JSON.parse(await page.textContent("#status"))[0]; };
  check(await picked(12, 12) === "wide" && await picked(13.5, 12) === "small", "of two, the one whose point is nearer is picked, whichever lies on top", await page.textContent("#status"));
  check(await picked(10, 12 + 8 + 3) === "wide", "as far past it as its least reach", await page.textContent("#status"));
  const cursor = async (x, y) => { await over(x, y); return look(page, ([x, y]) => getComputedStyle(document.elementFromPoint(x, y)).cursor, await screen(x, y)); };
  check(await cursor(2, 12) === "pointer" && await cursor(8, 12) !== "pointer", "the cursor it asks for shows over what of it is drawn", [await cursor(2, 12), await cursor(8, 12)]);
  await over(2, 12);
  check((await marked()).join() === "hovered,wide", "and the pointer on it marks it", await marked());
  await over(26, 12);
  check(!(await marked()).length && await cursor(29, 12) !== "pointer" && await picked(26, 12) === "unseen", "one that draws nothing is picked all the same, with no mark and no cursor", await marked());
  await look(page, () => window.shellForTests.watched.set({ selected: "unseen" })); await idle(page);
  check((await marked()).join() === "selected,unseen", "selected, it has its ring", await marked());
  await does("items", [{ id: "moved", svg: '<g data-id="moved" transform="translate(20 4) scale(2)"><g data-id="turned" transform="rotate(90)"><rect x="1" y="-3" width="2" height="2"/></g></g>' }]);
  await look(page, () => window.shellForTests.watched.set({ selected: "turned" })); await idle(page);
  const [cx, cy, r] = await look(page, () => ["cx", "cy", "r"].map((k) => +document.querySelector('[data-layer="marked"] circle').getAttribute(k)));
  check(Math.hypot(cx - 24, cy - 8) < 1e-6 && Math.abs(r - (Math.hypot(4, 4) / 2 + 1)) < 1e-6, "one in a group moved, turned or larger is ringed where it shows", [cx, cy, r]);
  await look(page, () => window.shellForTests.watched.set({ selected: null })); await idle(page);
}

// ---- a group that keeps its size about its point
{
  await zoom(2);
  await does("items", [{ id: "fixed", svg: '<g data-id="fixed" data-fixed="10 8"><rect x="-5" y="-5" width="10" height="10"/></g>' }, dot("grows", 20, 8)]);
  const at = async () => { const b = await boxOf("fixed"), [x, y] = await screen(10, 8); return { size: [b.width, b.height].map((v) => +v.toFixed(1)).join(), off: Math.hypot(b.left + b.width / 2 - x, b.top + b.height / 2 - y), other: (await boxOf("grows")).width }; };
  const two = await at();
  await messages();
  await zoom(3);
  const three = await at();
  check(two.size === "10,10" && three.size === "10,10" && two.off < 0.6 && three.off < 0.6 && Math.abs(three.other - two.other * 1.5) < 0.1, "a group with a fixed point is as large on the screen at every zoom, about that point", { two, three });
  const { came } = await messages();
  check(!came.length, "and the study draws nothing for it", came);
  await does("items", [{ id: "fixed", svg: '<g data-id="fixed" data-fixed="12 9"><rect x="-5" y="-5" width="10" height="10"/></g>' }, dot("grows", 20, 8)]);
  check((await boxOf("fixed")).width.toFixed(1) === "10.0" && await look(page, () => document.querySelector('[data-id="fixed"]').getAttribute("transform").startsWith("translate(12 9)")), "moved, it stands at its new point", await drawn());
}

// ---- the zooms the study draws otherwise from
{
  await does("items", []);
  await look(page, () => window.shellForTests.watched.set({ probe: null })); await zoom(2);
  const before = await says("zoomed");
  for (const z of [2.5, 3.9, 4, 4.1, 7.9, 9, 8, 7.99, 3]) await zoom(z);
  const told = (await says("zoomed")).slice(before.length);
  check(JSON.stringify(told) === JSON.stringify([{ past: 4, zoom: 4 }, { past: 8, zoom: 9 }, { past: 4, zoom: 7.99 }, { past: null, zoom: 3 }]), "it is told once a crossing, either way, exactly on one counting as past it, with the zoom it came to", told);
}

// ---- the study's looks
{
  await look(page, () => { document.documentElement.dataset.theme = "dark"; }); await idle(page);
  const dark = await says("looks");
  check(JSON.stringify(dark["fx-mark"]) === '{"colour":"#112233","width":1.5}' && dark["fx-pen"].colour === "#ff00ff" && dark["fx-pen"].width === null, "the study has its looks, colour and width", dark);
  await look(page, () => { document.documentElement.dataset.theme = "light"; }); await frames(page, 2); await idle(page);
  check(await look(page, () => document.querySelector('[data-layer="study:lit"] path')?.getAttribute("fill")) === "#445566", "as the theme turns the study draws in the look it has there", await look(page, () => document.querySelector('[data-layer="study:lit"]')?.innerHTML));
  check((await says("looks"))["fx-mark"].colour === "#445566", "and has them again as the theme turns", await says("looks"));
}

// ---- the menu, answered late: read and answered as the page waits on it, never once it is at rest
{
  const now = unsettled(page);
  const menu = () => now.evaluate(() => document.querySelector("#point-menu").hidden ? null : document.querySelector("#point-menu").textContent);
  const answers = async () => { await now.evaluate(() => window.shellForTests.watched.set({ probe: { do: "answers" } })); await idle(page); check(await now.evaluate(() => !window.sent.includes("leave")), "the study answered in its time"); };
  await look(page, () => { window.blocked = []; document.addEventListener("contextmenu", (e) => window.blocked.push(e.defaultPrevented)); });
  const at = await screen(10, 10), asks = async () => {
    await does("waits"); await look(page, () => { window.sent.length = 0; });
    await now.mouse.click(...at, { button: "right" });
    await now.waitForFunction(() => window.sent.includes("menu.at"));
  };
  await asks();
  check(await menu() === null, "until the study answers there is no menu", await menu());
  await answers();
  check(await menu() === "late" && await look(page, () => window.blocked.length === 1 && window.blocked[0]), "it opens when it has, and the browser's own never", await menu());
  await page.keyboard.press("Escape");
  for (const [what, act] of Object.entries({ "a press elsewhere": () => now.mouse.click(5, 5), Escape: () => now.keyboard.press("Escape"), "the wheel over the image": () => now.mouse.wheel(0, 20) })) {
    await asks(); await act(); await answers();
    check(await menu() === null, `${what} before the study has answered, and no menu opens`, await menu());
  }
}

// ---- another image, and the study's drawing again on it
{
  await zoom(2);
  await does("under", '<rect data-id="constant" x="1" y="1" width="3" height="3"/>');
  const { n } = await says("canvas");
  await page.setInputFiles("#file", image); await idle(page);
  await until(page, () => document.querySelector('#overlay [data-id="constant"]'));
  check((await says("canvas")).n > n && await kindOf("under") === "tools", "what a study draws of any image is drawn again over the next one, though nothing it watches changed");
}
await w.end();
