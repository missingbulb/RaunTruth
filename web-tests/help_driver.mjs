// Drives the page (web/) in headless Chromium on TestStudy, with a stand-in worker answering from ANSWERS
// (tests/test_study_runs.py), and checks the page's one way of explaining a control (req/shell/help): a [data-help]
// element's help in the tip box while hovered, the pointer resting on the box, Escape closing it, a tap showing it, and
// a screen reader given the help as the element's description. Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/help_driver.mjs ANSWERS IMAGE.png STUDIES
// How it works: past the page's own controls, it plants controls of its own in the page (a row too crowded for a help
// to its right, one at the window's edge, one with room; a button a press swaps for another under the pointer) and
// hides the tip box as another of its users does, since the page has no such controls to place a help against; the
// help box is then read as a person sees it.
import { testWorld, fromScratch, mustHold, idle, orMissed, look, act } from "./world.mjs";
import { EARLY } from "./early_messages.mjs";
import { helpTip } from "./help_tip.mjs";
import { PAST_REST, STEP } from "./deadlines.mjs";

const [answers, image, studies] = process.argv.slice(2);

const STAND_IN = `
const A = await (await fetch("answers.json")).json();
const bytes = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
postMessage({ type: "ready", info: A.ready.teststudy });
onmessage = ({ data: m }) => {
  if (m.type === "open") { const images = bytes(A.images); postMessage({ type: "opened", meta: A.opened, images }, [images.buffer]); }
  else if (m.type === "call") { const b = bytes(A.mask); postMessage({ type: "result", action: m.action, meta: A.count, bytes: b, echo: m.echo }, [b.buffer]); }
};`;
const w = await testWorld({ answers, studies, serves: { "/web/worker.js": () => EARLY + STAND_IN, "/web/vendor/wheels.json": "[]" } });
w.studies.fromThisComputer("teststudy");
const device = w.device().signedInAs(w.tagger());
const page = await device.opens("teststudy");

await page.setInputFiles("#file", image);
await page.waitForFunction(() => document.querySelector("#status").textContent === "Image loaded." && document.querySelector("#run")?.disabled === false);
await fromScratch(page, "#run");
await page.waitForFunction(() => document.querySelector("#analysis-box .edge-why")?.checkVisibility());

const MARK = "#analysis-box .edge-why";
const tip = () => look(page, () => { const t = document.querySelector("#tip"); return t.checkVisibility() ? t.textContent : null; });
const help = await look(page, (s) => document.querySelector(s).dataset.help, MARK);

// a hover waits a moment before its help shows: none drawn in the same moment the pointer arrives
const atOnce = await act(page, (s) => {
  document.querySelector(s).dispatchEvent(new PointerEvent("pointerover", { bubbles: true, pointerType: "mouse" }));
  return document.querySelector("#tip").checkVisibility();
}, MARK);
await mustHold(!atOnce, "a hover's help does not show the moment the pointer arrives", atOnce);
await act(page, (s) => document.querySelector(s).dispatchEvent(new PointerEvent("pointerout", { bubbles: true, pointerType: "mouse" })), MARK);
const hovered = async (sel) => { await page.hover(sel); await page.waitForFunction(() => document.querySelector("#tip").checkVisibility()); };
await hovered(MARK);
await mustHold(await tip() === help, "hovering an element with help shows that help in the tip box, a moment later", await tip());
await mustHold(await look(page, () => document.querySelector("#tip").getAttribute("role")) === "tooltip", "the tip box is a tooltip to assistive tech");
// onto the box, across the gap between them: it stays
const t = await page.locator("#tip").boundingBox();
await page.mouse.move(t.x + t.width / 2, t.y + t.height / 2, { steps: 6 });
await idle(page);
await mustHold(await tip() === help, "the pointer moved from the element onto its help box, the box stays", await tip());
// away from both: it closes
await page.mouse.move(2, 2);
await idle(page);
await mustHold(await tip() === null, "the pointer gone from the element and its box, the box closes", await tip());
// Escape closes it, the pointer kept where it is
await hovered(MARK);
await mustHold(await tip() === help, "hovered again, it shows again", await tip());
await page.keyboard.press("Escape");
await mustHold(await tip() === null, "Escape closes it without the pointer moving", await tip());
await page.mouse.move(2, 2); await idle(page);
// the box hidden by another of the page's users of it (a study's own tip under the pointer) is no help showing: a
// hover then waits its moment, as with none shown
// the keyboard in use (Tab: Firefox takes no modifier alone for it), the focus then put on the control
await page.keyboard.press("Tab");
await page.focus("#zoom-in");
await mustHold(await tip() === "Zoom in", "a control given the keyboard's focus shows its help", await tip());
await look(page, () => { document.querySelector("#tip").hidden = true; });
const hiddenBy = await act(page, (s) => {
  document.querySelector(s).dispatchEvent(new PointerEvent("pointerover", { bubbles: true, pointerType: "mouse" }));
  return document.querySelector("#tip").checkVisibility();
}, MARK);
await mustHold(!hiddenBy, "a help the box no longer shows does not make the next hover's show at once", hiddenBy);
await act(page, (s) => document.querySelector(s).dispatchEvent(new PointerEvent("pointerout", { bubbles: true, pointerType: "mouse" })), MARK);
await page.keyboard.press("Escape"); await page.mouse.move(2, 2); await idle(page);
// a tap shows it, and the next tap elsewhere closes it
const tap = (sel) => act(page, (s) => {
  const el = typeof s === "string" ? document.querySelector(s) : document.body, r = el.getBoundingClientRect();
  const at = { bubbles: true, pointerType: "touch", isPrimary: true, clientX: r.left + 2, clientY: r.top + 2 };
  el.dispatchEvent(new PointerEvent("pointerdown", at)); el.dispatchEvent(new PointerEvent("pointerup", at));
}, sel);
await tap(MARK);
await mustHold(await tip() === help, "a tap on the element shows its help", await tip());
await tap(null);
await mustHold(await tip() === null, "the next tap elsewhere closes it", await tip());
// a screen reader hears the element's name, then its help as its description
const a11y = await look(page, (s) => {
  const el = document.querySelector(s), ids = (el.getAttribute("aria-describedby") || "").split(/\s+/).filter(Boolean);
  return { name: el.getAttribute("aria-label"), description: ids.map((i) => document.getElementById(i)?.textContent).join(" ") };
}, MARK);
await mustHold(a11y.name === "Warning" && a11y.description === help, "a screen reader is given the element's short name, and its help as its description", a11y);
// no element of the page carries a native tooltip
const natives = await look(page, () => [...document.querySelectorAll("[title]")].filter((e) => e.localName !== "meta").map((e) => e.outerHTML.slice(0, 80)));
await mustHold(natives.length === 0, "no element of the page carries a native tooltip", natives);

// it opens to the right only where it fits there, covering none of the controls in its row; else below (owner, 2026-12-09)
await look(page, () => {
  const row = Object.assign(document.createElement("div"), { id: "help-rows" });
  row.style.cssText = "position: fixed; inset: 120px 0 auto 0; z-index: 5;";
  row.innerHTML = `<div style="display: flex; gap: 4px; width: 420px; margin-left: 40px;"><button id="crowded" data-help="A help long enough to run over the buttons beside it.">A</button><button>B</button><button>C</button><button>D</button></div>
    <div style="display: flex; justify-content: flex-end; margin-top: 60px;"><button id="at-edge" data-help="A help with no room to its right.">E</button></div>
    <div style="margin-top: 60px; margin-left: 40px;"><button id="roomy" data-help="A help with room to its right.">F</button></div>`;
  document.body.append(row);
});
const placed = {};
for (const id of ["crowded", "at-edge", "roomy"]) { placed[id] = await helpTip(page, `#${id}`); await page.mouse.move(2, 2); await page.keyboard.press("Escape"); }
await mustHold(placed.crowded.side === "below" && placed.crowded.inside, "a help that would cover the controls in its row opens below", placed.crowded);
await mustHold(placed["at-edge"].side === "below" && placed["at-edge"].inside, "a help with no room to its right opens below", placed["at-edge"]);
await mustHold(placed.roomy.side === "right" && placed.roomy.inside, "a help with room to its right, nothing beside it, opens there", placed.roomy);

// a press that brings another control under a pointer left still: that control's help waits for the pointer to move
await look(page, () => {
  document.querySelector("#help-rows").remove();
  const at = Object.assign(document.createElement("button"), { id: "swaps", textContent: "Swap" });
  at.style.cssText = "position: fixed; left: 300px; top: 400px; width: 80px; height: 30px; z-index: 5;";
  at.onclick = () => {
    const slid = Object.assign(document.createElement("button"), { id: "slid", textContent: "Slid" });
    slid.style.cssText = at.style.cssText; slid.dataset.help = "A help on what slid under the pointer.";
    at.replaceWith(slid);
  };
  document.body.append(at);
});
await page.click("#swaps");
const stillShown = await orMissed(page.waitForFunction(() => document.querySelector("#tip").checkVisibility(), null, { timeout: PAST_REST }));
await mustHold(!stillShown, "a control that comes under a pointer left still after a press shows no help", await page.textContent("#tip"));
await page.mouse.move(342, 416);
const moved = await orMissed(page.waitForFunction(() => document.querySelector("#tip").checkVisibility(), null, { timeout: STEP }));
await mustHold(!!moved, "once the pointer moves on it, it does", await look(page, () => ({ el: document.elementFromPoint(342, 416)?.id, hover: document.querySelector("#slid")?.matches(":hover"), tip: document.querySelector("#tip").textContent, help: document.querySelector("#slid")?.dataset.help })));

// a (?) that only explains: a press on it shows its help at once, a press on it shown keeps it, and one elsewhere closes it;
// a control that does something of its own still closes its help as it is pressed
await look(page, () => {
  document.querySelector("#slid").remove();
  for (const [id, cls, left] of [["only-help", "help", 300], ["does-more", "", 500]]) {
    const b = Object.assign(document.createElement("button"), { id, className: cls, textContent: "?" });
    b.style.cssText = `position: fixed; left: ${left}px; top: 400px; z-index: 5;`; b.dataset.help = `The help of ${id}.`;
    document.body.append(b);
  }
});
await page.click("#only-help");
await mustHold(await tip() === "The help of only-help.", "a press on a (?) shows its help", await tip());
await page.click("#only-help");
await mustHold(await tip() === "The help of only-help.", "pressed again, it still shows", await tip());
await page.mouse.click(2, 2);
await mustHold(await tip() === null, "a press elsewhere closes it", await tip());
await hovered("#does-more");
await page.click("#does-more");
await mustHold(await tip() === null, "a control that is no (?) closes its help as it is pressed", await tip());

await w.end(); process.exit(0);
