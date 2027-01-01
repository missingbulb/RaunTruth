// The gestures a study takes over the image, answered by its logic in the sandbox (req/shell/study/sandbox/gestures), on the study
// page in 2D: a mark dragged is redrawn in the model as it goes, a message a frame at most, and is one GT action at
// its end, none after Escape; a stroke takes the press from the pan and the pick, every point of it told, its ring drawn by
// the page; a click where nothing is, and one followed from click to click; the right button, let go in place, still the
// menu's; the element aimed at; nothing taken out of annotating; and a gesture said wrong refused.
//   node web-tests/gestures_driver.mjs ANSWERS STUDIES ROOT
// How it works: TestStudy's logic is served with lines added that take the gesture a key of its view state says, and keep in
// another what it was told of each. MessagePort is wrapped before the page's scripts run, noting the frame each gesture's message
// was sent in; several moves of the pointer in one frame are sent to the page as events of its own making.
import { standIn, kit, expecting, frames, idle, look, testStudyFile, until } from "./world.mjs";

const [answers, studies, rootDir] = process.argv.slice(2);
const drive = await standIn({ answers, studies, rootDir });
const { w, open, check, done } = drive;
const png = w.driveFiles().find((f) => /\.png$/.test(f.name));
const { tagger, counted, center, model } = kit({ drive, png });

const LOGIC = testStudyFile("web/logic.js")
  .replace("export const viewState = {", (m) => `${m} order: null, heard: [],`)
  .replace('runtime: ["model"', (m) => m.replace("[", '["study.order", '))
  .replace("  const w = shell.watched;\n", (m) => `${m}
  let heard = [];
  const hears = (what, { id, at, from, over, path } = {}) => w.set({ heard: heard = [...heard, { what, id, at, from, over, path }] });
  const probe = shell.gesture("probe", (start) => {
    hears("begin", start);
    if (w.get().study.order.refuses) return null;
    return { move(now) { hears("move", now); return w.get().study.order.shows ? run(w.get().model, w.get().study.order.shows) : undefined; }, async end(now) { hears("end", now); await null; return w.get().study.order.acts ?? null; } };
  }, { cancelled: () => hears("cancelled") });
  w.watch("order", (s) => s.study.order, (o) => { heard = []; w.set({ heard }); probe.takes(o?.takes ?? null); });
`);
const page = await open(true, { arranging: (d) => d.with({ viewport: { width: 1000, height: 620 } }).servesTestStudyFile("web/logic.js", LOGIC), prepare: (ctx) => ctx.addInitScript(() => {
  if (window !== window.top) return;
  window.gestured = []; window.frameNow = 0;
  const count = () => { window.frameNow++; requestAnimationFrame(count); };
  requestAnimationFrame(count);
  const send = MessagePort.prototype.postMessage;
  MessagePort.prototype.postMessage = function (m, ...a) { if (/^gesture\./.test(m?.t ?? "")) window.gestured.push([m.t, window.frameNow]); return send.call(this, m, ...a); };
  addEventListener("pointerdown", (e) => { window.pressedBy = e.pointerId; }, true);
}) });
await tagger(page);
await counted(page);
await idle(page);

const takes = async (t, more = {}) => { await look(page, (order) => window.shellForTests.watched.set({ order }), { takes: t, ...more, k: Math.random() }); await idle(page); };
const heard = async () => { await idle(page); return look(page, () => window.shellForTests.watched.get().study.heard); };
const whats = (list) => list.map((h) => h.what);
const seen = () => look(page, () => ({ model: JSON.stringify(window.shellForTests?.watched?.get().model), preview: window.shellForTests.watched.get().ui.preview, scroll: [$("#scroller").scrollLeft, $("#scroller").scrollTop].join(), selected: window.shellForTests.watched.get().ui.selected }));
const screen = (x, y) => look(page, ([x, y]) => { const b = $("#base").getBoundingClientRect(); return [b.left + x * st.zoom, b.top + y * st.zoom]; }, [x, y]);
const imageOf = (x, y) => look(page, ([x, y]) => { const b = $("#base").getBoundingClientRect(); return [(x - b.left) / st.zoom, (y - b.top) / st.zoom]; }, [x, y]);
const near = (p, [x, y], within = 0.6) => !!p && Math.hypot(p.x - x, p.y - y) < within;
const drawnAt = (id) => look(page, (id) => { const c = document.querySelector(`[data-layer="study:marks"] circle[data-id="${id}"]`); return [+c.getAttribute("cx"), +c.getAttribute("cy")]; }, id);
const moves = async (from, to, steps = 5) => { for (let k = 1; k <= steps; k++) { await page.mouse.move(from[0] + (to[0] - from[0]) * k / steps, from[1] + (to[1] - from[1]) * k / steps); await frames(page, 1); } };
const press = async (at, o) => { await page.mouse.move(...at); await idle(page); await page.mouse.down(o); };
const cap = () => look(page, () => !!$("#esc-key")?.checkVisibility());

await look(page, () => shellForTests.viewer.setZoom(6)); await idle(page);
const ids = (await model(page)).marks.map((m) => m.id);
await check(ids.length >= 2, "the count leaves two marks or more", ids);
// two marks on show
const [one, two] = await look(page, (ids) => ids.filter((id) => { const r = document.querySelector(`[data-layer="study:marks"] circle[data-id="${id}"]`).getBoundingClientRect(), v = $("#scroller").getBoundingClientRect(); return r.top > v.top + 20 && r.bottom < v.bottom - 20 && r.left > v.left + 20 && r.right < v.right - 40; }), ids), place = (m, id) => { const k = m.marks.find((k) => k.id === id); return [k.x, k.y]; };
// a point of the image no mark is near
const bare = await look(page, () => {
  const marks = [...document.querySelectorAll('[data-layer="study:marks"] circle')].map((c) => c.getBoundingClientRect()), b = document.querySelector("#base").getBoundingClientRect();
  for (let y = b.top + 9; y < b.bottom - 30; y += 4) for (let x = b.left + 9; x < b.right - 40; x += 4)
    if (marks.every((r) => Math.hypot(x - (r.x + r.width / 2), y - (r.y + r.height / 2)) > 40)) return [x, y];
  return null;
});
await check(!!bare, "the image has a point no mark is near", bare ?? await look(page, () => ({ zoom: st.zoom, W: st.W, H: st.H, marks: window.shellForTests?.watched?.get().model?.marks })));

const bareAt = await imageOf(...bare);

// ---- a handle dragged
{
  await takes(null);
  const at = await center(page, one), was = await seen(), before = place(await model(page), one);
  await page.mouse.move(...at); await frames(page, 3);
  await press(at);
  await page.mouse.move(at[0] + 2, at[1]); await idle(page);
  await check((await seen()).preview === null, "a press moved a pixel or two is no drag yet");
  await look(page, () => { window.gestured.length = 0; });
  await moves(at, [at[0] + 12, at[1] + 10]); await idle(page);
  const mid = await seen(), here = await imageOf(at[0] + 12, at[1] + 10);
  await check(mid.model === was.model && near({ x: (await drawnAt(one))[0], y: (await drawnAt(one))[1] }, here), "while it goes the mark is drawn in the model where the pointer is, the model kept as it was", { here, drawn: await drawnAt(one) });
  await check(JSON.stringify(place(mid.preview ?? { marks: [{ id: one }] }, one)) === JSON.stringify(await drawnAt(one)), "and is what the page previews", mid.preview);
  await check(await cap(), "the keys say Escape cancels it");
  // many moves within one frame
  await look(page, () => { window.gestured.length = 0; });
  for (let f = 0; f < 5; f++) {
    await look(page, ([x, y]) => {
      for (let k = 0; k < 8; k++) $("#scroller").dispatchEvent(new PointerEvent("pointermove", { pointerId: window.pressedBy, buttons: 1, bubbles: true, clientX: x + k / 8, clientY: y }));
    }, [at[0] + 12 + f, at[1] + 10]);
    await frames(page, 1);
  }
  const sent = await look(page, () => window.gestured.map(([, f]) => f));
  await check(sent.length > 1 && new Set(sent).size === sent.length, "however often the pointer moves, the study is told once a frame at most", sent);
  await idle(page);
  await page.mouse.move(at[0] + 14, at[1] + 6);
  await page.mouse.up(); await idle(page);
  const to = (await imageOf(at[0] + 14, at[1] + 6)).map(Math.round), after = await seen();
  await check(place(JSON.parse(after.model), one).join() === to.join() && after.preview === null && (await drawnAt(one)).join() === to.join(), "let go, the mark is there in the model, where the pointer last was, and no preview is left", { to, after });
  await page.keyboard.press("Control+z"); await idle(page);
  await check(place(await model(page), one).join() === before.join(), "one undo takes the whole gesture back", await model(page));

  // given up
  await press(await center(page, one));
  await moves(at, [at[0] + 15, at[1] + 10]); await idle(page);
  await check((await seen()).preview !== null, "dragged again it is previewed");
  await page.keyboard.press("Escape"); await idle(page);
  await page.mouse.move(at[0] + 20, at[1]); await page.mouse.up(); await idle(page);
  const given = await seen();
  await check(given.model === was.model && given.preview === null && (await drawnAt(one)).join() === before.join() && !await cap(), "Escape leaves the model, and the drawing, as they were", given);
}

// ---- a drag pressed on nothing pans, and a click still picks
{
  const was = await seen();
  await look(page, () => shellForTests.viewer.setZoom(16)); await idle(page);
  await look(page, () => { window.gestured.length = 0; });
  const v = await page.locator("#scroller").boundingBox(), at = [v.x + v.width / 2, v.y + v.height / 2];
  const from = (await seen()).scroll;
  await takes({ on: ["none"], shape: "drag" });
  await press(at); await moves(at, [at[0] - 40, at[1] - 30]); await page.mouse.up(); await idle(page);
  await check((await seen()).scroll !== from && !(await look(page, () => window.gestured.length)) && (await seen()).model === was.model, "a drag off every handle pans", { from, to: (await seen()).scroll, sizes: await look(page, () => [st.W, st.H, st.zoom, $("#scroller").clientWidth, $("#scroller").clientHeight]) });
  await look(page, () => { shellForTests.viewer.setZoom(6); $("#scroller").scrollTo({ left: 0, top: 0, behavior: "instant" }); }); await idle(page);
}

// the point no mark is near, in the image's pixels, and on the screen, (dx, dy) of them off
const spot = bareAt, at = async (dx = 0, dy = 0) => screen(spot[0] + dx, spot[1] + dy);

// ---- a stroke
{
  await takes({ on: "image", shape: "stroke", cursor: { radius: 4, colour: "#00ff00", dashed: true } });
  await page.mouse.move(...await at()); await frames(page, 3);
  const ring = await look(page, () => { const c = document.querySelector('#overlay g[data-layer="pointer"] circle'); return c && { at: [+c.getAttribute("cx"), +c.getAttribute("cy")], r: c.getAttribute("r"), stroke: c.getAttribute("stroke"), kind: c.closest("[data-kind]").dataset.kind }; });
  await check(ring && near({ x: ring.at[0], y: ring.at[1] }, spot) && ring.r === "4" && ring.stroke === "#00ff00" && ring.kind === "tools", "the brush's ring is under the pointer, as wide as the study says, with no word from it", ring);
  await check(!(await heard()).length, "for which it is told nothing", await heard());
  const was = await seen(), points = [];
  await page.mouse.down();
  for (let k = 1; k <= 12; k++) { points.push(await imageOf(...await at(k, k % 3))); await page.mouse.move(...await at(k, k % 3)); }
  await page.mouse.up();
  const said = await heard(), path = said.filter((h) => h.what !== "begin").flatMap((h) => h.path);
  await check(near(path[0], spot) && points.every((p) => path.some((q) => near(q, p))) && whats(said)[0] === "begin" && whats(said).at(-1) === "end", "a stroke tells every point it went through, from the press on", { path, points });
  await check((await seen()).scroll === was.scroll && (await seen()).selected === was.selected, "and pans and picks nothing", [was, await seen()]);
  await takes({ on: "image", shape: "stroke" }, { acts: { type: "add-mark", mark: "m" + (await model(page)).next, to: [2, 2] } });
  const n = (await model(page)).marks.length;
  await page.mouse.click(...await center(page, two)); await idle(page);
  await check((await model(page)).marks.length === n + 1 && (await seen()).selected === was.selected, "a dab is a stroke, on a mark as anywhere, and its action is kept", await heard());
  await page.keyboard.press("Control+z"); await idle(page);
  await takes({ on: "image", shape: "stroke" }, { acts: { type: "delete-mark", mark: "gone" } });
  const whole = await seen();
  await expecting(/not recorded/, async () => { await page.mouse.click(...await at()); await idle(page); });
  await check((await seen()).model === whole.model && (await seen()).preview === null, "an action that does nothing changes nothing");
  await check(!await look(page, () => document.querySelector('#overlay g[data-layer="pointer"] circle')), "with no cursor said, no ring");
}

// ---- a click where nothing is
{
  await takes({ on: "bare", shape: "click" });
  await page.mouse.click(...await at());
  let said = await heard();
  await check(whats(said).join() === "begin,end" && said[1].id === null && near(said[1].at, spot), "a click on nothing is the gesture's, at its point", said);
  await takes({ on: "bare", shape: "click" });
  await page.mouse.click(...await center(page, two));
  said = await heard();
  await check(!said.length && (await seen()).selected === two, "and one on a mark picks it", [said, await seen()]);
  await press(await at()); await moves(await at(), await at(8, 5)); await page.mouse.up();
  await check(!(await heard()).length, "a press dragged is none", await heard());
}

// ---- a click followed from one to the next
{
  await takes({ on: "image", shape: "click", follow: true, aims: ["marks"], cursor: "cross" });
  await check(await cap() && await look(page, () => getComputedStyle($("#scroller")).cursor === "crosshair"), "while it is followed the keys say Escape gives it up, under a cross");
  await page.mouse.move(...await at(3, 0)); await idle(page);
  await page.mouse.move(...await at(6, 0)); await idle(page);
  let said = await heard();
  await check(said.filter((h) => h.what === "move").length >= 1 && near(said.at(-1).at, [spot[0] + 6, spot[1]]), "with no button down the study is told where the pointer goes", said);
  await page.mouse.move(...await center(page, two)); await idle(page);
  await check((await heard()).at(-1).over === two, "and of what it aims at under it", (await heard()).at(-1));
  await page.mouse.click(...await at(6, 0));
  said = await heard();
  await check(whats(said).filter((x) => x === "end").length === 1 && near(said.findLast((h) => h.what === "end").at, [spot[0] + 6, spot[1]]), "a click ends that one", whats(said));
  await page.mouse.move(...await at(9, 2)); await idle(page);
  await check(whats(await heard()).at(-1) === "move" && whats(await heard()).filter((x) => x === "begin").length >= 2, "and the next is followed", whats(await heard()));
  await page.keyboard.press("Escape");
  await check(whats(await heard()).at(-1) === "cancelled", "Escape gives it up, the study told", whats(await heard()));
  await page.mouse.move(...await at(6, 0)); await idle(page);
  await page.keyboard.press("Enter");
  await check(whats(await heard()).at(-1) === "cancelled", "and so does Enter", whats(await heard()));
}

// ---- the right button
{
  await takes({ on: ["marks"], shape: "drag", right: true, aims: ["marks"] });
  const from = await center(page, one), to = await center(page, two);
  await press(from, { button: "right" }); await moves(from, to); await page.mouse.up({ button: "right" });
  const said = await heard(), menu = () => look(page, () => !$("#point-menu").hidden);
  await check(said.at(-1).what === "end" && said.at(-1).id === one && said.at(-1).over === two && !await menu(), "a right drag from one mark to another tells both, and opens no menu", said.at(-1));
  await takes({ on: ["marks"], shape: "drag", right: true, aims: ["marks"] });
  await press(from); await moves(from, [from[0] + 20, from[1]]); await page.mouse.up(); await idle(page);
  await check(!(await heard()).length, "the left button's drag of it is none of the right one's", await heard());
  await page.keyboard.press("Control+z"); await idle(page);
  await press(from, { button: "right" }); await page.mouse.up({ button: "right" }); await idle(page);
  await check(!(await heard()).length && await until(page, () => !$("#point-menu").hidden), "let go in place it is the menu's");
  await page.keyboard.press("Escape"); await idle(page);
}

// ---- what the study says wrong, or refuses
{
  const was = await seen();
  await takes({ on: "image", shape: "stroke" }, { refuses: true });
  await page.mouse.click(...await at());
  await check(whats(await heard()).join() === "begin" && (await seen()).model === was.model, "a gesture the study makes nothing of does nothing", await heard());
  for (const bad of [{ on: "everywhere", shape: "drag" }, { on: "image", shape: "hover" }, { on: "image", shape: "stroke", cursor: { radius: 0, colour: "#00ff00" } }, { on: "image", shape: "stroke", cursor: { radius: 3, colour: "url(#a)" } }])
    await expecting(/malformed/, async () => {
      await takes({ on: ["marks"], shape: "click" });
      await takes(bad);
      await page.mouse.click(...await at());
      await check(!(await heard()).length, `refused: ${JSON.stringify(bad)}`, await heard());
    });
}

// ---- what was shown goes with an action that is not taken, a gesture of the study's put away, and annotating
{
  const was = await seen(), shows = { type: "move-mark", mark: one, to: [5, 50] }, stroke = { on: "image", shape: "stroke" };
  const shown = async () => { await press(await at()); await moves(await at(), await at(4, 2)); await idle(page); return (await drawnAt(one)).join() === "5,50"; };
  await takes(stroke, { shows, acts: { type: "delete-mark", mark: "gone" } });
  await check(await shown(), "a stroke shows the model it would make");
  await expecting(/not recorded/, async () => { await page.mouse.up(); await idle(page); });
  await check((await seen()).preview === null && (await drawnAt(one)).join() !== "5,50" && (await seen()).model === was.model, "its action not taken, the model is drawn as it is", await drawnAt(one));
  await takes({ on: "image", shape: "click", follow: true }, { shows });
  await page.mouse.move(...await at(2, 2)); await idle(page);
  await check((await drawnAt(one)).join() === "5,50", "a click followed shows it too");
  await takes(null);
  await check((await seen()).preview === null && (await drawnAt(one)).join() !== "5,50", "put away, it shows nothing more", await drawnAt(one));
  await takes(stroke, { shows });
  await shown();
  await look(page, () => window.shellForTests.tasks.tagging(false)); await idle(page);
  await check((await seen()).preview === null && whats(await heard()).at(-1) === "cancelled", "annotating over, the stroke under way is given up", whats(await heard()));
  await page.mouse.up(); await idle(page);
  await check((await seen()).model === was.model && whats(await heard()).at(-1) === "cancelled", "and let go comes to nothing");
  await look(page, () => window.shellForTests.tasks.tagging(true)); await idle(page);
}

// ---- out of annotating there is none
{
  await takes({ on: "image", shape: "stroke" });
  await look(page, () => window.shellForTests.tasks.tagging(false)); await idle(page);
  await page.mouse.click(...await at());
  await check(!(await heard()).length, "out of annotating a press is the view's", await heard());
}
await page.close();
await done();
