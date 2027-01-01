// Walks the shell's states (req/checks/shell-states) in a browser, against the stand-in Google of stand_in_drive.mjs
// serving ROOT: each path of EXPECT (a study's expectations, as dev/tools/build/shell_states.py computes them) opens its study as its root says, takes its
// actions one after another, and at every state reads each element as shown, disabled, folded or gone, against what
// the rules expect; after its last state, the path EXPECT marks to switch goes to another study and back, the page back
// compared with a fresh load of its address (req/shell/study/switch-in-place). Every difference is reported, then the run fails. RENDERS: a directory for
// pictures of the states, arrows pointing at the elements that changed there; PICTURED, every (each state, and an index.html of
// them all), wrong (a state where an element is not what the rules say) or unapproved (a state where a case not the owner's
// decides an element, marked, and review.json of them) (req/checks/shell-states/renders).
// Optional STYLES: a directory for each state's looks, a folder each holding styles.json (page_styles.mjs) and dom.txt
// (page_snapshot.mjs), which dev/tools/build/style_diff.py compares between two walks.
// SHARD, i/n, walks the paths that fall to it by their place in EXPECT, so n runs side by side walk them all.
// STACK is the z-stack a path loads with its stack action; ANSWERS' files[study] may name a study's own image and stack, and names the large image of the large action. Exits 1 on a difference, 2 when it cannot run.
//   node web-tests/shell_states_driver.mjs ANSWERS STUDIES ROOT IMAGE STACK EXPECT SHARD RENDERS PICTURED [STYLES]
// How it works: the expectations are not written here: shell_states.py computes, from shell-states.json, every path
// of actions and what each element must be at each state. This walks the paths that fall to its shard (SHARD=i/n), one
// browser a shard, and reads every element at every state; a path marked to switch study is then compared line by line
// with a fresh load of its address (instruments/page_snapshot.mjs).
import fs from "node:fs";
import path from "node:path";
import { standIn } from "./stand_in_drive.mjs";
import { studies as studiesOf } from "./fakes/studies.mjs";
import { snapshot, differ } from "./instruments/page_snapshot.mjs";
import { styles, still } from "./instruments/page_styles.mjs";
import { fallsTo } from "./shards.mjs";
import { idle } from "./page_until.mjs";
import { STEP, RUN } from "./deadlines.mjs";
import { read } from "./page_elements.mjs";
import { unsettled } from "./page_acts.mjs";
import { fromScratch, loadStored } from "./annotating.mjs";
import { studyDir } from "./repo_file.mjs";
import { moveToData } from "./folder_index.mjs";
import { modelName } from "../web/formats/image_names.js";
import { modelBytes, panel } from "./world.mjs";
import { complete } from "../web/storage/study_layout.js";

const [answers, studies, rootDir, image, stack, expectFile, shard, renders, pictured, looks] = process.argv.slice(2);
const { w, drive, root, ROOT, EMAIL, FILES, viewOnly, open, dataManagement, check, done } = await standIn({ answers, studies, rootDir });
// whether the study has an algorithm to run, which Start presses Run algorithm for (req/shell/processing/runner)
// a study's study.json as the page reads it, the shell's defaults filled in (req/shell/study/defaults)
const studyJson = (study) => complete(JSON.parse(fs.readFileSync(path.join(studyDir(path.join(import.meta.dirname, ".."), study), "study.json"), "utf8")), study);
const oneRun = (study) => studyJson(study).phases.some((p) => p.action);
const { elements: trees, paths: every } = JSON.parse(fs.readFileSync(expectFile, "utf8"));
const mine = fallsTo(shard);
const paths = [...every.entries()].filter(([k]) => mine(k));
// the files each study's paths load, where ANSWERS names its own
const FILES_OF = JSON.parse(fs.readFileSync(answers, "utf8")).files ?? {};
// who is signed in, but for the study's owner, whom Drive lets write its root: someone who may save to its data folder alone
const OTHER = "someone@example.com";
// the images are in a data folder the study lists, which Drive lets the owner and OTHER write, as it does not the root
const DATA = moveToData({ w, drive, root, ROOT, writers: [EMAIL, OTHER] });

// each image of the study's Drive folder has its common model there, the owner's, not locked, from before any page opens: found
// as the image opens, it is what Load Common Model loads
for (const image of FILES.filter((f) => !f.folder && /\.(png|jpe?g|tiff?)$/i.test(f.name))) {
  w.of(DATA).holds({ name: modelName(image.name), bytes: await modelBytes({ created: "2026-11-01T10:00:00Z", tagger: "owner@acme.example",
    labels: [{ threshold: 100, count: 7 }], marks: [{ id: "m1", x: 12, y: 12 }, { id: "m2", x: 40, y: 30 }], checked: true }) });
}
const ready = (page) => page.waitForFunction(() => /^(Ready|Image loaded|Counted)/.test(document.querySelector("#status").textContent));
// done: the page settled, its drawers and fades over (a spinner going round never ends, so it is left out)
const settled = async (page) => {
  // the pointer off the page, as a hand rests once it has clicked: a state is the page at rest, not what one control's
  // help says while it is hovered (req/shell/help)
  await page.mouse.move(0, 0);
  // nothing of the page's own work under way: its store's and Python's calls, its folders' listing
  await idle(page);
  // then, in one call into the page, as it draws: its drawers and fades over; the disk's count, which the page makes once
  // it is ready and the Storage item waits for, one that never comes reported as the item not showing; and the frame
  // after them drawn
  const missed = await page.evaluate(({ step, bound }) => new Promise((ok, no) => {
    const begun = performance.now();
    const still = () => !document.documentElement.hasAttribute("data-drawers")
      && document.getAnimations().every((a) => a.playState !== "running" || a.effect?.getTiming().iterations === Infinity || a.animationName === "shine");
    let missed = null;
    const drawn = (n) => (n ? requestAnimationFrame(() => drawn(n - 1)) : ok(missed));
    const counted = (from) => document.querySelector("#sb-disk .v")?.textContent !== "" ? drawn(2)
      : performance.now() - from > step ? (missed = `the disk's count, in ${step} ms`, drawn(2)) : requestAnimationFrame(() => counted(from));
    const quiet = () => still() ? counted(performance.now())
      : performance.now() - begun > bound ? no(new Error(`drawers or fades still going after ${bound} ms`)) : requestAnimationFrame(quiet);
    quiet();
  }), { step: STEP, bound: 30000 });
  if (missed) console.error("not seen: " + missed);
};
// an image open, nothing working on it, and the button of the study's first step ready for it
const opened = (button) => !!shellForTests.page.get("image") && document.querySelector("#busy").hidden
  && (!button || document.querySelector(button)?.disabled !== true);
const ACTIONS = {
  async load(page, first, files) {
    await page.setInputFiles("#file", files.image ?? image);
    await page.waitForFunction(opened, first?.button);
  },
  // an image larger than the view
  async large(page, first, files) {
    await page.setInputFiles("#file", files.large);
    await page.waitForFunction(opened, first?.button);
  },
  // the stack shown in 3D, the 2D view stepped aside
  async stack(page, first, files) {
    await page.setInputFiles("#file", files.stack ?? stack);
    await page.waitForFunction(() => document.querySelector("#view").hasAttribute("data-v3"));
    await page.waitForFunction(opened, first?.button);
  },
  // the study's first step run, and the step done: by Start where nothing was started yet, which in a study of one step
  // presses Run algorithm; Start's run done already where it was (req/shell/processing/runner); else its button pressed
  async count(page, first, files, study) {
    const started = await page.evaluate(() => shellForTests.page.get("analysis") !== "none");
    if (!started) await fromScratch(page, first.button, { run: oneRun(study) });
    if (!oneRun(study)) await page.click(first.button);
    else if (started && await page.evaluate(() => document.querySelector("#run").checkVisibility())) await unsettled(page).click("#run");
    await page.waitForFunction((k) => shellForTests.steps.find((p) => p.key === k)?.done, first.key, { timeout: RUN });
  },
  // annotation mode (req/shell/annotate/choice): the study opens afresh on the same image in it
  async scratch(page, first, files, study) { await fromScratch(page, first?.button, { run: oneRun(study) }); },
  async new(page, first) { await fromScratch(page, first?.button, { run: false }); },
  async local(page, first) {
    await page.click("#annotate-local");
    await page.waitForFunction(() => document.documentElement.hasAttribute("data-annotating") && !!window.shellForTests?.watched?.get().model);
    await page.waitForFunction(() => document.querySelector("#busy").hidden);
  },
  // the image's common model on Drive, read-only
  async viewdrive(page) {
    await loadStored(page);
    await page.waitForFunction(() => /^Showing/.test(document.querySelector("#annotate-say").textContent.trim()));
  },
  async edit(page) {
    // the common model was saved last by its owner: entering edit mode on it says so first (req/shell/analysis/others-model)
    page.once("dialog", (d) => d.accept());
    await page.click("#edit-mode");
    await page.waitForFunction(() => document.documentElement.hasAttribute("data-annotating") && window.shellForTests?.watched?.get().model?.marks.length === 2 && document.querySelector("#busy").hidden);
  },
  // a mark added, which the draft keeps on this device by itself
  async draft(page) {
    await panel(page, "tasks").click("#fx-add");
    await idle(page);
  },
  async folder(page) {
    await page.click("#setup-rail [data-folder]");
    await page.waitForFunction(() => document.querySelectorAll("#images-rows .img-row").length > 0);
  },
  // the folder's first image chosen, which opens nothing on Study Setup (req/setup/image)
  async image(page) {
    await page.click("#images-rows .img-row .name");
    await page.waitForFunction(() => document.querySelector("#detail-pane a.lock-link"));
  },
  async offline(page) {
    await page.context().setOffline(true);
    await page.waitForFunction(() => document.documentElement.classList.contains("offline"));
  },
  async online(page) {
    await page.context().setOffline(false);
    await page.waitForFunction(() => !document.documentElement.classList.contains("offline"));
  },
  // the walk of the ground-truth tasks on to its next step, by a sideways swipe over the image
  async next(page) {
    const v = await page.locator("#view").boundingBox();
    await page.mouse.move(v.x + v.width / 2, v.y + v.height * 0.75);
    await page.mouse.wheel(120, 0);
    await idle(page);
  },
  async unload(page) {
    await page.evaluate(() => document.querySelector("#unload").click());
    await page.waitForFunction(() => !shellForTests.page.get("image") && document.querySelector("#busy").hidden);
  },
  // the first image of the study's Drive folder
  async drive(page, first) {
    await page.evaluate(() => document.querySelector("#load-remote").click());
    await page.waitForFunction(() => document.querySelector("#remote-dlg").open && document.querySelector("#remote-list .item"));
    // the study's folder opened, where the dialog lists the folders first
    if (!(await page.$("#remote-list .item:not(.folder)"))) await page.dblclick("#remote-list .item.folder");
    await page.waitForFunction(() => document.querySelector("#remote-list .item:not(.folder)"));
    await page.dblclick("#remote-list .item:not(.folder)");
    await page.waitForFunction(() => !document.querySelector("#remote-dlg").open);
    await page.waitForFunction(opened, first?.button);
  },
  async data(page) {
    await dataManagement(page, true);
    await page.waitForFunction(() => document.querySelector("#data-col").checkVisibility());
  },
  async leave(page) { await dataManagement(page, false); },
  // to the Image Viewer and Back, the study opening afresh
  async restudy(page, first) {
    await page.evaluate(() => { window.panelsBefore = document.querySelector("[data-study-panel]"); window.pathBefore = location.pathname; });
    await page.click("#study-menu summary");
    await page.click('#study-list a[data-id="viewer"]');
    await page.waitForFunction(() => location.pathname !== window.pathBefore && !window.panelsBefore?.isConnected
      && document.querySelector("#busy").hidden && /^(Ready|Image loaded)/.test(document.querySelector("#status").textContent));
    await page.goBack();
    await page.waitForFunction(() => document.querySelector("[data-study-panel]") && document.querySelector("[data-study-panel]") !== window.panelsBefore);
    await page.waitForFunction(() => /^(Ready|Image loaded)/.test(document.querySelector("#status").textContent));
  },
  async ok(page) {
    await page.click("#notice-ok");
    await page.waitForFunction(() => document.querySelector("#notice").hidden);
  },
  // in until the image no longer fits the view
  async zoom(page) {
    const fits = () => page.evaluate(() => { const sc = document.querySelector("#scroller"); return st.W * st.zoom <= sc.clientWidth && st.H * st.zoom <= sc.clientHeight; });
    for (let k = 0; k < 12 && await fits(); k++) await page.click("#zoom-in");
    if (await fits()) throw new Error("the image still fits the view after zooming in");
  },
};


// arrows over the page, each from a little above and left of its element to its edge; a dashed one where an element
// was before it went; red where the page is not what the rules say
const ARROW = "#ff7a00", WRONG = "#e00000";
const arrows = (page, marks) => page.evaluate(([marks, ARROW, WRONG]) => {
  const ns = "http://www.w3.org/2000/svg", svg = document.createElementNS(ns, "svg");
  svg.id = "state-arrows";
  Object.assign(svg.style, { position: "fixed", inset: "0", width: "100vw", height: "100vh", pointerEvents: "none", zIndex: 2147483647 });
  svg.innerHTML = `<defs>${[ARROW, WRONG].map((c, i) => `<marker id="tip${i}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="${c}"/></marker>`).join("")}</defs>`;
  const W = innerWidth, H = innerHeight;
  for (const { box, wrong, was, n } of marks) {
    if (n) {
      // to review: the element framed, and its number beside it, keyed to the list that names it
      const c = wrong ? WRONG : ARROW, frame = document.createElementNS(ns, "rect"), tag = document.createElementNS(ns, "g");
      Object.entries({ x: box.x - 3, y: box.y - 3, width: Math.max(box.w, 4) + 6, height: Math.max(box.h, 4) + 6, rx: 4, fill: "none",
        stroke: c, "stroke-width": 3 }).forEach(([k, v]) => frame.setAttribute(k, v));
      const cx = Math.max(13, Math.min(W - 13, box.x - 3)), cy = Math.max(13, Math.min(H - 13, box.y - 3));
      tag.innerHTML = `<circle cx="${cx}" cy="${cy}" r="11" fill="${c}" stroke="white" stroke-width="2"/><text x="${cx}" y="${cy + 4.5}" text-anchor="middle" fill="white" font-family="sans-serif" font-weight="700" font-size="13">${n}</text>`;
      svg.append(frame, tag);
      continue;
    }
    const tx = box.x + Math.min(box.w / 2, 24), ty = box.y + Math.min(box.h / 2, 12);
    const sx = Math.max(8, Math.min(W - 8, tx + (tx > W / 2 ? -70 : 70))), sy = Math.max(8, Math.min(H - 8, ty + (ty > 60 ? -45 : 45)));
    const c = wrong ? WRONG : ARROW, line = document.createElementNS(ns, "line");
    Object.entries({ x1: sx, y1: sy, x2: tx, y2: ty, stroke: c, "stroke-width": 3, "marker-end": `url(#tip${wrong ? 1 : 0})`,
      ...(was ? { "stroke-dasharray": "6 4" } : {}) }).forEach(([k, v]) => line.setAttribute(k, v));
    const halo = line.cloneNode(); halo.setAttribute("stroke", "white"); halo.setAttribute("stroke-width", 6); halo.removeAttribute("marker-end");
    svg.append(halo, line);
  }
  document.body.append(svg);
}, [marks, ARROW, WRONG]);
const unarrow = (page) => page.evaluate(() => document.querySelector("#state-arrows")?.remove());

// Away to another study and back, from a path's last state (req/shell/study/switch-in-place): the study back is
// the page a fresh load of its address shows, a browser started from the storage it kept. Back online first: offline,
// the switch waits for the network. opened: how the path's page was opened
// the study on show swapped: its panels, or on Study Setup, which mounts none, its title or the study its switcher marks current
// (the stand-in studies share a title)
const MARK = () => { window.panelsBefore = document.querySelector("[data-study-panel]"); window.titleBefore = document.title;
  window.currentBefore = document.querySelector("#study-list a[aria-current]")?.dataset.id ?? null; };
const SWAPPED = () => window.panelsBefore ? document.querySelector("[data-study-panel]") !== window.panelsBefore
  : document.title !== window.titleBefore || (document.querySelector("#study-list a[aria-current]")?.dataset.id ?? null) !== window.currentBefore;
const awayAndBack = async (page, p, opened) => {
  const where = `${p.study} · ${p.root} → ${p.actions.join(", ")}`;
  if (await page.evaluate(() => document.documentElement.classList.contains("offline"))) await ACTIONS.online(page);
  await settled(page);
  // the other study, of those the page's switcher lists: Study Setup lists only the studies one may manage, the viewer not among them
  const home = page.url(), listed = await page.evaluate(() => [...document.querySelectorAll("#study-list a[data-id]")].map((a) => a.dataset.id));
  const other = ["viewer", "teststudy", ...listed].find((id) => id !== p.study && listed.includes(id));
  if (!other) throw new Error(`${where}: the switcher lists no other study to switch to: ${listed.join()}`);
  await page.evaluate(MARK);
  await page.click("#study-menu summary");
  await page.click(`#study-list a[data-id="${other}"]`);
  await page.waitForFunction(SWAPPED);
  await ready(page); await settled(page);
  // the study swapped back, not only the address: the page shows the one it left until its own has mounted
  await page.evaluate(MARK);
  await page.goBack();
  await page.waitForFunction((h) => location.href === h, home);
  await page.waitForFunction(SWAPPED);
  await ready(page); await settled(page);
  const back = await snapshot(page), bubbles = await page.evaluate(() => [...document.querySelectorAll(".tip-bubble")].map((b) => b.dataset.tip));
  // the fresh loads start from the storage the switched page left, not the path's seed
  const kept = await page.evaluate(() => ({ ...localStorage }));
  await page.close();
  const fresh = await open(p.signedIn, { ...opened, seed: kept, at: home, keepSettings: true });
  await ready(fresh); await settled(fresh);
  // the presses that switched put a tip's bubble away for the visit (req/shell/account/welcome); a fresh load is a new visit
  await fresh.evaluate((kept) => document.querySelectorAll(".tip-bubble").forEach((b) => { if (!kept.includes(b.dataset.tip)) b.remove(); }), bubbles);
  // where the keyboard is belongs to the press that switched, not to the state: it is on the study menu's button after the choice
  for (const d of differ(back, await snapshot(fresh)).filter((d) => !/: focus /.test(d))) differences.push(`${where}, back from ${other}, not as a fresh load: ${d}`);
  await fresh.context().close();
};

// what shows over the image area and is neither the image (2D or 3D) with its own layers nor in a named screen layer: the outermost
// such element each, by its id or tag and classes; a popover in the top layer is a menu's. Study Setup has no image area.
const strays = (page) => page.evaluate(() => {
  const view = document.querySelector("#image-view"), out = [];
  if (!view) return out;
  const v = view.getBoundingClientRect();
  const over = (r) => Math.min(r.right, v.right) - Math.max(r.left, v.left) > 1 && Math.min(r.bottom, v.bottom) - Math.max(r.top, v.top) > 1;
  const named = (e) => e.closest("[data-screen], #scroller, #v3-stage, :popover-open, dialog[open]");
  for (const e of document.body.querySelectorAll("*")) {
    if (e.contains(view) || named(e) || !e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) || !over(e.getBoundingClientRect())) continue;
    // positioned over the view, or inside it: the outermost of a run of strays is the one reported
    const inside = view.contains(e), floats = ["absolute", "fixed", "sticky"].includes(getComputedStyle(e).position);
    if (!inside && !floats) continue;
    const up = e.parentElement;
    if (up && !up.contains(view) && !named(up) && out.some((o) => o.el.contains(e))) continue;
    out.push({ el: e, name: e.id ? "#" + e.id : e.tagName.toLowerCase() + [...e.classList].map((c) => "." + c).join("") });
  }
  return out.map((o) => o.name);
});
const differences = [];
const index = [];
fs.mkdirSync(renders, { recursive: true });
const walk = async (k, p) => {
  const elements = trees[p.study];
  // each path finds the folder as it started: no previews made by an earlier one
  const made = new Set(FILES.filter((f) => f.folder && f.name === "Previews").map((f) => f.id));
  for (let i = FILES.length - 1; i >= 0; i--) if (made.has(FILES[i].id) || made.has(FILES[i].parent)) FILES.splice(i, 1);
  const { phases: steps, files } = studyJson(p.study);
  // a step the algorithm runs is pressed by the shell's Run algorithm
  const phases = steps.map((x) => (x.action ? { ...x, button: "#run" } : x));
  // Data Management lists the kinds a study opens: TestStudy, opening PNGs alone, is given the folder's TIFFs too
  const opens = p.study === "teststudy" ? { files: { ...files, accept: files.accept + ",.tif,.tiff" } } : {};
  // what the study's states.json says stands in for what its page reaches off the site, and the keys that choose it
  const { standIn: own } = JSON.parse(fs.readFileSync(path.join(studyDir(path.join(import.meta.dirname, ".."), p.study), "states.json"), "utf8"));
  const stood = own ? await import(path.join(studyDir(path.join(import.meta.dirname, ".."), p.study), own)) : {};
  // signed in, but the store lets them only view the data folder
  if (p.signedIn && !p.maySave) viewOnly.add(DATA); else viewOnly.delete(DATA);
  const opened = {
    id: p.study, study: { stage: p.stage, ...opens, ...p.settings }, ...(/owner/.test(p.root) ? {} : { email: OTHER }),
    // signed out, the switcher offers the released studies and those with no root alone (shell/study/members): another study is listed as one with none, for the switch away and back
    // the project's own lines, which have no title, closed before: whichever tip chance draws has every part the rules name
    seed: { "rauntruth-tips-closed": JSON.stringify(["tip-30", "tip-31"]), ...stood.seed },
    // the list names the stage the path sets, as the study's own file does
    prepare: async (ctx) => {
      await stood.prepare?.(ctx);
      studiesOf(ctx).editList((list) => {
        const away = ["teststudy", ...list.map((s) => s.id)].find((id) => id !== p.study && id !== "viewer" && list.some((s) => s.id === id));
        return list.map((s) => (s.id === p.study ? { ...s, stage: p.stage } : !p.signedIn && s.id === away ? { ...s, root: null } : s));
      });
    },
  };
  // the study file names the path's stage: a page of an earlier path may have saved its own there
  root.saysStudy({ stage: p.stage });
  const page = await open(p.signedIn, opened);
  await page.waitForFunction((s) => (document.documentElement.dataset.stage ?? null) === s, p.stage);
  await ready(page);
  let before = null;
  const shots = [];
  for (const [i, s] of p.states.entries()) {
    if (i > 0) await ACTIONS[p.actions[i - 1]](page, phases[0], FILES_OF[p.study] ?? {}, p.study).catch(async (e) => {
      for (const d of differences) console.error("DIFFERENT: " + d);
      console.error(`${p.study} · ${p.root}: ${p.actions[i - 1]} did not finish: ${e.message.split("\n")[0]}; status: ${await page.textContent("#status")}; at ${page.url()}`);
      await done(1);
    });
    await settled(page);
    const now = await read(page, elements);
    // req/shell/image/screen-layers: nothing drawn over the image area but the image's layers and the shell's named ones
    for (const x of await strays(page)) differences.push(`${p.study} · ${p.root} → ${s.label}: ${x} is drawn over the image area outside a named layer`);
    const wrong = new Set();
    for (const e of elements) {
      const want = s.expect[e.name];
      if (want !== null && now[e.name].seen !== want) { wrong.add(e.name); differences.push(`${p.study} · ${p.root} → ${s.label}: ${e.name} is ${now[e.name].seen}, the rules say ${want}`); }
    }
    const file = `${String(k + 1).padStart(2, "0")}-${i}-${s.label.replace(/[^A-Za-z]+/g, "-").toLowerCase().replace(/^-|-$/g, "")}`;
    if (looks) {
      await still(page);
      fs.mkdirSync(path.join(looks, file), { recursive: true });
      fs.writeFileSync(path.join(looks, file, "styles.json"), JSON.stringify(await styles(page)));
      fs.writeFileSync(path.join(looks, file, "dom.txt"), (await snapshot(page)).join("\n") + "\n");
    }
    const unapproved = Object.keys(s.unapproved ?? {});
    if (pictured === "unapproved" ? unapproved.length : pictured === "every" || wrong.size) {
      // what changed here; on the first state, with nothing before it, what shows folded or disabled; to review,
      // what a case not the owner's decides here
      const marks = [];
      if (pictured === "unapproved") unapproved.filter((n) => now[n].box).forEach((n, k) => marks.push({ box: now[n].box, wrong: wrong.has(n), n: k + 1 }));
      for (const e of pictured === "unapproved" ? [] : elements) {
        const changed = before ? before[e.name].seen !== now[e.name].seen : ["off", "folded"].includes(now[e.name].seen);
        if (!changed && !wrong.has(e.name)) continue;
        // only the outermost of what changed together: a box going takes what is in it with it
        const up = e.parent && elements.find((x) => x.name === e.parent);
        if (up && !wrong.has(e.name) && before && before[up.name].seen !== now[up.name].seen) continue;
        if (now[e.name].box) marks.push({ box: now[e.name].box, wrong: wrong.has(e.name) });
        else if (before?.[e.name].box) marks.push({ box: before[e.name].box, wrong: wrong.has(e.name), was: true });
      }
      await arrows(page, marks);
      await page.screenshot({ path: path.join(renders, file + ".png") });
      await unarrow(page);
      shots.push({ file: file + ".png", label: s.label, wrong: [...wrong], state: i, unapproved: s.unapproved,
        seen: Object.fromEntries(unapproved.map((n) => [n, now[n].seen])), boxes: Object.fromEntries(unapproved.map((n) => [n, now[n].box ?? null])) });
    }
    before = now;
  }
  // to review, the tentative cases the path's last state decides inside a folded box: each box unfolded, those
  // elements framed; not on a path going away and back, which must find the page as the path left it
  const last = p.states.at(-1), inside = Object.keys(last.folded ?? {}).filter((n) => last.folded[n] === "tentative");
  if (pictured === "unapproved" && inside.length && !p.switch) {
    for (const box of await page.$$(".box.foldable.folded")) await box.click();
    await settled(page);
    const now = await read(page, elements), shown = inside.filter((n) => now[n].box);
    const file = `${String(k + 1).padStart(2, "0")}-unfolded`;
    await arrows(page, shown.map((n, j) => ({ box: now[n].box, n: j + 1 })));
    await page.screenshot({ path: path.join(renders, file + ".png") });
    await unarrow(page);
    shots.push({ file: file + ".png", label: `${last.label}, its boxes unfolded`, wrong: [], state: p.states.length - 1,
      unapproved: Object.fromEntries(inside.map((n) => [n, last.folded[n]])),
      seen: Object.fromEntries(inside.map((n) => [n, now[n].seen])), boxes: Object.fromEntries(inside.map((n) => [n, now[n].box ?? null])) });
  }
  index.push({ root: `${p.study} · ${p.root}`, study: p.study, path: p.root, actions: p.actions, shots });
  if (p.switch) await awayAndBack(page, p, opened);
  await page.context().close();
};
for (const [k, p] of paths) await walk(k, p);

if (pictured === "unapproved") fs.writeFileSync(path.join(renders, "review.json"), JSON.stringify(index));
if (pictured === "every") {
  const esc = (t) => t.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
  fs.writeFileSync(path.join(renders, "index.html"), `<!doctype html><meta charset="utf-8"><title>Shell states</title>
<style>body{font:14px system-ui;margin:16px;background:#fff;color:#111}h2{margin:24px 0 8px}.row{display:flex;gap:12px;overflow-x:auto}
figure{margin:0;flex:0 0 auto}img{width:560px;border:1px solid #ccc}figcaption{margin:4px 0}.wrong{color:#c00}</style>
<h1>Shell states</h1><p>Each row is one path, one picture per state: the arrows point at what changed there, dashed where something went; red, where the page is not what the rules say.</p>
${index.map((r) => `<h2>${esc(r.root)}</h2><div class="row">${r.shots.map((s) => `<figure><a href="${s.file}"><img src="${s.file}" alt="${esc(r.root + ", " + s.label)}"></a><figcaption>${esc(s.label)}${s.wrong.length ? ` <span class="wrong">${esc(s.wrong.join(", "))}</span>` : ""}</figcaption></figure>`).join("")}</div>`).join("\n")}`);
}
for (const d of differences) console.error("DIFFERENT: " + d);
if (differences.length && pictured !== "every") console.error(`each state not as the rules say is pictured in ${renders}`);
await check(!differences.length, `every element in every state is what the rules say (${paths.reduce((n, [, p]) => n + p.states.length, 0)} states on ${paths.length} paths, shard ${shard})`, differences.length);
await done(0);
