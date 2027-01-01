// A study's 3D drawing over the stack, sent by TestStudy's logic from its worker in the sandbox (req/shell/study/sandbox/drawings/gltf,
// /picking, /voxels, /view-changes, in web/study/sandboxed_stack.js and web/study/image/model3d.js), on the study page: a point
// drawn at a voxel lies on it at every turn; a click gives the element's name; a file with anything of its own is
// refused whole, and so is each message its library would not send; a text beside an element is only text; the logic has every voxel, marks some, and hears of the
// colouring by depth, of the spacing the person sets and of a zoom of the 3D view crossed; and three.js is asked for only once there is something to draw.
//   node web-tests/model3d_driver.mjs [SHOT_DIR]
// How it works: TestStudy's logic is served with lines added that do what the test says in a key of its view state, and
// that runs where a study's does, in the worker of the sandbox's own frame; what is drawn is read off the two canvases,
// the ray-caster's and the drawing's, copied to one that can be read, and where its light sits compared; the
// view is turned by its own camera's fields, and, where a width of a pixel or two is measured, drawn as on a finer screen.
import { check, expecting, idle, image, look, openFromDrive, panel, shot, testStudyFile, until, viewDrawn, world } from "./world.mjs";
import { pw, launch } from "./harness.mjs";
import { pythonStandIn } from "./python_stand_in.mjs";
import { SOFTWARE_3D } from "./engine.mjs";
import { serveSite } from "./site_server.mjs";

const [shots] = process.argv.slice(2);
// one red ball of voxels in the dark, about the middle of the voxel BALL, and in the other channel each voxel its own number
const W = 64, H = 48, Z = 12, BALL = [44, 14, 8];
const ball = (x, y, z) => (Math.hypot(x - BALL[0], y - BALL[1], z - BALL[2]) < 1.8 ? 255 : 0), counted = (x, y, z) => (x * 7 + y * 31 + z * 101) % 251;
const stack = (name) => image.tiff(name, { width: W, height: H, planes: 2 * Z, bps: 1, resolution: [[1, 1], [1, 1]],
  value: (k, x, y) => (k % 2 ? counted : ball)(x, y, k >> 1), description: `ImageJ=1.54f\nimages=${2 * Z}\nchannels=2\nslices=${Z}\nhyperstack=true\nunit=micron\n` });
const STACK = stack("stack.tif"), OTHER = stack("other.tif");
// a voxel's middle, in the stack's pixels and slices
const middle = ([x, y, z]) => [x + 0.5, y + 0.5, z];

// what TestStudy's logic does as told, by the key `order` of its view state, and what it says back in `heard`
// (`says` sends a message past the library the sandbox gives a study, on the port it keeps for itself)
const LOGIC = `let port; const send = MessagePort.prototype.postMessage;
MessagePort.prototype.postMessage = function (...a) { port = this; return send.apply(this, a); };
${testStudyFile("web/logic.js")}`
  .replace("  shell.menu(({ at }) => {\n", (m) => `  shell.menu((under) => { w.set({ menus: [...w.get().study.menus, under] }); return [{ note: "here" }]; });\n  ((offer) => offer)(${m.trimStart().slice("shell.menu(".length)}`)
  .replace("export const viewState = {", (m) => `${m} order: null, heard: null, looks: [], zooms: [], hovers: [], menus: [], framed: [],`)
  .replace("export const watches", "export const zooms3d = [2, 4];\nexport const watches")
  .replace('runtime: ["model"', (m) => m.replace("[", '["study.order", "study.zooms", "study.hovers", "study.menus", "study.framed", "ui.hover", "page.zoomed3d", "page.framed", '))
  .replace("  const w = shell.watched;\n", (m) => `${m}
  const { stack } = shell, layers = {}, looks = [];
  const layer = (o) => (layers[o.layer] ??= stack.layer(o.layer, o.kind ?? "model"));
  const file = ({ elements }) => elements && shell.glb(elements.map(({ line, radius, ...e }) => (line ? { ...e, ...shell.tube(line, line.map(() => radius), { sides: 16 }) } : e)));
  const does = {
    draw(o) { layer(o).whole(file(o)); },
    patch(o) { layer(o).patch(file(o), o.gone); },
    raw(o) { layer(o).whole(o.bytes.slice().buffer); },
    file(o) { return new Uint8Array(file(o)); },
    light(o) { stack.light(o.names); },
    look(o) { stack.look(o.at, o); },
    near(o) { stack.near(o.at, o.reach); },
    note(o) { stack.note(o.text, o.colour); },
    async voxels(o) { const a = stack.voxels(o.c), b = stack.voxels(o.c); return { bytes: await a, one: (await a) === (await b) }; },
    show(o) { stack.show(o.bytes, o.side); },
    says(o) { for (let k = 0; k < (o.times ?? 1); k++) for (const m of o.messages) port.postMessage(m); },
    colours(o) { return o.z.map((z) => stack.colourAt(z)); },
  };
  stack.watch((what) => { looks.push(what === "depth" ? stack.depth : what === "spacing" ? stack.now.spacing : stack.now); w.set({ looks: [...looks] }); });
  w.watch("hover", (s) => s.ui.hover, (h) => w.set({ hovers: [...w.get().study.hovers, h] }));
  w.watch("framed", (s) => s.page.framed, (on) => w.set({ framed: [...w.get().study.framed, on] }));
  w.watch("zoomed", (s) => s.page.zoomed3d, (z) => w.set({ zooms: [...w.get().study.zooms, z] }));
  w.watch("order", (s) => s.study.order, async (o) => { if (o) w.set({ heard: { n: o.n, said: await does[o.do](o) } }); });
`);
for (const put of ["= { order: null", '["study.order"', "const does = {"]) if (!LOGIC.includes(put)) throw new Error(`TestStudy's logic took no ${put}`);

// its tasks' panel gives the test the area it is on
const TASKS = testStudyFile("web/ground-truth-tasks/tasks.js").replace("AREAS = shell.tasks.areas;", "AREAS = globalThis.areas = shell.tasks.areas; globalThis.sights = shell.view;");
if (!TASKS.includes("globalThis.areas")) throw new Error("TestStudy's tasks gave no areas");

const { origin, server } = await serveSite({
  "/web/python_worker.js": pythonStandIn(`postMessage({ type: "ready", info: {} });
onmessage = ({ data: m }) => { if (m.type === "open") postMessage({ type: "held" }); };`),
  "/web/vendor/wheels.json": "[]",
});
const browser = await launch(pw), w = world(browser, origin);
w.site.withoutGoogleClient();
w.studies.edit("teststudy", (m) => ({ ...m,
  channels: [{ name: "Ball", colour: "#ff0000", shown: true }, { name: "Counted", colour: "#0000ff", shown: false }],
  view: { render: "brightest", upper: 1, stretch: false } }));
w.studyFolder("teststudy").saysStudy({ spacing: { um: 1, by: "the owner" } });
const page = await w.device().with(SOFTWARE_3D).drawsTestStudyIn3d().servesTestStudyFile("web/logic.js", LOGIC).servesTestStudyFile("web/ground-truth-tasks/tasks.js", TASKS).opens("teststudy");
const asked = [];
page.on("request", (r) => { if (/three/.test(r.url())) asked.push(new URL(r.url())); });

// the logic does it, and all it sent has been taken
let orders = 0;
async function told(what) {
  const n = ++orders;
  await look(page, (o) => window.shellForTests.watched.set({ order: o }), { ...what, n });
  await until(page, (n) => window.shellForTests.watched.get().study.heard?.n === n, n);
  await idle(page); await viewDrawn(page);
  return look(page, () => window.shellForTests.watched.get().study.heard.said);
}
const draws = (elements, layer = "marks", kind) => told({ do: "draw", layer, kind, elements });
const turned = async (yaw, pitch, zoom = 1) => { await look(page, ([y, p, z]) => { const v = window.shellForTests.viewer.three; v.S.rot = v.facing(y, p); v.S.dist = v.FIT_DIST / z; v.redraw(); }, [yaw, pitch, zoom]); await viewDrawn(page); };
// a canvas's light in one channel (0 red, 1 green, 2 blue): how much, in how many of its pixels, and where its middle is, in the page's pixels from
// the view's top left
const light = (canvas, c) => look(page, ([canvas, c]) => {
  const gl = document.querySelector(canvas), box = document.querySelector("#v3-stage").getBoundingClientRect();
  if (!gl) return { sum: 0, at: [0, 0] };
  const flat = Object.assign(document.createElement("canvas"), { width: gl.width, height: gl.height }), g = flat.getContext("2d");
  g.drawImage(gl, 0, 0);
  const d = g.getImageData(0, 0, gl.width, gl.height).data;
  let sum = 0, x = 0, y = 0, lit = 0;
  for (let i = 0; i < d.length; i += 4) { const v = d[i + c] * d[i + 3] / 255; sum += v; lit += v > 64; x += v * (i / 4 % gl.width + 0.5); y += v * (Math.floor(i / 4 / gl.width) + 0.5); }
  return { sum, lit, at: [x / sum * box.width / gl.width, y / sum * box.height / gl.height] };
}, [canvas, c]);
// the drawing's colour at a place of the view, red, green, blue and how opaque, each to 255
const colourAt = (at) => look(page, ([x, y]) => {
  const gl = document.querySelector("#v3-model"), box = gl.getBoundingClientRect(), flat = Object.assign(document.createElement("canvas"), { width: gl.width, height: gl.height }), g = flat.getContext("2d");
  g.drawImage(gl, 0, 0);
  return [...g.getImageData(Math.floor(x * gl.width / box.width), Math.floor(y * gl.height / box.height), 1, 1).data];
}, at);
// where a point of the stack is in the view, by drawing one there
async function placeOf(p) {
  await draws([{ id: "probe", colour: "#00ff00", points: [p], pick: false }], "probe");
  const { at } = await light("#v3-model", 1);
  await draws(null, "probe");
  return at;
}
const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const onPage = async ([x, y]) => { const b = await page.locator("#v3-stage").boundingBox(); return [b.x + x, b.y + y]; };
const selected = () => look(page, () => window.shellForTests.watched.get().ui.selected);
const unselected = () => look(page, () => window.shellForTests.watched.set({ selected: null }));
const clicks = async (at) => { await page.mouse.click(...await onPage(at)); await idle(page); return selected(); };
// the view drawn with so many of the canvas's pixels to one of the page's
const finely = async (n) => { await look(page, (n) => { Object.defineProperty(window, "devicePixelRatio", { value: n, configurable: true }); window.shellForTests.viewer.three.redraw(); }, n); await viewDrawn(page); };
const away = async () => { await page.mouse.move(...await onPage([4, 4])); await idle(page); await viewDrawn(page); };
const texts = () => look(page, () => [...document.querySelectorAll(".v3-words > *")].filter((t) => !t.hidden).map((t) => ({ text: t.textContent, inside: t.children.length })));

if (!await look(page, () => !!document.createElement("canvas").getContext("webgl2"))) { console.log("no WebGL2 here"); process.exit(2); }
await openFromDrive(page, STACK);
await idle(page);

// ---- the library
check(!asked.length && !await page.$("#v3-model"), "with nothing drawn over the stack, three.js is not asked for", asked.map(String));

// ---- an element on its voxel, whichever way the stack is turned
await draws([{ id: "ball", colour: "#00ff00", points: [middle(BALL)] }]);
check(asked.length > 0 && asked.every((u) => u.origin === origin), "it is asked for by the first drawing, of the site itself", asked.map(String));
// a surface's middle is found to a fraction of a pixel; a point is drawn from a whole pixel of the canvas on some engines,
// so it may lie half a one off each way
const HALF = 0.5 / SOFTWARE_3D.deviceScaleFactor, [bx, by, bz] = middle(BALL);
const shapes = [["surface", { line: [[bx - 0.1, by, bz], [bx + 0.1, by, bz]], radius: 1.5 }, 1], ["point", { points: [[bx, by, bz]] }, Math.hypot(HALF, HALF)]];
for (const [shape, element, within] of shapes) {
  await draws([{ id: "ball", colour: "#00ff00", ...element }]);
  for (const how of [[0, 0, 1], [0.7, -0.5, 1], [2.4, 0.6, 1.5]]) {
    await turned(...how);
    const voxel = await light("#v3-gl", 0), mark = await light("#v3-model", 1);
    check(voxel.sum > 0 && mark.sum > 0 && far(voxel.at, mark.at) <= within, `turned ${how}, a ${shape} drawn at a voxel lies on it`, { voxel, mark });
  }
}
await shot(page, shots, "point");

// ---- picking
await turned(0.7, -0.5);
const at = (await light("#v3-model", 1)).at;
check(await clicks([at[0] + 40, at[1]]) === null, "a click beside an element selects nothing");
check(await clicks([at[0] + 3, at[1]]) === "ball", "a click on an element selects it, by the study's name for it", await selected());
await away();
{
  const ringed = await light("#v3-model", 0);
  check(ringed.sum > 0 && far(ringed.at, at) < 1.5, "the page marks the one selected, about it", { ringed, at });
  // a ring of the page's is as wide as the pixels it takes round the point say, which is seven pixels across
  await finely(2);
  const wide = async () => Math.sqrt((await light("#v3-model", 0)).lit / 2 ** 2 / Math.PI + 3.5 ** 2) - 3.5, chosen = await wide();
  await unselected();
  await page.mouse.move(...await onPage(at)); await idle(page); await viewDrawn(page);
  const under = await wide();
  check(Math.abs(chosen - 2) < 0.5 && under > 0.5 && under < chosen - 0.4, "by a thin ring, thinner yet round the one under the pointer", { chosen, under });
  await finely(SOFTWARE_3D.deviceScaleFactor);
  await away();
}
await viewDrawn(page);
check((await light("#v3-model", 0)).sum === 0, "and no longer once nothing is");

// ---- what the pointer is on, told as it changes, and the right-click menu there
{
  const said = (key) => look(page, (key) => window.shellForTests.watched.get().study[key], key), before = (await said("hovers")).length;
  for (const by of [0, 1, 40]) { await page.mouse.move(...await onPage([at[0] + by, at[1]])); await viewDrawn(page); await idle(page); }
  check(JSON.stringify((await said("hovers")).slice(before)) === JSON.stringify(["ball", null]), "the logic is told of the element the pointer comes to, and as it leaves it", await said("hovers"));
  for (const by of [0, 4000]) { const [x, y] = await onPage(by ? [4, 4] : at); await page.mouse.click(x, y, { button: "right" }); await idle(page); }
  const [on, beside] = await said("menus"), [mx, my, mz] = middle(BALL);
  check(on?.id === "ball" && Math.hypot(on.at.x - mx, on.at.y - my, on.at.z - mz) < 1, "a right-click over the stack asks the study's menu of the element there, at its place in the stack", on);
  check(beside?.id === null && beside.at === null, "and beside the stack of nothing, at no place", beside);
  await page.keyboard.press("Escape");
}

// ---- looked at from the side
{
  await told({ do: "look", at: { x: BALL[0] + 0.5, y: BALL[1] + 0.5, z: BALL[2] }, half: 6, along: 0.4 });
  const box = await page.locator("#v3-stage").boundingBox(), mark = await light("#v3-model", 1), { up, clip, hx } = await look(page, () => { const { S, half } = window.shellForTests.viewer.three; return { up: S.rot[2][2], clip: S.clip, hx: half[0] }; });
  check(far(mark.at, [box.width / 2, box.height / 2]) < 2 && Math.abs(up) < 0.01, "the logic has a point of the stack looked at from the side, in the middle of the view", { mark, up });
  check(Math.abs((clip[2] - clip[0]) / (2 * hx) * W - 12) < 0.1, "the stack cut to the box about it", clip);
  await look(page, () => window.shellForTests.viewer.three.fit());
  await turned(0.7, -0.5);
}

// ---- elements changed, by name
const OTHERS = [10, 30, 3];
await draws([{ id: "ball", colour: "#00ff00", points: [middle(BALL)] }, { id: "still", colour: "#0000ff", points: [middle([20, 40, 3])] }]);
{
  const still = await light("#v3-model", 2);
  await told({ do: "patch", layer: "marks", elements: [{ id: "ball", colour: "#00ff00", points: [middle(OTHERS)] }] });
  const moved = await light("#v3-model", 1), same = await light("#v3-model", 2);
  check(far(moved.at, at) > 50 && far(same.at, still.at) < 0.1 && Math.abs(same.sum - still.sum) < 1, "an element drawn anew moves, the others as they were", { at, moved, still, same });
  check(await clicks(moved.at) === "ball" && await clicks(at) === null, "and is picked where it is, no more where it was");
  // several marked at once, as the study says
  await told({ do: "light", names: ["ball", "still"] });
  await away();
  const both = (await light("#v3-model", 0)).sum;
  await told({ do: "light", names: ["still"] });
  const one = (await light("#v3-model", 0)).sum;
  await told({ do: "light", names: [] });
  check(Math.abs(both - 2 * one) < 0.15 * both && one > 0 && (await light("#v3-model", 0)).sum === 0, "the elements the study says are marked as the one selected is", { both, one });
  await told({ do: "patch", layer: "marks", elements: null, gone: ["ball"] });
  check((await light("#v3-model", 1)).sum === 0 && await clicks(moved.at) === null && (await light("#v3-model", 2)).sum > 0, "one taken away is neither drawn nor picked, the others still");
}

// ---- how wide a point is, and a colour along a line
await turned(0, 0);
{
  const green = (more) => draws([{ id: "dot", colour: "#00ff00", points: [middle(BALL)], ...more }]);
  await green({ size: 12 });
  const small = (await light("#v3-model", 1)).sum;
  await green({ size: 48 });
  const wide = await light("#v3-model", 1);
  await turned(0, 0, 2);
  const nearer = await light("#v3-model", 1);
  check(Math.abs(wide.sum / small - 16) < 2 && Math.abs(nearer.sum / wide.sum - 1) < 0.02, "a point is as wide on the screen as its file says, however near the stack is", { small, wide, nearer });
  await turned(0, 0);
  await draws([{ id: "line", colour: "#ffffff", colours: ["#ff0000", "#00ff00"], lines: [[4, 24, 2], [60, 24, 2]] }]);
  const from = await light("#v3-model", 0), to = await light("#v3-model", 1);
  check(from.sum > 0 && to.at[0] - from.at[0] > 40 && Math.abs(to.at[1] - from.at[1]) < 2, "a line runs from one colour to another along it", { from, to });
}

// ---- surfaces
{
  const tube = (id, colour, z, more) => ({ id, colour, line: [[5, 24, z], [59, 24, z]], radius: 6, ...more }), mid = await placeOf([32, 24, 5]);
  await draws([tube("low", "#0000ff", 10), tube("high", "#00ff00", 2)]);
  const [r, g, b, a] = await colourAt(mid);
  check(r < 8 && g > 240 && b < 8 && a === 255, "the nearer of two surfaces hides the other, and one that faces the eye shows its own colour", [r, g, b, a]);
  // down from its middle to its edge
  const down = (await Promise.all(Array.from({ length: 50 }, (_, k) => colourAt([mid[0], mid[1] + 2 * k])))).filter((c) => c[3] === 255).map((c) => c[1]);
  check(down.every((v, k) => !k || v <= down[k - 1]) && down.at(-1) < 160 && down.at(-1) > 90, "and it darkens as it turns away, by half at the edge", down);
  await shot(page, shots, "surfaces");
  check(await clicks(mid) === "high", "and is the one picked");
  // what no click takes, over it; and one wholly clear, there to be picked
  await draws([{ ...tube("area", "#0000ff", 0), pick: false }, tube("high", "#00ff00", 2)]);
  await unselected();
  check(await clicks(mid) === "high", "an element not to be picked blocks none behind it", await selected());
  await draws([tube("clear", "#0000ff", 0, { opacity: 0 }), tube("high", "#00ff00", 2)]);
  await unselected(); await away();
  const [, seen] = await colourAt(mid);
  check(seen > 240 && await clicks(mid) === "clear", "a wholly clear one is not seen, and is picked", [seen, await selected()]);
  await unselected(); await away();
  // two clear tubes that meet in the middle, one over the other there
  await draws([tube("one", "#00ff00", 2, { opacity: 0.5, line: [[5, 24, 2], [34, 24, 2]] }), tube("two", "#00ff00", 2, { opacity: 0.5, line: [[30, 24, 2], [59, 24, 2]] })]);
  const alphas = await Promise.all([[15, 24, 2], [32, 24, 2], [50, 24, 2]].map(async (_, k) => (await colourAt([mid[0] + (k - 1) * 60, mid[1]]))[3]));
  check(alphas.every((v) => Math.abs(v - 128) <= 3), "a clear surface is as clear as it says, its far side not showing through it, and no darker where two meet", alphas);
  await shot(page, shots, "joint");
}

// ---- lines as wide as they say, and by how far what they stand for reaches (web/study/image/strokes3d.js)
{
  // how much is drawn down the view at x, from one offset of `y` to another: a line's width by how opaque it is
  const drawnDown = ([x, y], bands) => look(page, ([x, y, bands]) => {
    const gl = document.querySelector("#v3-model"), k = gl.width / gl.getBoundingClientRect().width, flat = Object.assign(document.createElement("canvas"), { width: gl.width, height: gl.height }), g = flat.getContext("2d", { willReadFrequently: true });
    g.drawImage(gl, 0, 0);
    return bands.map(([from, to]) => {
      const a = Math.round((y + from) * k), n = Math.round((y + to) * k) - a, d = g.getImageData(Math.floor(x * k), a, 1, n).data;
      let sum = 0; for (let i = 0; i < n; i++) sum += d[4 * i + 3] / 255;
      return +(sum / k).toFixed(2);
    });
  }, [x, y, bands]);
  const line = (id, more, y = 24) => ({ id, colour: "#00ff00", lines: [[5, y, 2], [32, y, 2], [32, y, 2], [59, y, 2]], ...more });
  await draws(null);
  // seen from straight above, a place of the slice is as far along each way as these two say
  const [low, high] = [await placeOf([10, 10, 2]), await placeOf([50, 40, 2])], placed = (x, y) => [low[0] + (high[0] - low[0]) * (x - 10) / 40, low[1] + (high[1] - low[1]) * (y - 10) / 30];
  const mid = placed(20, 24), R = mid[1] - placed(20, 20)[1], close = (v, to) => Math.abs(v - to) < 0.25 * to + 0.1;
  for (const [width, zoom] of [[3, 1], [8, 1], [8, 2]]) {
    await turned(0, 0, zoom);
    await draws([line("wide", { width })]);
    const { at } = await light("#v3-model", 1), [got] = await drawnDown(at, [[-20, 20]]);
    check(close(got, width), `a line said to be ${width} px wide is, on the screen, the stack ${zoom} times as near`, got);
  }
  await turned(0, 0);
  // one that reaches 4 of the stack's pixels: a wall each side, the line faint between
  const reaching = (id, y, more) => line(id, { radii: [4, 4, 4, 4], width: 1.1, opacity: 0.8, ...more }, y), parts = [[-R - 6, -R + 6], [-R + 6, -6], [-6, 6], [6, R - 6], [R - 6, R + 6]];
  await draws([reaching("one", 24)]);
  const [above, , inner, , below] = await drawnDown(mid, parts), between = (await drawnDown(mid, parts)).filter((_, k) => k % 2);
  check(R > 20 && close(above, 0.8) && close(below, 0.8) && close(inner, 0.36), "a line that says how far it reaches is drawn as an outline there, the line faint in it", { R, above, inner, below });
  await shot(page, shots, "outline");
  check(between.every((v) => v < 0.4 * R), "what is under it is seen through", between);
  const A = Math.PI / 8, [round] = await drawnDown(placed(5 - 4 * Math.cos(A), 24), [[-R * Math.sin(A) - 2, -R * Math.sin(A) + 2]]);
  check(round > 0.8, "its end is round", { round, R });
  // and rings along it, one at its middle, seen where neither the line nor a wall is, once it is wide enough for them
  const ring8th = async (r) => (await drawnDown(placed(32 - r * Math.SQRT1_2, 24), [[-R * r / 4 * Math.SQRT1_2 - 1.5, -R * r / 4 * Math.SQRT1_2 + 1.5]]))[0];
  const ringed8th = await ring8th(4);
  await draws([reaching("one", 24, { radii: [4, 4, 4, 4].map((r) => (r * 5) / R) })]);
  const bare8th = await ring8th(20 / R);
  check(ringed8th > 0.3 && ringed8th < 1 && bare8th < 0.1, "rings stand along it, and along none under 6 px", { ringed8th, bare8th, R });
  // a second one over half of it: neither's wall is inside the other, whose own line is where the first one's was
  await draws([reaching("one", 24), reaching("two", 28)]);
  const both = await drawnDown(mid, [[-R - 6, -R + 6], [R - 6, R + 6], [2 * R - 6, 2 * R + 6]]);
  check(close(both[0], 0.8) && close(both[1], 0.36) && close(both[2], 0.8), "where two meet their walls are one outline", both);
  await shot(page, shots, "outlines");
  // far enough away to be thin
  await draws([reaching("one", 20, { width: 4, radii: [1, 1, 1, 1] }), reaching("two", 28, { width: 4, radii: [1, 1, 1, 1] })]);
  await turned(0, 0, 0.12);
  const { at: small } = await light("#v3-model", 1), [thin] = await drawnDown(small, [[-16, 16]]);
  check(close(thin, 2 * 4 * 0.8), "and too thin on the screen for one, each is its line alone, as strong as it says", thin);
  await turned(0, 0);
  await draws([reaching("one", 24)]);
  check(await clicks(mid) === "one", "it is picked at its line");
  await unselected(); await away();
  // a ring, hollow, and no smaller than what it stands for
  const ring = (more) => draws([{ id: "ring", colour: "#00ff00", points: [[20, 24, 2]], size: 17, ring: 2, ...more }]);
  await ring();
  const hollow = await drawnDown(mid, [[-12, -4], [-4, 4], [4, 12]]);
  check(hollow[1] < 0.1 && close(hollow[0], 2) && close(hollow[2], 2), "a point said to be a ring is one, hollow", hollow);
  await ring({ radii: [4] });
  const wider = await drawnDown(mid, [[-R - 6, -R + 6], [-R + 6, R - 6], [R - 6, R + 6]]);
  check(wider[1] < 0.1 && close(wider[0], 2) && close(wider[2], 2), "and one that says how far it reaches is as wide as that", { R, wider });

  // ---- the rest dimmed about a place of the stack
  await draws([line("far", { width: 4 }, 44), line("near", { width: 4 }, 24)]);
  await draws([line("handle", { width: 4, colour: "#0000ff" }, 40)], "handles", "tools");
  const strong = () => Promise.all([mid, placed(20, 44), placed(20, 40), placed(56, 24)].map(async (p) => (await drawnDown(p, [[-6, 6]]))[0]));
  // as a person sees it, all that is over the stack and under the drawing with it: the handle's middle, and the view's corner
  const onScreen = async ([x, y]) => {
    const { left, top } = await look(page, () => { const r = document.querySelector("#v3-stage").getBoundingClientRect(); return { left: r.left, top: r.top }; });
    const png = (await page.screenshot({ clip: { x: left + x, y: top + y, width: 1, height: 1 } })).toString("base64");
    return look(page, async (png) => { const i = new Image(); i.src = `data:image/png;base64,${png}`; await i.decode(); const g = document.createElement("canvas").getContext("2d"); g.drawImage(i, 0, 0); return [...g.getImageData(0, 0, 1, 1).data].slice(0, 3); }, png);
  };
  const eyed = async () => ({ handle: (await onScreen(placed(20, 40)))[2], corner: Math.max(...await onScreen([8, 8])) });
  const plain = await strong(), lightly = await eyed();
  await told({ do: "near", at: { x: 20, y: 24, z: 2 }, reach: 2 });
  const dimmed = await strong();
  check(plain.every((v) => close(v, 4)) && close(dimmed[0], 4) && dimmed[1] < 1.2 && close(dimmed[2], 4), "what is far from the place the study keeps clear is dimmed, its tools never", { plain, dimmed });
  check(close(dimmed[3], 4), "what comes near it is clear along all of itself", dimmed);
  const darkly = await eyed();
  check(lightly.handle > 100 && darkly.handle === lightly.handle && darkly.corner < 0.5 * lightly.corner, "the stack and what is about it darken under the drawing, not over it", { lightly, darkly });
  await shot(page, shots, "dimmed");
  await told({ do: "near", at: null, reach: 0 });
  check((await strong()).every((v) => close(v, 4)), "and no more once it lets go");
  check(JSON.stringify(await eyed()) === JSON.stringify(lightly), "nor is the stack darker", await eyed());
  await draws(null, "handles");

  // ---- a line at the corner
  await told({ do: "note", text: "wrong <b>stack</b>?", colour: "#e8b04a" });
  check(JSON.stringify(await texts()) === JSON.stringify([{ text: "wrong <b>stack</b>?", inside: 0 }]), "the study's line at the view's corner is written as it is", await texts());
  await told({ do: "note", text: null });
  check(!(await texts()).length, "and goes");

  // ---- several texts along an element
  await draws([line("many", { width: 3, labels: [{ at: [5, 24, 2], text: "a" }, { at: [32, 24, 2], text: "b" }, { at: [59, 24, 2], text: "c" }] })]);
  const says = async ([x, y]) => { await page.mouse.move(...await onPage([x, y])); await viewDrawn(page); return look(page, () => { const t = document.querySelector(".v3-words > :not(.v3-note)"), b = document.querySelector("#v3-stage").getBoundingClientRect(); return { text: t.textContent, left: t.getBoundingClientRect().left - b.left }; }); };
  const first = await says(placed(9, 24)), last = await says(placed(50, 24));
  check(first.text === "a" && last.text === "c" && Math.abs(last.left - first.left - (placed(50, 24)[0] - placed(9, 24)[0])) < 3, "of an element's several texts the one nearest the pointer is written, beside the place of it nearest", { first, last });
  await away();
}

// ---- a text beside an element
const SAYS = '<b onclick="x()">3.1 µm</b>';
await draws([{ id: "ball", colour: "#00ff00", points: [middle(BALL)], label: SAYS }]);
check(JSON.stringify(await texts()) === JSON.stringify([{ text: SAYS, inside: 0 }]), "an element's text is written as it is, no markup of it read", await texts());
await shot(page, shots, "label");

// ---- a file with something of its own
{
  const good = await told({ do: "file", elements: [{ id: "x", colour: "#00ff00", points: [middle(OTHERS)] }] });
  const was = await light("#v3-model", 1), bytes = Object.values(good), size = bytes[12] + 256 * bytes[13];
  // the same length, one of its keys now naming pictures
  const bad = [...bytes.slice(0, 20), ...new TextEncoder().encode(new TextDecoder().decode(Uint8Array.from(bytes.slice(20, 20 + size))).replace('"meshes"', '"images"')), ...bytes.slice(20 + size)];
  const raw = (list) => look(page, (l) => { window.fileForTest = Uint8Array.from(l); }, list);
  const sends = async (list) => { await raw(list); const n = ++orders; await look(page, (n) => window.shellForTests.watched.set({ order: { do: "raw", layer: "marks", n, bytes: window.fileForTest } }), n); await until(page, (n) => window.shellForTests.watched.get().study.heard?.n === n, n); await idle(page); await viewDrawn(page); };
  const more = await expecting(/draw3d: malformed/, async () => { await sends(bad); return light("#v3-model", 1); });
  check(far(more.at, was.at) < 0.1 && more.sum === was.sum && (await texts()).length === 1, "a file refused changes nothing of what is drawn", { was, more });
  await sends(bytes);
  check(far((await light("#v3-model", 1)).at, was.at) > 20 && !(await texts()).length, "and the file as it was is drawn, in place of the rest and its text");
}

// ---- what shows of it, as every layer does (req/shell/image/layers)
{
  const { at } = await light("#v3-model", 1), shows = async (on) => { await look(page, (modelShown) => window.shellForTests.page.set({ modelShown }), on); await viewDrawn(page); };
  await draws([{ id: "tool", colour: "#0000ff", points: [middle([20, 40, 3])] }], "tool", "tools");
  await unselected(); await shows(false);
  check((await light("#v3-model", 1)).sum === 0 && (await light("#v3-model", 2)).sum > 0 && await clicks(at) === null, "with the model hidden its layer is neither drawn nor picked, and the tools' still is");
  await shows(true);
  check((await light("#v3-model", 1)).sum > 0 && await clicks(at) === "x", "and it comes back");
  await unselected(); await draws(null, "tool");
}

// ---- the part of the stack shown, cut to its left half: the drawing is cut with it
{
  const cut = async (on) => { await look(page, (on) => { const { S, half: [hx, hy] } = window.shellForTests.viewer.three; S.clip = on ? [-hx, -hy, 0, hy] : null; }, on); await viewDrawn(page); };
  await draws([{ id: "right", colour: "#00ff00", points: [middle(BALL)], label: "right" }, { id: "left", colour: "#0000ff", points: [middle(OTHERS)], label: "left" }]);
  await cut(true);
  check((await light("#v3-model", 1)).sum === 0 && (await light("#v3-model", 2)).sum > 0 && (await texts()).map((t) => t.text).join() === "left", "what is cut away with the stack is not drawn, nor its text", await texts());
  await cut(false);
  check((await light("#v3-model", 1)).sum > 0 && (await texts()).length === 2, "and is, with the whole stack shown");
}

// ---- the area the walk is on, framed alone from straight above (req/shell/analysis/area-key)
{
  const on = async (box) => { await panel(page, "tasks").evaluate((box) => globalThis.areas.current(box), box); await idle(page); await viewDrawn(page); };
  const seen = () => look(page, () => { const { S, half: [hx, hy], facing } = window.shellForTests.viewer.three; return { clip: S.clip && [S.clip[0] / hx, S.clip[1] / hy, S.clip[2] / hx, S.clip[3] / hy].map((v) => +v.toFixed(2)), above: JSON.stringify(S.rot) === JSON.stringify(facing(0, 0)) }; });
  await turned(0.4, 0.2);
  await on([0, 0, W / 2, H / 2]);
  check(JSON.stringify(await seen()) === JSON.stringify({ clip: [-1, 0, 0, 1], above: true }), "an area of the image's upper left quarter shows it alone in 3D, from straight above", await seen());
  await turned(0.4, 0.2);
  await page.keyboard.press("r"); await viewDrawn(page);
  check(JSON.stringify(await seen()) === JSON.stringify({ clip: [-1, 0, 0, 1], above: true }), "the view put back is the area's", await seen());
  await on(null);
  check((await seen()).clip === null, "with no area the whole stack shows", await seen());
  const framed = await look(page, () => window.shellForTests.watched.get().study.framed);
  check(JSON.stringify(framed) === "[false,true,false]", "the study is told as its area comes to be alone in view, and no longer is", framed);
  await turned(0.4, 0.2);
  await page.keyboard.press("r"); await viewDrawn(page);
  check(JSON.stringify(await seen()) === JSON.stringify({ clip: null, above: true }), "and is what the view is put back to", await seen());
  // an area worked over the image in 3D, whichever view was on
  const view = () => look(page, () => { const { page } = window.shellForTests; return [page.get("imageView"), page.get("flat")].join(); }), was = await view();
  await page.click("#swap-key"); await idle(page);
  const chosen = await view();
  const worked = async (box, how) => { await panel(page, "tasks").evaluate(([area, how]) => globalThis.areas.current(area, 0.9, how), [box, how]); await idle(page); return view(); };
  const kept = await worked([0, 0, W / 2, H / 2]);
  await worked(null);
  const plain = await worked([0, 0, W / 2, H / 2], { plain: true });
  await worked(null);
  check(chosen === ",true" && kept === chosen && plain === was && await view() === chosen, "a study may have its area shown over the image in 3D, the view chosen back after", { chosen, kept, plain, after: await view() });
  await panel(page, "tasks").evaluate(() => globalThis.sights.plain()); await idle(page);
  check(await view() === was, "and may show it so with no area", await view());
  await viewDrawn(page);
  await turned(0, 0);
}

// ---- the voxels
{
  const { bytes, one } = await told({ do: "voxels", c: 1 }), all = Object.values(bytes ?? {});
  let k = 0, wrong = all.length === W * H * Z ? 0 : -1;
  if (!wrong) for (let z = 0; z < Z; z++) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (all[k++] !== counted(x, y, z)) wrong++;
  check(wrong === 0 && one, "the logic has every voxel of a channel, its one copy given to whoever asks again", { wrong, one, n: all.length });
  // the first slices marked, the ball in none of them
  const shows = async (side, n = W * H * Z) => { const order = ++orders; await look(page, ([side, n, filled, order]) => window.shellForTests.watched.set({ order: { do: "show", n: order, side, bytes: side && new Uint8Array(n).fill(255, 0, filled) } }), [side, n, W * H * 5, order]);
    await until(page, (n) => window.shellForTests.watched.get().study.heard?.n === n, order); await idle(page); await viewDrawn(page); return (await light("#v3-gl", 0)).sum; };
  const lit = (await light("#v3-gl", 0)).sum, inside = await shows("inside"), outside = await shows("outside");
  const kept = await expecting(/stack\.mask: malformed/, () => shows("inside", W * H * Z - 1)), cleared = await shows(null);
  check(lit > 0 && inside < lit / 20 && outside > lit * 0.9 && kept === outside && cleared === lit, "the voxels the logic marks are the ones shown, or hidden, and a mask of another size is refused", { lit, inside, outside, kept, cleared });
}

// ---- messages the library never sends
{
  const { v, image: n } = await look(page, async () => ({ v: (await import("/web/sandbox/protocol.js")).VERSION, image: window.shellForTests.watched.get().study.looks.at(-1).image }));
  const file = { image: n, layer: "marks", kind: "model", glb: null }, patch = { image: n, layer: "marks", glb: null, remove: [] }, plane = { image: n, c: 1, z: 0 };
  const cases = [
    ["draw3d", { ...file, layer: "a b" }, "malformed"], ["draw3d", { ...file, kind: "other" }, "malformed"], ["draw3d", { ...file, kind: "tools" }, "malformed"],
    ["draw3d", { ...file, glb: [1, 2] }, "malformed"], ["draw3d", { ...file, at: 1 }, "malformed"],
    ["draw3d.patch", { ...patch, layer: "none" }, "nothing to change yet"], ["draw3d.patch", { ...patch, remove: [1] }, "malformed"], ["draw3d.lit", { image: n, names: [null] }, "malformed"],
    ["stack.plane", plane, "not the study's to change"], ["stack.plane", { ...plane, c: 2 }, "malformed"], ["stack.plane", { ...plane, z: Z }, "malformed"], ["stack.plane", { ...plane, z: -1 }, "malformed"],
    ["stack.mask", { image: n, side: "inside", bytes: null }, "malformed"],
    // of an image that is gone: nothing wrong, and nothing done
    ["draw3d", { ...file, image: n + 1 }, null], ["draw3d.patch", { ...patch, image: n + 1, remove: ["x"] }, null],
  ];
  const was = await light("#v3-model", 1), said = [], hears = (m) => { const [, what] = /ignored a message: (.*)/.exec(m.text()) ?? []; if (what) said.push(what); };
  page.on("console", hears);
  await expecting(/ignored a message/, () => told({ do: "says", messages: cases.map(([t, p], k) => ({ v, t, p, ...(t === "stack.plane" && { id: 1e6 + k }) })) }));
  page.off("console", hears);
  // a request refused by its handler is answered a moment after the messages beside it
  check(JSON.stringify(said.sort()) === JSON.stringify(cases.flatMap(([t, , why]) => (why ? [`${t}: ${why}`] : [])).sort()), "each message a study's library would not send is ignored, and why is said", said);
  check((await light("#v3-model", 1)).sum === was.sum, "and none changes what is drawn");
  const more = await expecting(/draw3d: too long/, async () => { for (let k = 0; k < 20; k++) await draws([{ id: "x", colour: "#0000ff", points: [middle(OTHERS)] }], `layer${k}`); return light("#v3-model", 2); });
  check(more.sum > 0, "a drawing has only so many layers", more);
}

// ---- the colouring by depth
{
  const looks = () => look(page, () => window.shellForTests.watched.get().study.looks), before = await looks();
  check(before.length === 1 && before[0].W === W && before[0].Z === Z && before[0].C === 2, "the logic is told of the image once, and of no colouring by depth where there is none", before);
  const depth = async (on) => { await look(page, (on) => { const v = window.shellForTests.viewer; v.levels()[0].depth = on; v.three.redraw(); }, on); await viewDrawn(page); await idle(page); };
  await depth("turbo");
  const after = await looks(), zs = [0, 5, Z - 1], seen = await told({ do: "colours", z: zs });
  const drawn = await look(page, async ([zs, Z]) => { const { paletteAt } = await import("/web/formats/depth_palettes.js"); return zs.map((z) => "#" + paletteAt("turbo", (z + 0.5) / Z).map((v) => Math.round(v * 255).toString(16).padStart(2, "0")).join("")); }, [zs, Z]);
  check(after.length === 2 && after[1].c === 0 && JSON.stringify(after[1].slices) === JSON.stringify([0, Z - 1]) && JSON.stringify(seen) === JSON.stringify(drawn), "it is told as a channel is coloured by depth, and gives each slice the colour the page draws it in", { after, seen, drawn });
  const deep = await look(page, () => window.shellForTests.viewer.three.half[2]);
  await look(page, () => { const field = document.querySelector("#v3-zs"); field.value = "2"; field.dispatchEvent(new Event("change", { bubbles: true })); });
  check(await look(page, () => window.shellForTests.viewer.three.half[2]) > deep * 1.5, "the slices are set further apart");
  await idle(page);
  const spaced = await looks();
  check(spaced.length === 3 && spaced[2].z === 2 && spaced[2].um === 1 && spaced[2].umY === 1 && spaced[2].stated, "of which it is told, with the pixel's size and that someone said so", spaced);
  const zoomed = async () => { await idle(page); return look(page, () => window.shellForTests.watched.get().study.zooms); }, before3d = await zoomed();
  for (const z of [1.5, 2, 3, 5, 3.9, 1]) { await turned(0.3, 0.2, z); await idle(page); }
  const zs3d = (await zoomed()).slice(before3d.length).map((z) => ({ past: z.past, zoom: +z.zoom.toFixed(3) }));
  check(JSON.stringify(zs3d) === JSON.stringify([{ past: 2, zoom: 2 }, { past: 4, zoom: 5 }, { past: 2, zoom: 3.9 }, { past: null, zoom: 1 }]), "a zoom it named is told of once a crossing, exactly on one counting as past it", zs3d);
  check((await looks()).length === 3, "a turn or a zoom asks nothing else of it", await looks());
  await depth(false);
  check(JSON.stringify(await told({ do: "colours", z: [0] })) === "[null]" && (await looks()).length === 4, "and it is told as the colouring ends", await looks());
}

// ---- another image
await openFromDrive(page, OTHER);
await idle(page); await viewDrawn(page);
check((await light("#v3-model", 1)).sum === 0 && !(await texts()).length, "another image opens with nothing drawn over it");
check((await told({ do: "voxels", c: 1 })).bytes !== null, "and the logic is handed its voxels anew");
await draws([{ id: "again", colour: "#00ff00", points: [middle(BALL)] }]);
check((await light("#v3-model", 1)).sum > 0, "and draws over it");

// ---- the logic stopped, and started again
{
  // more messages than a study may send in a second, however slowly the page takes them
  await look(page, (n) => window.shellForTests.watched.set({ order: { do: "says", n, times: 20000, messages: [{ v: 1, t: "draw3d.lit", p: { image: 0, names: [] } }] } }), ++orders);
  await until(page, () => document.querySelector("#status").textContent === "This study stopped answering.");
  check((await light("#v3-model", 1)).sum > 0, "a study that stopped leaves what it drew");
  await page.click("#status-fix"); await idle(page); await viewDrawn(page);
  check((await light("#v3-model", 1)).sum === 0, "started again, it has drawn nothing yet");
  const { bytes } = await told({ do: "voxels", c: 0 });
  await draws([{ id: "again", colour: "#00ff00", points: [middle(BALL)] }]);
  check(!!bytes && (await light("#v3-model", 1)).sum > 0, "and is handed the stack anew, and draws over it");
}

await browser.close(); server.close();
