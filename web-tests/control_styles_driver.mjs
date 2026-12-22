// Drives req/shell/controls/one-look in headless Chromium against the stand-in Google of stand_in_drive.mjs serving ROOT: the
// controls on show in several views of the study's page and of Study Setup, each kind held to one look for its place. A
// control's kind and place are read from what it is (a bordered button with words, one with an icon alone, a text field, a
// link, a dialog's bottom row), never from a list of ids. Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/control_styles_driver.mjs ANSWERS STUDIES ROOT IMAGE [SHOTS]
import path from "node:path";
import { standIn } from "./stand_in_drive.mjs";
import { openFromDrive } from "./drive_open.mjs";
import { fromScratch } from "./annotating.mjs";
import { atRest } from "./page_motions.mjs";
import { idle, orMissed } from "./page_until.mjs";
import { aspect } from "./setup_page.mjs";
import { STEP } from "./deadlines.mjs";

const [answers, studies, rootDir, image, shots] = process.argv.slice(2);
const { w, open, check, done } = await standIn({ answers, studies, rootDir });
// the study's schema on GitHub, as every study has one, which Folders & sources reads once it scrolls into view beside People & sharing
w.github.serves("teststudy", { schema: { title: "Fake model format" } });
const SHARP = shots ? { scale: 2 } : {};
const shot = (page, name) => shots && page.screenshot({ path: path.join(shots, name + ".png") });

// every control on show, by kind and place: {kind, place, name, height, width, radius, padding, background, colour, line}
const controls = (page) => page.evaluate(() => {
  const seen = (e) => e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && e.getBoundingClientRect().width > 0;
  const top = [...document.querySelectorAll("dialog[open]")].filter((d) => d.matches(":modal")).pop();
  const scope = top || document;
  // rows of a list (Open Image's among them), tabs, the cells of a map, a rail's entries, the status bar's items and the keys legend's rows are not buttons of a rank
  const ROWS = "#remote-list > *, [role=option], [role=tab], [role=listbox] *, [role=list] > *, [role=tree] *, nav *, #statusbar *, .mm-areas *, .mm-head *, #gt-counters *, #gt-bar *, .zoom *, .chip *, .keys-legend *, summary";
  // a bar, or a row among other things: the toolbar, a box's header, the stage band, an image's tile or row
  const place = (e) => (e.closest(".toolbar, .sec-head, #stage-steps, #images-rows .img-row") ? "bar" : e.closest("body > header") ? "header" : "panel");
  const words = (e) => (e.textContent || "").replace(/\s+/g, " ").trim();
  const out = [];
  for (const e of scope.querySelectorAll("button, input[type=text], input[type=search], input[type=number], input:not([type]), select, a[href]")) {
    // a help (?), round and small, is a kind of its own, the same wherever it is
    if (!seen(e) || e.matches(ROWS) || e.closest("[data-list-rows]") || e.matches(".help")) continue;
    const cs = getComputedStyle(e), r = e.getBoundingClientRect(), bordered = parseFloat(cs.borderTopWidth) > 0 && cs.borderTopStyle !== "none";
    // a link in a sentence is a kind of its own, underlined among the words it sits in
    const kind = e.matches("p a[href]") ? "inline" : e.matches("a[href], button.link") ? "link" : e.matches("input, select") ? "field"
      : !bordered ? null : words(e) ? "button" : "icon";
    if (!kind) continue;
    out.push({ kind, place: place(e), name: words(e).slice(0, 30) || e.getAttribute("aria-label") || e.id, height: Math.round(r.height), width: Math.round(r.width),
      radius: cs.borderTopLeftRadius, padding: cs.paddingLeft, background: cs.backgroundColor, colour: cs.color, line: cs.textDecorationLine, size: cs.fontSize,
      capital: !/^[a-z]/.test(words(e)) });
  }
  // a dialog's bottom row: its buttons in order, and which is the primary
  const row = top && [...top.querySelectorAll(".dlg-row.end button")].filter(seen);
  return { out, row: row ? row.map((b) => [words(b), b.classList.contains("primary")]) : null };
});

const HEIGHT = { panel: 32, header: 32, bar: 28 };
let swept = 0, inlines = 0;
const dialogs = [], unlike = [];
// every view is swept before the run fails, so that one run names all that is unlike
const same = (ok, what, seen) => { if (!ok) unlike.push(`${what}: ${JSON.stringify(seen)}`); };
// one view's controls held to the looks: where: the view's name, for the message
async function held(page, where) {
  await idle(page);
  const { out, row } = await controls(page);
  swept += out.length;
  const odd = (list) => list.map((c) => `${c.name} (${c.place}: ${c.height}×${c.width}, radius ${c.radius}, padding ${c.padding})`);
  const buttons = out.filter((c) => c.kind === "button"), icons = out.filter((c) => c.kind === "icon"), fields = out.filter((c) => c.kind === "field"), links = out.filter((c) => c.kind === "link");
  same(buttons.every((c) => c.height === HEIGHT[c.place]), `${where}: a button with words is 32 px tall in a panel or a dialog, 28 in a bar`, odd(buttons.filter((c) => c.height !== HEIGHT[c.place])));
  same(icons.every((c) => c.height === HEIGHT[c.place] && c.width === c.height && c.radius === icons[0].radius),
    `${where}: a button of an icon alone is a square of its place's height, every one with the same corners`, odd(icons.filter((c) => c.height !== HEIGHT[c.place] || c.width !== c.height || c.radius !== icons[0].radius)));
  same(new Set(fields.map((c) => [c.height, c.padding, c.background, c.radius].join())).size <= 1, `${where}: the text fields share one look`, odd(fields));
  same(new Set(links.map((c) => [c.colour, c.line].join())).size <= 1, `${where}: the links share one look`, links.map((c) => `${c.name}: ${c.colour} ${c.line}`));
  const inline = out.filter((c) => c.kind === "inline");
  same(inline.every((c) => c.line === "underline" && (!links.length || c.colour === links[0].colour)), `${where}: a link in a sentence is underlined, in the links' colour`,
    inline.map((c) => `${c.name}: ${c.colour} ${c.line}`));
  inlines += inline.length;
  const lower = out.filter((c) => !c.capital && c.kind !== "field" && c.kind !== "inline");
  same(!lower.length, `${where}: every control's words begin with a capital`, lower.map((c) => c.name));
  if (row) {
    dialogs.push(where);
    const primary = row.findIndex((b) => b[1]);
    same(primary < 0 || primary === row.length - 1, `${where}: the dialog's primary button is the last of its row`, row);
  }
  await shot(page, where.replace(/\W+/g, "-").toLowerCase());
}

// ---- the study's page ----
let page = await open(true, { ...SHARP });
await held(page, "no image");
// the empty viewer's tip with a link in its words, reached by Next tip
for (let i = 0; i < 80 && !(await page.evaluate(() => !!document.querySelector("#idle-tip p a[href]"))); i++) await page.click("#idle-tip-next");
// the pointer off Next tip, which a hover underlines
await page.mouse.move(0, 0);
await held(page, "no image, a tip with a link");
await page.click("#load-remote");
await orMissed(page.waitForFunction(() => document.querySelector("#remote-list").childElementCount > 0, null, { timeout: STEP }));
await check(await page.evaluate(() => document.querySelector("#remote-dlg").open && document.querySelector("#remote-list").childElementCount > 0), "the Open Image dialog opens, listing the study's images");
await atRest(page, "#remote-dlg");
await held(page, "Open Image");
await page.keyboard.press("Escape");
await openFromDrive(page, image);
// the Open Image dialog's closing over, which left the buttons still shrinking
await atRest(page, "#remote-dlg");
await held(page, "image open");
await fromScratch(page, "#run");
await held(page, "after a run");
await page.evaluate(() => document.querySelector("#fx-done").click());
await page.waitForFunction(() => !document.querySelector("#gt-submit").disabled);
await page.click("#gt-submit");
await check(await page.evaluate(() => document.querySelector("#gt-dlg").open), "Upload opens its dialog");
await atRest(page, "#gt-dlg");
await held(page, "Upload Analysis");
await page.context().close();

// ---- Study Setup ----
// the images Study Setup lists are the kinds the study opens
page = await open(true, { setup: true, study: { files: { from: ["drive"], accept: ".png,.tif,.tiff,.jpg", empty: "Load an image." } }, ...SHARP });
await page.waitForFunction(() => document.querySelectorAll("#setup-rail [data-folder]").length > 0);
await held(page, "Study Setup");
await page.click("#setup-rail [data-folder]");
await check(await page.evaluate(() => document.querySelectorAll("#images-rows .img-row").length > 0), "the folder's images listed");
await page.check("#batch-all");
await held(page, "Study Setup, a folder");
await aspect(page, "permissions");
await held(page, "Study Setup, Permissions");

// the sweep covered the views it names: their controls, and the dialogs among them
await check(!unlike.length, "the controls of a kind and place share one look", unlike);
await check(inlines > 0, "the sweep met a link in a sentence", { inlines });
await check(swept >= 47 && dialogs.length === 2, "the sweep held the controls of nine views, two of them dialogs", { swept, dialogs });
await done(0);
