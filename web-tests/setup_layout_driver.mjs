// Drives req/setup/aspects, req/setup/image, req/setup/loading, req/shell/status-bar/calls and req/shell/channels/rows in headless
// Chromium against the stand-in Google of stand_in_drive.mjs serving ROOT: Study Setup's own layout (the stages across the top, the
// rail of four tabs with Study Settings' six sub-tabs nested in it, one column on a narrow window, no viewer or left bar on show), an
// image chosen linking to the study page and reading nothing of it, a place emptied and marked loading while the store is read, a late
// answer painting nothing, and the store's and GitHub's calls shown in the status bar. Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/setup_layout_driver.mjs ANSWERS STUDIES ROOT [SHOTS]
import path from "node:path";
import { standIn } from "./stand_in_drive.mjs";
import { idle } from "./page_until.mjs";
import { held } from "./held.mjs";
import { unsettled } from "./page_acts.mjs";
import { expecting } from "./harness.mjs";

const [answers, studies, rootDir, shots] = process.argv.slice(2);
const { w, drive, open, check, done } = await standIn({ answers, studies, rootDir });
const shot = (page, name) => shots && page.screenshot({ path: path.join(shots, name + ".png") });
// the sub-tab that reads GitHub finds the model schema there
w.github.serves("teststudy", { schema: { title: "Test model", description: "version 1 of the format" } });
// a shot for a person to look at has two device pixels to a CSS pixel
const SHARP = shots ? { scale: 2 } : {};
const folders = (page) => page.waitForFunction(() => document.querySelectorAll("#data-tree .tree-folder").length === 2);
const seen = (page, sel) => page.evaluate((sel) => !!document.querySelector(sel)?.checkVisibility({ visibilityProperty: true }), sel);
const cells = (page) => page.evaluate(() => [...document.querySelectorAll("#folder-items .cell .name")].map((n) => n.textContent));
const chip = (page) => page.evaluate(() => { const c = document.querySelector('#sb-calls [data-server="store"]'); return c ? { text: c.textContent.trim(), turning: c.classList.contains("on"), logo: !!c.querySelector("svg") } : null; });
// the listing of a folder's own files, kept back until released
// an image's number in the study index file the page wrote
const imageNumber = (id) => JSON.parse(drive.files.find((f) => f.name === "RaunTruth-images.json").bytes.toString()).images.find((i) => i.id === id)?.n;
const holdListing = (id) => { const h = held(); drive.hold = (call) => (call.kind === "list" && call.parent === id ? h.hold() : null); return h; };

// the study's own page: its menu item opens Study Setup in a new page, and says so
let page = await open(true, SHARP);
await page.click("#user-menu summary");
await shot(page, "0-menu");
const item = await page.evaluate(() => { const a = $("#open-setup"); return [a.target, a.rel, !!a.querySelector("svg.new-page"), a.lastElementChild?.matches("svg.new-page")]; });
await check(item[0] === "_blank" && /noopener/.test(item[1]) && item[2] && item[3], "Study Setup… opens in a new page and carries the new-page icon at its end", item);
// a call to the store shows in the status bar while it is in flight, here too
const listing = held();
drive.hold = (call) => (call.kind === "list" ? listing.hold() : null);
await page.keyboard.press("Escape");
await unsettled(page).click("#load-remote");
await listing.asked;
await page.waitForFunction(() => document.querySelector('#sb-calls [data-server="store"]'));
const main = await chip(page);
await check(main?.turning && main.logo && /^Loading from Google Drive/.test(main.text), "on the study's page, a call to the store shows its logo turning in the status bar", main);
drive.hold = () => null; listing.release();
await page.waitForFunction(() => !document.querySelector("#sb-calls [data-server]"));
await check(true, "and it goes once the store has answered");
await page.context().close();

// Study Setup: the default layout
// the images Study Setup lists are the kinds the study opens: here TIFFs, a PNG and a JPEG
const KINDS = { files: { from: ["drive"], accept: ".png,.tif,.tiff,.jpg", empty: "Load an image." } };
page = await open(true, { setup: true, study: KINDS, ...SHARP });
await folders(page);
await idle(page);
const layout = await page.evaluate(() => {
  const rail = document.querySelector("#setup-rail"), box = rail.getBoundingClientRect();
  const all = [...rail.querySelectorAll("button")], nested = all.filter((b) => b.closest("[role=group]") && rail.contains(b.closest("[role=group]")));
  const top = all.filter((b) => !nested.includes(b)), pressed = (b) => b.getAttribute("aria-pressed");
  return {
    top: top.map((b) => [b.textContent.trim(), pressed(b)]), nested: nested.map((b) => [b.textContent.trim(), pressed(b)]),
    inside: nested.every((b) => { const r = b.getBoundingClientRect(); return r.left >= box.left && r.right <= box.right && r.left > top[0].getBoundingClientRect().left; }),
    under: nested.every((b) => b.getBoundingClientRect().top > top[0].getBoundingClientRect().bottom && b.getBoundingClientRect().bottom <= top[1].getBoundingClientRect().top + 1),
    panels: [...document.querySelectorAll("#setup-aspect > [data-panel]")].filter((p) => p.checkVisibility({ visibilityProperty: true })).map((p) => p.dataset.panel),
    stages: [...document.querySelectorAll("#stage-steps > li")].map((li) => [li.dataset.stage, li.getAttribute("aria-current")]),
  };
});
await check(layout.top.map((r) => r[0]).join() === "Study Settings,Images & Models,Literature,Results", "the rail holds four tabs: Study Settings, Images & Models, Literature, Results", layout.top);
await check(layout.nested.map((r) => r[0]).join() === "Study,Image View Defaults,Models,Algorithm,Permissions,Sources",
  "under Study Settings six nested buttons: Study, Image View Defaults, Models, Algorithm, Permissions, Sources", layout.nested);
await check(layout.inside && layout.under, "they sit inside the rail's own box, indented, between Study Settings and Images & Models: no second column", layout);
await check(layout.top.map((r) => r[1]).join() === "false,true,false,false" && layout.nested.every((r) => r[1] !== "true") && layout.panels.join() === "images",
  "the page opens on Images & Models, its panel alone on show", layout);
await check(layout.stages.map((s) => s[0]).join() === "Setup,Develop,Analyze,Review,Public" && layout.stages.filter((s) => s[1] === "step").length === 1,
  "the five stages run across the top, one of them the current", layout.stages);
const at = layout.stages.findIndex((s) => s[1] === "step");
const acts = await page.evaluate(() => ["#stage-up", "#stage-back"].map((s) => document.querySelector(s)).filter((b) => !b.hidden).map((b) => b.textContent.trim()));
await check(acts.length === (at > 0 ? 1 : 0) + (at < 4 ? 1 : 0) && acts.every((t) => /^(Promote to|Move back to) /.test(t)),
  "the cogwheel's menu offers promoting and moving back, where there is a stage to go to", acts);
const old = await page.evaluate(() => {
  const words = ["Ground Truth", "People", "Set up Analysis Files", "Analysis Files"];
  const said = [...document.querySelectorAll("body *")].filter((e) => !/^(SCRIPT|STYLE)$/.test(e.tagName)
    && [...e.childNodes].some((n) => n.nodeType === 3 && words.includes(n.textContent.replace(/…/g, "").trim()))).map((e) => e.id || e.tagName);
  return { said, ids: ["#setup-dlg", "#truth-panel", "#marks-box", "#gt-setup", "#gt-box", "#people-title"].filter((s) => document.querySelector(s)) };
});
await check(!old.said.length && !old.ids.length, "no element says Ground Truth, People, Set up Analysis Files or Analysis Files, and #setup-dlg is gone", old);
for (const sel of ["#view", "#left", "#image-box", ".toolbar"]) await check(!(await seen(page, sel)), `nothing of the viewer or the left bar is on show: ${sel}`);
await check((await seen(page, "#data-tree")) && !(await seen(page, "#sharing-box")) && !(await seen(page, "#batch-bar")) && !(await seen(page, "#results-box")), "Images shows the folders and none of the other aspects");
// nothing chosen: Images' boxes stand empty, each saying what it waits for, their controls disabled
const empty = await page.evaluate(() => ({
  view: !!$("#folder-view").checkVisibility({ visibilityProperty: true }), title: $("#folder-title").textContent,
  boxes: ["#folder-box", "#image-panel", "#tags-box"].map((s) => document.querySelector(s).checkVisibility({ visibilityProperty: true })),
  says: ["#folder-name", "#image-panel-name", "#tags-for"].map((s) => document.querySelector(s).textContent),
  off: ["#update-previews", "#tags-add", "#tags-add-go", "#batch-all"].map((s) => document.querySelector(s).disabled),
  open: $("#image-open").checkVisibility({ visibilityProperty: true }),
  hint: !!document.querySelector("#side-hint"),
}));
await check(empty.view && empty.title === "No folder chosen" && empty.boxes.every(Boolean) && empty.says.join() === "No folder chosen,No image chosen,No folder or image chosen"
  && empty.off.every(Boolean) && !empty.open && !empty.hint, "with nothing chosen, the folder view and every box beside it show, empty, their controls disabled and no Open image…", empty);
const opening = await page.evaluate(() => $("#status").textContent);
await check(opening === "Ready.", "the status line asks for no image: the page has no Load", opening);
await shot(page, "1-opens");
if (shots && at < 4) {
  await page.click("#stage-menu > summary"); await page.hover("#stage-up"); await shot(page, "1-promote-hovered"); await page.mouse.move(0, 0);
  await page.click("#stage-up");
  await shot(page, "1-promote-asked"); await page.keyboard.press("Escape");
}

// a folder chosen: its place emptied and marked loading while the store is read, the call in the status bar
const [top, sub] = await page.evaluate(() => [...document.querySelectorAll("#data-tree .tree-folder")].map((f) => f.dataset.id));
const name = (id) => `#data-tree .tree-folder[data-id="${id}"] > .row .name`;
await page.click(name(top));
await check(await page.evaluate(() => document.querySelectorAll("#folder-items .cell").length > 1), "the top folder's images listed");
const first = await cells(page);
let h = holdListing(sub);
await unsettled(page).click(name(sub));
await h.asked;
const waiting = await page.evaluate(() => ({ cells: document.querySelectorAll("#folder-items .cell").length, wait: document.querySelector("#folder-items .net-wait")?.textContent.trim() || null,
  busy: $("#folder-items").getAttribute("aria-busy"), sums: document.querySelectorAll("#folder-summary dd").length, title: $("#folder-title").textContent }));
await check(waiting.cells === 0 && /Loading sub's images from Google Drive/.test(waiting.wait || "") && waiting.busy === "true" && waiting.sums === 0 && waiting.title === "sub",
  "another folder chosen, the grid and the sums drop the folder before at once and say what is loading", waiting);
const during = await chip(page);
await check(during?.turning && /^Loading from Google Drive: sub's images/.test(during.text), "the status bar names the store and what is read from it, its logo turning", during);
await shot(page, "2-loading");
drive.hold = () => null; h.release();
await page.waitForFunction(() => document.querySelectorAll("#folder-items .cell").length === 1 && !document.querySelector("#folder-items .net-wait"));
await idle(page);
await check((await cells(page)).join() === "c.png" && !(await chip(page)) && (await page.evaluate(() => !$("#folder-items").hasAttribute("aria-busy"))), "its images drawn, the place and the status bar say no more of it", [await cells(page), await chip(page)]);

// a tag added to the folder: while the store takes the write the status bar says it is saving, not loading
{
  const w = held();
  drive.hold = (call) => (call.kind === "write" ? w.hold() : null);
  await page.fill("#tags-add", "acme-tag");
  await unsettled(page).click("#tags-add-go");
  await w.asked;
  const saving = await chip(page);
  await check(/^Saving to Google Drive/.test(saving?.text || ""), "while a tag is written the status bar says Saving to the store", saving);
  await check(!/^Saved the tag/.test(await page.textContent("#status")), "while the store still holds the write, the status line does not say the tag is saved", await page.textContent("#status"));
  drive.hold = () => null; w.release();
  await idle(page);
  await check(await page.textContent("#status") === "Saved the tag acme-tag to the study.", "once the write is taken the status line says the tag, as it was kept, is saved to the study", await page.textContent("#status"));
  const onTiles = await page.evaluate(() => [...document.querySelectorAll("#folder-items .cell")].map((c) => [...c.querySelectorAll(".tag-chip.inherited")].map((t) => t.textContent).join()));
  await check(onTiles.length === 1 && onTiles[0] === "acme-tag", "and the folder's images show it at once, with no reading of the folder again", onTiles);
  await shot(page, "6-tag-saved");
  // a write the store refuses is said not to be saved
  drive.outage = "writes";
  await page.fill("#tags-add", "acme-refused");
  await expecting(/./, async () => { await page.click("#tags-add-go"); await idle(page); }, { maybe: true });
  await check(/^Not saved to Google Drive: /.test(await page.textContent("#status")), "a write the store refuses is said not to be saved", await page.textContent("#status"));
  drive.outage = null;
}

// a late answer: the folder chosen since keeps the place
h = holdListing(sub);
await page.click(name(top));
await check(await page.evaluate((n) => document.querySelectorAll("#folder-items .cell").length === n, first.length), "the top folder's images listed again");
h = holdListing(sub);
await unsettled(page).click(name(sub));
await h.asked;
drive.hold = () => null;
await unsettled(page).click(name(top));
await page.waitForFunction((n) => document.querySelectorAll("#folder-items .cell").length === n, first.length);
h.release();
await idle(page);
const late = await page.evaluate(() => ({ title: $("#folder-title").textContent, dropped: shellForTests.calls.record.filter((r) => r.outcome === "superseded" && r.into === "folder-items").length }));
await check((await cells(page)).join() === first.join() && late.title !== "sub" && late.dropped >= 1, "an answer for a folder since left paints nothing, and the page records that it was dropped", [await cells(page), late]);
await shot(page, "3-folder");

// an image chosen: beside the grid, Open image… its link to the study page, and nothing of the image read
await check(!(await seen(page, "#image-open")), "with a folder but no image chosen, there is no Open image…");
const readFrom = drive.calls.length, saidBefore = await page.evaluate(() => $("#status").textContent);
await page.click("#folder-items .cell");
await idle(page);
const link = await page.evaluate(() => { const a = $("#image-open"); return { shown: a.checkVisibility({ visibilityProperty: true }), href: a.href, target: a.target, rel: a.rel,
  id: document.querySelector("#folder-items .cell.chosen")?.dataset.id ?? null }; });
const to = link.href ? new URL(link.href) : null;
await check(link.shown && link.id && to?.origin + to?.pathname === new URL("teststudy", page.url()).href && to?.hash === "#" + imageNumber(link.id)
  && link.target === "_blank" && /noopener/.test(link.rel), "an image chosen, Open image… shows, a link opening the study page in a new page at the image's own address, its number in the study index", link);
// the folder's previews file, by what Drive holds in it (its name is the page's business)
const previews = drive.files.find((f) => f.parent === drive.get(link.id)?.parent && /previews/.test(f.name))?.id;
const read = drive.calls.slice(readFrom).filter((c) => (c.kind === "download" || c.kind === "piece") && [link.id, previews].includes(c.id));
await check(previews && !read.length, "choosing an image reads nothing of the image or its previews", { previews, read });
await check((await seen(page, "#folder-items .cell.chosen")) && (await cells(page)).join() === first.join() && !(await seen(page, "#view")), "an image chosen is outlined in its grid, which stays, and no viewer shows", await cells(page));
await check(!(await page.evaluate(() => !!document.querySelector("#image-dlg, dialog #view"))), "the page has no dialog to show the image in");
const said = await page.evaluate(() => $("#status").textContent);
await check(said === saidBefore, "the status line tells of no image loaded", [saidBefore, said]);
await shot(page, "4-image");

// the tabs and sub-tabs, one chosen at a time
const shown = (page) => page.evaluate(() => ({
  panels: [...document.querySelectorAll("#setup-aspect > [data-panel]")].filter((p) => p.checkVisibility({ visibilityProperty: true })).map((p) => p.dataset.panel),
  top: [...document.querySelectorAll("#setup-rail button")].filter((b) => !b.closest("[role=group]") && b.getAttribute("aria-pressed") === "true").map((b) => b.textContent.trim()),
  nested: [...document.querySelectorAll("#setup-rail [role=group] button")].filter((b) => b.getAttribute("aria-pressed") === "true").map((b) => b.dataset.sub),
}));
const SUBS = ["study", "view_defaults", "models", "algorithm", "permissions", "sources"];
await page.click('#setup-rail button[data-aspect="settings"]');
let got = await shown(page);
await check(got.panels.join() === "study" && got.top.join() === "Study Settings" && got.nested.join() === "study", "choosing Study Settings chooses its first sub-tab, Study, whose panel shows alone", got);
for (const sub of SUBS) {
  await page.click(`#setup-rail button[data-sub="${sub}"]`);
  got = await shown(page);
  await check(got.panels.join() === sub && got.top.join() === "Study Settings" && got.nested.join() === sub, `the ${sub} sub-tab shows its own panel and hides the others, one pressed at each level`, got);
  await shot(page, "5-" + sub);
}
await page.click('#setup-rail button[data-sub="permissions"]');
await check(await seen(page, "#sharing-box") && !(await seen(page, "#data-tree")), "Permissions holds the sharing, none of the images' folders");
const tab = async (word, shows, hides) => {
  await page.click(`#setup-rail button[data-aspect="${word}"]`);
  const g = await shown(page), sees = [];
  for (const s of shows) sees.push(await seen(page, s));
  for (const s of hides) sees.push(!(await seen(page, s)));
  await check(g.panels.join() === word && g.top.length === 1 && !g.nested.length && sees.every(Boolean), `${word} shows its own panel alone, no sub-tab pressed`, { g, sees });
  await shot(page, "5-" + word);
};
await tab("literature", ["#literature-box"], ["#data-tree", "#sharing-box", "#results-box"]);
await tab("results", ["#results-box"], ["#data-tree", "#sharing-box", "#literature-box"]);
await tab("images", ["#data-tree", "#folder-view"], ["#sharing-box", "#results-box", "#literature-box"]);

// a narrow window: the chosen panel is one column, each of its sections under the one before, none beside another
await page.setViewportSize({ width: 600, height: 900 });
for (const [word, sub] of [["images"], ["settings", "permissions"], ["literature"], ["results"], ["settings", "study"]]) {
  await page.click(sub ? `#setup-rail button[data-sub="${sub}"]` : `#setup-rail button[data-aspect="${word}"]`);
  const col = await page.evaluate(() => {
    const panel = [...document.querySelectorAll("#setup-aspect > [data-panel]")].find((p) => p.checkVisibility({ visibilityProperty: true }));
    const els = [...panel.children].filter((e) => e.checkVisibility({ visibilityProperty: true }));
    const parts = els.map((e) => e.getBoundingClientRect()).sort((a, b) => a.top - b.top);
    return { spills: els.filter((e) => e.scrollHeight > e.clientHeight + 1).map((e) => e.id || e.tagName), panel: panel.dataset.panel, left: parts.map((r) => Math.round(r.left)), stacked: parts.every((r, i) => !i || r.top >= parts[i - 1].bottom - 1), n: parts.length,
      inside: parts.every((r) => r.right <= innerWidth + 1) };
  });
  await check(new Set(col.left).size <= 1 && col.stacked && col.inside && !col.spills.length, `at 600 px ${col.panel} is one column: every section's left edge equal, none beside another, none spilling over the next`, col);
  await shot(page, "5-narrow-" + col.panel);
}
await page.setViewportSize({ width: 1400, height: 900 });

// the GitHub read shows in the status bar as the store's does (req/shell/status-bar/calls, req/setup/github-facts)
{
  // another study's: the Sources sub-tab has read teststudy's already, and a study is read once in a visit
  w.github.serves("elsewhere", { schema: { title: "Elsewhere model", description: "version 1 of the format" } });
  const read = held();
  w.github.holds(() => read.hold());
  await page.evaluate(async () => {
    const base = document.querySelector('script[type=module][src*="setup.js"]').src;
    window.reading = (await import(new URL("../shared/github.js", base).href)).facts("elsewhere", { calls: shellForTests.calls });
  });
  await read.asked;
  const gh = await page.evaluate(() => { const c = document.querySelector('#sb-calls [data-server="github"]'); return c && { text: c.textContent.trim(), turning: c.classList.contains("on"), logo: !!c.querySelector("svg use") }; });
  await check(gh?.turning && gh.logo && /^Loading from GitHub/.test(gh.text), "a GitHub read held shows a chip for GitHub in the status bar, its logo turning", gh);
  w.github.holds(() => null); read.release();
  await page.evaluate(() => window.reading);
  await idle(page);
  await check(!(await page.evaluate(() => document.querySelector('#sb-calls [data-server="github"]'))), "and the chip goes once GitHub has answered");
}

// the channel rows lay themselves out in any host (req/shell/channels/rows): one line a row, four tracks, as in the study's own list
{
  const rows = await page.evaluate(async () => {
    const { channelRows } = await import(new URL("../shared/channel_rows.js", document.querySelector('script[type=module][src*="setup.js"]').src).href);
    const host = Object.assign(document.createElement("div"), { id: "bare-host" });
    document.body.append(host);
    const channels = ["DAPI", "CD31"].map((name, k) => ({ name, colour: ["#4c8dff", "#ff4c4c"][k], on: true, black: 0, white: 255, base: { black: 0, white: 255 } }));
    channelRows({ host, channels });
    const row = host.querySelector(".channel"), style = getComputedStyle(row), kids = [...row.children].map((c) => c.getBoundingClientRect());
    const out = { display: style.display, tracks: style.gridTemplateColumns.split(" ").length, oneLine: kids.every((r) => Math.abs(r.top + r.height / 2 - (kids[0].top + kids[0].height / 2)) < 12),
      rowsStacked: host.querySelectorAll(".channel").length === 2 && host.querySelectorAll(".channel")[1].getBoundingClientRect().top >= row.getBoundingClientRect().bottom - 1 };
    host.remove();
    return out;
  });
  await check(rows.display === "grid" && rows.tracks === 4 && rows.oneLine && rows.rowsStacked, "channel rows in a host that is not #channels are grids of four tracks, one line each, one row under the next", rows);
}

// the page opened again starts from the default layout, whatever it showed
await page.reload(); // visits again on purpose (a reload is the subject): the layout a second visit opens on is the requirement
await folders(page);
await idle(page);
const again = await page.evaluate(() => [document.querySelector('#setup-rail > button[aria-pressed="true"]')?.dataset.aspect, document.documentElement.dataset.sel || null, $("#folder-title").textContent === "No folder chosen"]);
await check(again[0] === "images" && again[1] === null && again[2], "opened again, the page is back on Images with nothing chosen", again);
await done(0);
