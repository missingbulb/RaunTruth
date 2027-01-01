// The gestures a study takes over a stack in 3D, answered by its logic in the sandbox (req/shell/study/sandbox/gestures), on the
// study page: a handle dragged goes with the pointer at the depth it was at, the model drawn anew as it goes and the view
// still; let go it is one GT action, and Escape leaves none; what it is dragged onto is told, never itself; a click is at the
// brightest voxel shown under it, and none off the stack; and a drag off every handle turns the stack.
//   node web-tests/gestures3d_driver.mjs
// How it works: TestStudy's logic is served with lines added that draw its marks as points of the stack and take the gesture
// a key of its view state says, keeping in another what it was told; where a point is on the screen is where the light of
// the drawing's canvas is, copied to one that can be read; the view is turned by its own camera's fields.
import { createHash } from "node:crypto";
import { check, idle, image, look, openFromDrive, testStudyFile, until, viewDrawn, world } from "./world.mjs";
import { pw, launch } from "./harness.mjs";
import { pythonStandIn } from "./python_stand_in.mjs";
import { SOFTWARE_3D } from "./engine.mjs";
import { serveSite } from "./site_server.mjs";
import { studyTag } from "../web/models/model_file.js";
import { truthActionsOf } from "./instruments/page_counts.mjs";

const W = 64, H = 48, Z = 12, BALL = [44, 14, 8];
const STACK = image.tiff("stack.tif", { width: W, height: H, planes: Z, bps: 1, resolution: [[1, 1], [1, 1]],
  value: (z, x, y) => (Math.hypot(x - BALL[0], y - BALL[1], z - BALL[2]) < 1.8 ? 255 : 0), description: `ImageJ=1.54f\nimages=${Z}\nslices=${Z}\nunit=micron\n` });
// the slice the marks are drawn in
const DEEP = 3;
const actions = await truthActionsOf("teststudy");
const doc = actions.document(actions.start({ threshold: 128, count: 2, spots: [[20, 20], [40, 34]] }));

const LOGIC = testStudyFile("web/logic.js")
  .replace("export const viewState = {", (m) => `${m} order: null, heard: [],`)
  .replace('runtime: ["model"', (m) => m.replace("[", '["study.order", '))
  .replace("  const w = shell.watched;\n", (m) => `${m}
  const nodes = shell.stack.layer("nodes", "edit");
  w.watch("nodes", (s) => s.shown?.marks ?? NONE, (list) => nodes.whole(shell.glb(list.map(({ id, x, y }) => ({ id, colour: id === "m1" ? "#00ff00" : "#0000ff", points: [[x, y, ${DEEP}]], size: 14 })))));
  let heard = [];
  const hears = (what, { id, at, over } = {}) => w.set({ heard: heard = [...heard, { what, id, at, over }] });
  const probe = shell.gesture("probe", (start) => {
    const base = w.get().model, moved = ({ at }) => ({ type: "move-mark", mark: start.id, to: [at.x, at.y] });
    hears("begin", start);
    return { move(now) { hears("move", now); return start.id ? run(base, moved(now)) : undefined; }, end(now) { hears("end", now); return start.id ? moved(now) : null; } };
  });
  w.watch("order", (s) => s.study.order, (o) => { heard = []; w.set({ heard }); probe.takes(o?.takes ?? null); });
`);

const { origin, server } = await serveSite({
  "/web/python_worker.js": pythonStandIn(`postMessage({ type: "ready", info: {} });
onmessage = ({ data: m }) => { if (m.type === "open") postMessage({ type: "held" }); };`),
  "/web/vendor/wheels.json": "[]",
});
const browser = await launch(pw), w = world(browser, origin), tagger = w.tagger("teststudy");
w.studies.edit("teststudy", (m) => ({ ...m, channels: [{ name: "Ball", colour: "#ff0000", shown: true }], view: { render: "brightest", upper: 1, stretch: false } }));
const data = w.of(w.studyFolder("teststudy").study().folders[0]);
await data.holdsWithModel(STACK, { ...doc, study: studyTag("teststudy", doc), image: { name: STACK.name, sha256: createHash("sha256").update(STACK.bytes).digest("hex") } });
const page = await w.device().with(SOFTWARE_3D).signedInAs(tagger).drawsTestStudyIn3d().servesTestStudyFile("web/logic.js", LOGIC).opens("teststudy");
if (!await look(page, () => !!document.createElement("canvas").getContext("webgl2"))) { console.log("no WebGL2 here"); process.exit(2); }
await openFromDrive(page, STACK, { in: data });
await until(page, () => !!$("#annotate-load")?.checkVisibility() && $("#annotate-load").dataset.loads === "common");
await page.click("#annotate-load");
await until(page, () => window.shellForTests.page.get("analysis") === "view" && $("#edit-mode").checkVisibility());
await page.click("#edit-mode");
await until(page, () => document.documentElement.hasAttribute("data-annotating") && window.shellForTests?.watched?.get().model?.marks.length === 2);
await idle(page); await viewDrawn(page);

const light = (c) => look(page, (c) => {
  const gl = document.querySelector("#v3-model"), box = document.querySelector("#v3-stage").getBoundingClientRect(), flat = Object.assign(document.createElement("canvas"), { width: gl.width, height: gl.height }), g = flat.getContext("2d");
  g.drawImage(gl, 0, 0);
  const d = g.getImageData(0, 0, gl.width, gl.height).data;
  let sum = 0, x = 0, y = 0;
  for (let i = 0; i < d.length; i += 4) { const v = d[i + c] * d[i + 3] / 255; sum += v; x += v * (i / 4 % gl.width + 0.5); y += v * (Math.floor(i / 4 / gl.width) + 0.5); }
  return [box.left + x / sum * box.width / gl.width, box.top + y / sum * box.height / gl.height];
}, c);
const takes = async (t) => { await look(page, (order) => window.shellForTests.watched.set({ order }), { takes: t, k: Math.random() }); await idle(page); };
const heard = async () => { await idle(page); return look(page, () => window.shellForTests.watched.get().study.heard); };
const marks = () => look(page, () => window.shellForTests?.watched?.get().model?.marks.map((m) => [m.x, m.y].join()).join(";"));
const rot = () => look(page, () => JSON.stringify(window.shellForTests.viewer.three.S.rot));
const turned = async (yaw, pitch) => { await look(page, ([y, p]) => { const v = window.shellForTests.viewer.three; v.S.rot = v.facing(y, p); v.redraw(); }, [yaw, pitch]); await viewDrawn(page); };
const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const moves = async (from, to) => { for (let k = 1; k <= 4; k++) { await page.mouse.move(from[0] + (to[0] - from[0]) * k / 4, from[1] + (to[1] - from[1]) * k / 4); await idle(page); } await viewDrawn(page); };
check(await look(page, () => !$("#v3-stage").hidden), "the stack is on show in 3D");

// ---- a handle dragged, with the stack turned
{
  await takes({ on: ["nodes"], shape: "drag", aims: ["nodes"] });
  await turned(0.5, -0.3);
  const was = await marks(), stood = await rot(), from = await light(1), to = [from[0] + 40, from[1] + 24];
  await page.mouse.move(...from); await page.mouse.down(); await moves(from, to);
  const said = await heard(), last = said.at(-1), green = await light(1);
  check(said[0].what === "begin" && said[0].id === "m1" && last.what === "move", "the handle pressed is the one told of", said[0]);
  check(await marks() === was && far(green, from) > 15, "the model is drawn anew as it goes, itself as it was", { green, from });
  check(await rot() === stood, "and the stack does not turn");
  await page.keyboard.press("Escape"); await page.mouse.up(); await idle(page); await viewDrawn(page);
  check(await marks() === was && far(await light(1), from) < 1.5, "Escape puts it back, the model as it was", { now: await light(1), from });

  await turned(0, 0);
  const a = await light(1), b = await light(2);
  await page.mouse.move(...a); await page.mouse.down(); await moves(a, [a[0] + 30, a[1] + 20]);
  // the pointer over the handle where it is drawn by now
  await page.mouse.move(a[0] + 31, a[1] + 20);
  const alone = (await heard()).at(-1);
  check(alone.what === "move" && alone.over === null, "the handle itself is not what it is over", alone);
  await moves([a[0] + 31, a[1] + 20], b);
  const at = (await heard()).at(-1);
  check(at.over === "m2" && Math.hypot(at.at.x - 40, at.at.y - 34) < 0.8 && Math.abs(at.at.z - DEEP) < 0.3, "dragged onto another it is at that one's place, in its own slice, and told of it", at);
  await page.mouse.up(); await idle(page);
  const [moved] = (await marks()).split(";").map((s) => s.split(",").map(Number));
  check(far(moved, [40, 34]) < 0.8, "let go, it is there in the model", moved);
  await page.keyboard.press("Control+z"); await idle(page); await viewDrawn(page);
  check(await marks() === was, "and one undo takes it back", await marks());
}

// ---- a click
{
  await takes({ on: "image", shape: "click" });
  const a = await light(1), b = await light(2), per = (b[0] - a[0]) / 20, ball = [a[0] + (BALL[0] + 0.5 - 20) * per, a[1] + (BALL[1] + 0.5 - 20) * per];
  await page.mouse.click(...ball);
  const at = (await heard()).at(-1)?.at;
  check(at && Math.hypot(at.x - BALL[0] - 0.5, at.y - BALL[1] - 0.5) < 2 && Math.abs(at.z - BALL[2]) < 2.5, "a click is at the brightest voxel shown under it", { at, ball });
  await takes({ on: "image", shape: "click" });
  await page.mouse.click(ball[0], ball[1] + 42 * per);
  check(!(await heard()).length, "and off the stack there is no point to click", await heard());
}

// ---- a drag off every handle
{
  await takes({ on: ["nodes"], shape: "drag" });
  const stood = await rot(), a = await light(1);
  await page.mouse.move(a[0], a[1] - 60); await page.mouse.down(); await page.mouse.move(a[0] + 40, a[1] - 40, { steps: 4 }); await page.mouse.up(); await idle(page);
  check(!(await heard()).length && await rot() !== stood, "a drag off every handle turns the stack");
}
await browser.close(); server.close();
