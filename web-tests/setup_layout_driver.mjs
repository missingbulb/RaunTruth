// Drives req/setup/aspects, req/setup/settings-page, req/setup/image, req/setup/loading, req/shell/status-bar/calls and
// req/shell/channels/rows in headless Chromium against the stand-in Google of stand_in_drive.mjs serving ROOT: Study Setup's own layout
// (the stages across the top, a rail of Images & Models and its folders, then the settings page's stage groups and their sections, one
// scrolling page of them followed by the rail and reached by address, Images & Models a view of the window's height, the rail one row on
// a narrow window, no viewer or left bar on show), what each section reads and when, an image chosen linking to the study page and
// reading nothing of it, a place emptied and marked loading while the store is read, and the store's and GitHub's calls shown in the
// status bar. Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/setup_layout_driver.mjs ANSWERS STUDIES ROOT [SHOTS]
import path from "node:path";
import { standIn } from "./stand_in_drive.mjs";
import { idle, until } from "./page_until.mjs";
import { held } from "./held.mjs";
import { unsettled } from "./page_acts.mjs";
import { expecting } from "./harness.mjs";
import { aspect } from "./setup_page.mjs";
import { folderMenu, answerTagDialog, openDetail } from "./setup_images_page.mjs";

const [answers, studies, rootDir, shots] = process.argv.slice(2);
const { w, root, drive, open, check, done, origin, SUB, studyFile } = await standIn({ answers, studies, rootDir });
const shot = (page, name) => shots && page.screenshot({ path: path.join(shots, name + ".png") });
// Folders & sources, which reads GitHub, finds the model schema there
w.github.serves("teststudy", { schema: { title: "Test model", description: "version 1 of the format" } });
// a shot for a person to look at has two device pixels to a CSS pixel
const SHARP = shots ? { scale: 2 } : {};
const folders = (page) => page.waitForFunction(() => document.querySelectorAll("#setup-rail [data-folder]").length === 2);
// the settings page's sections, in the order the page shows them, and the stages' groups they are in
const SECTIONS = ["about", "people", "sources", "image-view", "literature", "tagging", "results", "algorithm", "article"];
const GROUPS = [["setup", "Initialize", ["About", "People & sharing", "Folders & sources", "Image view defaults", "Literature"]], ["develop", "Tag & Optimize", ["Tagging settings"]],
  ["analyze", "Finalize & Analyze", ["Results", "Algorithm"]], ["review", "Submitted & Published", ["Article"]]];
const marked = (page) => page.evaluate(() => [...document.querySelectorAll("#setup-rail [aria-current=location]")].map((a) => a.dataset.section));
// the page's scroll ended at the section, whether it glided there or jumped
const arrived = (page, id) => page.waitForFunction((id) => { const s = $("#setup-page"), r = document.getElementById(id).getBoundingClientRect();
  return Math.abs(r.top - s.getBoundingClientRect().top) <= 4 || s.scrollTop + s.clientHeight >= s.scrollHeight - 1; }, id);
const views = (page) => page.evaluate(() => ({ images: !$("#images-view").hidden, page: !$("#setup-page").hidden }));
// where a section stands: its top against the page's, whether the page is at its end
const placed = (page, id) => page.evaluate((id) => {
  const s = $("#setup-page"), top = document.getElementById(id).getBoundingClientRect().top - s.getBoundingClientRect().top;
  return { top: Math.round(top), end: s.scrollTop + s.clientHeight >= s.scrollHeight - 1 };
}, id);
const seen = (page, sel) => page.evaluate((sel) => !!document.querySelector(sel)?.checkVisibility({ visibilityProperty: true }), sel);
const cells = (page) => page.evaluate(() => [...document.querySelectorAll("#images-rows .img-row .name")].map((n) => n.textContent));
const chip = (page) => page.evaluate(() => { const c = document.querySelector('#sb-calls [data-server="store"]'); return c ? { text: c.textContent.trim(), turning: c.classList.contains("on"), logo: !!c.querySelector("svg") } : null; });
// an image's number in the study index file the page wrote
const imageAddress = (id) => "#" + JSON.parse(drive.files.find((f) => f.name === "RaunTruth-images.json").bytes.toString()).images.find((i) => i.id === id)?.sha?.slice(0, 7);
// the listing of a folder's own files, kept back until released
const holdListing = (id) => { const h = held(); drive.hold = (call) => (call.kind === "list" && call.parent === id ? h.hold() : null); return h; };

// the study's own page: its menu item opens Study Setup in a new page, and says so
let page = await open(true, SHARP);
await page.click("#user-menu summary");
await shot(page, "0-menu");
const item = await page.evaluate(() => { const a = $("#open-setup"); return [a.target, a.rel, !!a.querySelector("svg.new-page"), a.lastElementChild?.matches("svg.new-page")]; });
await check(item[0] === "_blank" && /noopener/.test(item[1]) && item[2] && item[3], "Study Setup… opens in a new page and carries the new-page icon at its end", item);
// a call to the store shows in the status bar while it is in flight, here too
// (Open Image reads the study's index as it opens)
const listing = held();
drive.hold = (call) => (call.kind === "download" ? listing.hold() : null);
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
// every request the page makes, by address, heard from before it opens
const asked = [];
const hear = async (ctx) => { ctx.on("request", (q) => asked.push(q.url())); };
const times = (part) => asked.filter((u) => u.includes(part)).length;
page = await open(true, { setup: true, study: KINDS, prepare: hear, ...SHARP });
await folders(page);
await idle(page);
const layout = await page.evaluate(() => {
  const rail = document.querySelector("#setup-rail");
  const items = [...rail.children].map((e) => e.matches("a[data-section]") ? ["entry", e.dataset.section, e.firstChild.textContent.trim()] : e.id === "rail-folders" ? ["folders", e.querySelectorAll("[data-folder]").length]
    : ["group", e.dataset.stage, e.querySelector(".rail-stage")?.textContent.trim(), [...e.querySelectorAll("a[data-section]")].map((a) => a.textContent.trim())]);
  // a stage's colour, as its token gives it
  const token = (stage) => { const p = document.createElement("span"); p.style.color = `var(--stage-${stage})`; document.body.append(p); const c = getComputedStyle(p).color; p.remove(); return c; };
  const dots = [...rail.querySelectorAll(".rail-group")].map((g) => [getComputedStyle(g.querySelector(".rail-stage"), "::before").backgroundColor, token(g.dataset.stage)]);
  const heads = [...document.querySelectorAll("#setup-page .set-group")].map((g) => [getComputedStyle(g.querySelector(".set-group-name"), "::before").backgroundColor, token(g.dataset.stage), g.querySelector(".set-group-name").textContent]);
  const scroller = document.querySelector("#setup-page");
  return {
    items, dots, heads, subs: document.querySelectorAll("[data-sub], [data-aspect]").length,
    sections: [...scroller.querySelectorAll(".set-card")].map((c) => [c.id, c.hidden || !!c.closest("[hidden]:not(#setup-page)")]),
    current: [...rail.querySelectorAll("[aria-current=location]")].map((a) => a.dataset.section),
    images: !$("#images-view").hidden, page: !scroller.hidden,
    stages: [...document.querySelectorAll("#stage-steps > li")].map((li) => [li.dataset.stage, li.getAttribute("aria-current")]),
  };
});
await check(layout.items[0].join() === "entry,images,Images & Models" && layout.items[1][0] === "folders" && layout.items[1][1] === 2,
  "the rail opens with Images & Models, its folders under it", layout.items.slice(0, 2));
await check(await page.evaluate(() => document.querySelector("#rail-count").textContent === String(document.querySelectorAll("#images-rows .img-row").length)), "Images & Models in the rail counts the study's images");
await check(JSON.stringify(layout.items.slice(2)) === JSON.stringify(GROUPS.map(([stage, name, list]) => ["group", stage, name, list])),
  "then the stages' groups in their order, Initialize, Tag & Optimize, Finalize & Analyze, Submitted & Published, each listing its sections", layout.items.slice(2));
await check(layout.dots.length === 4 && layout.dots.every(([dot, token]) => dot === token) && layout.heads.every(([dot, token]) => dot === token),
  "each group's dot, in the rail and on the page, is its stage's colour", { dots: layout.dots, heads: layout.heads });
await check(layout.heads.map((h) => h[2]).join() === GROUPS.map((g) => g[1]).join(), "the page names its groups as the rail does", layout.heads);
await check(!layout.subs && layout.sections.map((x) => x[0]).join() === SECTIONS.join() && layout.sections.every((x) => !x[1]),
  "no sub-tab: the nine sections are one page, none of them hidden", layout);
await check(layout.images && !layout.page && layout.current.join() === "images", "the page opens on Images & Models, the settings page hidden", layout);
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
  return { said, ids: ["#setup-dlg", "#truth-panel", "#marks-box", "#gt-setup", "#gt-box"].filter((s) => document.querySelector(s)) };
});
await check(!old.said.length && !old.ids.length, "no element says Ground Truth, People, Set up Analysis Files or Analysis Files, and #setup-dlg is gone", old);
for (const sel of ["#view", "#left", "#image-box", ".toolbar"]) await check(!(await seen(page, sel)), `nothing of the viewer or the left bar is on show: ${sel}`);
await check((await seen(page, "#images-rows")) && !(await seen(page, "#sharing-box")) && !(await seen(page, "#batch-bar")) && !(await seen(page, "#results-box")), "Images & Models shows the images and nothing of the settings");
// Images & Models fills the window's height, down to the status bar
const tall = await page.evaluate(() => [Math.round(document.querySelector("#images-view").getBoundingClientRect().bottom), Math.round(document.querySelector("#statusbar").getBoundingClientRect().top)]);
await check(tall[1] - tall[0] >= 0 && tall[1] - tall[0] <= 24, "Images & Models reaches down to the status bar", tall);
const opening = await page.evaluate(() => $("#status").textContent);
await check(opening === "Ready.", "the status line asks for no image: the page has no Load", opening);
await shot(page, "1-opens");
if (shots && at < 4) {
  await page.click("#stage-menu > summary"); await page.hover("#stage-up"); await shot(page, "1-promote-hovered"); await page.mouse.move(0, 0);
  await page.click("#stage-up");
  await shot(page, "1-promote-asked"); await page.keyboard.press("Escape");
}

// a folder chosen in the rail shows Images & Models
const [top, sub] = await page.evaluate(() => [...document.querySelectorAll("#setup-rail [data-folder]")].map((f) => f.dataset.folder));
const name = (id) => `#setup-rail [data-folder="${id}"]`;
const first = await cells(page);

// a section chosen in the rail: the settings page shown at it, its heading taking the keyboard, its address in the address bar
const visits = await page.evaluate(() => history.length);
for (const id of ["people", "tagging", "algorithm", "about"]) {
  await page.click(`#setup-rail a[data-section="${id}"]`);
  await page.waitForFunction((id) => document.querySelector("#setup-rail [aria-current=location]")?.dataset.section === id, id);
  await arrived(page, id);
  const got = { ...(await placed(page, id)), ...(await views(page)), hash: await page.evaluate(() => location.hash), focus: await page.evaluate(() => document.activeElement?.id), visits: await page.evaluate(() => history.length) };
  await check(got.page && !got.images && (Math.abs(got.top) <= 4 || got.end) && got.hash === `#${id}` && got.focus === `${id}-title` && got.visits === visits,
    `${id} chosen: the settings page shows it at its top, the rail marks it, its heading has the keyboard and the address names it, with no new history entry`, got);
}
await shot(page, "5-page");
// scrolled by the wheel, the rail follows: Results once its top has passed the reading line, Article at the page's end
await page.hover("#setup-page");
for (let k = 0; k < 60 && (await marked(page)).join() !== "results"; k++) { await page.mouse.wheel(0, 120); await idle(page); }
await check((await marked(page)).join() === "results", "scrolled down to Results, the rail marks Results alone", await marked(page));
for (let k = 0; k < 60 && !(await placed(page, "article")).end; k++) { await page.mouse.wheel(0, 400); await idle(page); }
await page.waitForFunction(() => document.querySelector("#setup-rail [aria-current=location]")?.dataset.section === "article");
await check((await marked(page)).join() === "article", "at the page's end the rail marks Article, the last section", await marked(page));
await shot(page, "5-end");
// a section chosen, then the page dragged back to its top by its scrollbar: the rail lets the section chosen go and follows
await page.click('#setup-rail a[data-section="article"]');
await arrived(page, "article");
await idle(page);
// (the headless browser's scrollbars overlay the page and take no press, so the drag is the scroll it makes, with no wheel, touch or key)
await page.evaluate(() => { $("#setup-page").scrollTop = 0; });
await page.waitForFunction(() => $("#setup-page").scrollTop === 0);
await idle(page);
// at the page's very top the reader is in its first section, however many tops sit above the reading line, 30% down the page
const reading = await page.evaluate(() => $("#setup-page").querySelector(".set-card[id]").id);
await page.waitForFunction((id) => document.querySelector("#setup-rail [aria-current=location]")?.dataset.section === id, reading);
await check(reading === "about" && (await marked(page)).join() === reading, "dragged by its scrollbar to the top, the rail marks the first section, not the one chosen before", [reading, await marked(page)]);
// a window too short for the rail: the rail scrolled to its end keeps Images & Models in sight, and a folder's bar of no locked model is not drawn
await page.setViewportSize({ width: 1400, height: 560 });
const railEnd = await page.evaluate(() => {
  const rail = $("#setup-rail"); rail.scrollTop = rail.scrollHeight;
  const box = rail.getBoundingClientRect(), images = rail.querySelector('a[data-section="images"]').getBoundingClientRect(), hit = document.elementFromPoint(images.left + images.width / 2, images.top + images.height / 2);
  return { scrolls: rail.scrollHeight > rail.clientHeight, top: images.top - box.top, bottom: box.bottom - images.bottom, onTop: !!hit?.closest('a[data-section="images"]'),
    bars: [...rail.querySelectorAll("#rail-folders .bar")].map((b) => [b.getAttribute("aria-valuenow"), b.checkVisibility({ visibilityProperty: true })]) };
});
await check(railEnd.top >= -1 && railEnd.bottom >= 0 && railEnd.onTop, "in a short window, the rail scrolled to its end still shows Images & Models, nothing over it", railEnd);
await check(railEnd.bars.length && railEnd.bars.every(([n, shown]) => shown === (n !== "0")), "a folder's progress bar is drawn only once it has a locked model", railEnd.bars);
await page.setViewportSize({ width: 1400, height: 900 });

// Images & Models again, every folder's images listed; each view keeps its own scroll while the other shows
await page.click('#setup-rail a[data-section="images"]');
await check((await views(page)).images && !(await views(page)).page && (await cells(page)).join() === first.join() && (await marked(page)).join() === "images",
  "Images & Models chosen shows its view again, every folder's images listed", await views(page));
await page.setViewportSize({ width: 1400, height: 480 });
const down = await page.evaluate(() => { const r = $("#images-rows"); r.scrollTop = r.scrollHeight; return r.scrollTop; });
await aspect(page, "about");
await page.click('#setup-rail a[data-section="images"]');
const back = await page.evaluate(() => $("#images-rows").scrollTop);
await check(down > 0 && Math.abs(back - down) <= 2, "the images' list, left scrolled for a section, is where it was left", [down, back]);
await page.setViewportSize({ width: 1400, height: 900 });
await aspect(page, "algorithm");
await page.click(name(sub));
await check((await views(page)).images, "a folder chosen in the rail shows Images & Models", await views(page));

// the study's folders read: their place emptied and marked loading while the store is read, the call in the status bar
{
  const h = holdListing(sub);
  await page.reload(); // visits again on purpose (a reload is the subject): what the place shows while the store is read, the listing held
  await h.asked;
  // a device that opened the study asks the listing ahead, before the page is on show: what a person sees is the place once shown
  await page.waitForFunction(() => $("#images-rows").checkVisibility({ visibilityProperty: true }));
  const waiting = await page.evaluate(() => ({ rows: document.querySelectorAll("#images-rows .img-row").length, wait: document.querySelector("#images-rows .net-wait")?.textContent.trim() || null, busy: $("#images-rows").getAttribute("aria-busy") }));
  await check(waiting.rows === 0 && /Loading the study's folders from Google Drive/.test(waiting.wait || "") && waiting.busy === "true", "while the folders are read the rows' place is empty and says what is loading", waiting);
  const during = await chip(page);
  await check(during?.turning && /^Loading from Google Drive: the study's folders/.test(during.text), "the status bar names the store and what is read from it, its logo turning", during);
  await shot(page, "2-loading");
  drive.hold = () => null; h.release();
  await page.waitForFunction(() => document.querySelectorAll("#images-rows .img-row").length > 1 && !document.querySelector("#images-rows .net-wait"));
  await idle(page);
  await check((await cells(page)).join() === first.join() && !(await chip(page)) && (await page.evaluate(() => !$("#images-rows").hasAttribute("aria-busy"))), "the rows drawn, the place and the status bar say no more of it", [await cells(page), await chip(page)]);
}

// a tag added to a folder: while the store takes the write the status bar says it is saving, not loading
{
  const w = held();
  drive.hold = (call) => (call.kind === "write" ? w.hold() : null);
  await folderMenu(page, top, "Tag every image in this folder…");
  await page.fill("#tag-dlg-text", "acme-tag");
  await unsettled(page).click("#tag-dlg-go");
  await w.asked;
  const saving = await chip(page);
  await check(/^Saving to Google Drive/.test(saving?.text || ""), "while a tag is written the status bar says Saving to the store", saving);
  await check(!/^Saved the tag/.test(await page.textContent("#status")), "while the store still holds the write, the status line does not say the tag is saved", await page.textContent("#status"));
  drive.hold = () => null; w.release();
  await idle(page);
  await check(await page.textContent("#status") === "Saved the tag acme-tag to the study.", "once the write is taken the status line says the tag, as it was kept, is saved to the study", await page.textContent("#status"));
  await page.click("#images-rows .img-row .label .name");
  const onRow = await page.evaluate(() => [...document.querySelectorAll("#detail-pane .tags-list .tag-chip.inherited")].map((t) => t.dataset.tag).join());
  await check(/acme-tag/.test(onRow), "and the folder's images show it at once, with no reading of the folder again", onRow);
  await shot(page, "6-tag-saved");
  await page.click("#batch-clear");
  // a write the store refuses is said not to be saved
  drive.outage = "writes";
  await folderMenu(page, top, "Tag every image in this folder…");
  await expecting(/./, async () => { await answerTagDialog(page, { text: "acme-refused" }); await idle(page); }, { maybe: true });
  const refused = await page.evaluate(() => ({ open: $("#tag-dlg").open, msg: $("#tag-dlg-msg").textContent, text: $("#tag-dlg-text").value }));
  await check(refused.open && /^Not saved to Google Drive: /.test(refused.msg) && refused.text === "acme-refused", "a write the store refuses is said not to be saved, in the dialog, the tag typed kept", refused);
  await page.click('#tag-dlg button[value="close"]');
  drive.outage = null;
}

// an image selected: its card's links lead to the study page, and nothing of the image is read
await check(!(await seen(page, "#detail-pane .detail.one")), "with no image selected the detail pane holds no facts");
const readFrom = drive.calls.length, saidBefore = await page.evaluate(() => $("#status").textContent);
await page.click("#images-rows .img-row .label .name");
await idle(page);
const link = await page.evaluate(() => { const a = document.querySelector("#images-rows .img-row a.open-page"), row = a.closest(".img-row"); return { shown: a.checkVisibility({ visibilityProperty: true }), href: a.href, target: a.target, rel: a.rel, id: row.dataset.id }; });
const to = link.href ? new URL(link.href) : null;
await check(link.shown && link.id && to?.origin + to?.pathname === new URL("teststudy", page.url()).href && to?.hash === imageAddress(link.id) && link.target === "_blank" && /noopener/.test(link.rel),
  "a card's Open on the study page shows, a link opening the study page in a new page at an address for the image", link);
const previews = drive.files.find((f) => f.parent === drive.get(link.id)?.parent && /previews/.test(f.name))?.id;
const read = drive.calls.slice(readFrom).filter((c) => (c.kind === "download" || c.kind === "piece") && [link.id, previews].includes(c.id));
await check(!read.length, "selecting an image reads nothing of the image or its previews", { previews, read });
await check((await seen(page, "#detail-pane .detail.one")) && !(await seen(page, "#view")), "the image selected shows in the detail pane and no viewer shows", await cells(page));
await check(!(await page.evaluate(() => !!document.querySelector("#image-dlg, dialog #view"))), "the page has no dialog to show the image in");
const said = await page.evaluate(() => $("#status").textContent);
await check(said === saidBefore, "the status line tells of no image loaded", [saidBefore, said]);
await shot(page, "4-image");

// the selection's bar is one row at the window's width and two at most on a phone; there the rail's entries stand apart, none over another
// wide: the bar's words drawn in DejaVu Sans, the widest of the fonts the tests' machines draw system-ui in, its font put back after
const oneRow = (page, { wide = false } = {}) => page.evaluate((wide) => {
  const bar = $("#batch-bar"), font = (f) => { for (const x of [bar, ...bar.querySelectorAll("button, #batch-for")]) x.style.fontFamily = f; };
  if (wide) font("DejaVu Sans");
  const tops = [...bar.querySelectorAll("button, #batch-for")].filter((b) => b.checkVisibility()).map((b) => { const r = b.getBoundingClientRect(); return r.top + r.height / 2; });
  const rows = $("#images-rows").getBoundingClientRect(), b = bar.getBoundingClientRect();
  const got = { shown: !bar.hidden, rows: 1 + tops.sort((a, b) => a - b).filter((t, k) => k && t - tops[k - 1] > 8).length, out: [...bar.querySelectorAll("button")].filter((x) => x.checkVisibility() && x.getBoundingClientRect().right > innerWidth).length, inside: b.left >= rows.left - 1 && b.right <= rows.right + 1, overList: Math.round(b.height), width: document.documentElement.scrollWidth <= innerWidth };
  if (wide) font("");
  return got;
}, wide);
// in the dark theme the description's field is drawn as the tag field beside it is
const theme = () => page.evaluate(() => document.documentElement.dataset.theme);
await page.click("#theme");
if ((await theme()) !== "dark") await page.click("#theme");
const fields = await page.evaluate(() => [document.querySelector("#detail-pane textarea.desc"), document.querySelector("#detail-pane .tags-add")].map((f) => { const c = getComputedStyle(f); return [c.backgroundColor, c.color, c.borderTopColor]; }));
await check((await theme()) === "dark" && JSON.stringify(fields[0]) === JSON.stringify(fields[1]), "in the dark theme the description's field takes the tag field's colours", fields);
await page.click("#theme");
for (const wide of [false, true]) { const b = await oneRow(page, { wide }); await check(b.shown && b.inside && b.width && b.rows === 1 && !b.out, `at 1400 px the selection's bar is one row inside the list${wide ? ", in the widest font too" : ""}`, b); }
await page.setViewportSize({ width: 390, height: 844 });
{ const b = await oneRow(page); await check(b.shown && b.inside && b.width && b.rows <= 2 && !b.out, "at 390 px the selection's bar takes two rows at most, every control inside the window", b); }
const apart = await page.evaluate(() => {
  const items = [...document.querySelectorAll("#setup-rail a[data-section], #setup-rail #rail-folders button, #setup-rail .rail-stage")].filter((e) => e.checkVisibility()).map((e) => [e.textContent.trim(), e.getBoundingClientRect()]);
  const clash = [];
  for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) {
    const [a, r] = items[i], [b, q] = items[j];
    if (r.left < q.right - 1 && q.left < r.right - 1 && r.top < q.bottom - 1 && q.top < r.bottom - 1) clash.push([a, b]);
  }
  return { clash, tops: [...new Set(items.map(([, r]) => Math.round(r.top + r.height / 2)))].length };
});
await check(!apart.clash.length, "at 390 px no entry of the rail lies over another", apart);
await shot(page, "5-phone");

// a narrow window: the rail is one row across the top, the view under it
await page.setViewportSize({ width: 600, height: 900 });
const row = await page.evaluate(() => {
  const entries = [...document.querySelectorAll("#setup-rail a[data-section]")].map((a) => a.getBoundingClientRect()), view = document.querySelector("#setup-page:not([hidden]), #images-view:not([hidden])").getBoundingClientRect();
  return { tops: [...new Set(entries.map((r) => Math.round(r.top)))], under: entries.every((r) => r.bottom <= view.top + 1), wide: document.documentElement.scrollWidth <= innerWidth };
});
await check(row.tops.length === 1 && row.under && row.wide, "at 600 px the rail is one row above the view, the page no wider than the window", row);
await shot(page, "5-narrow");
await page.setViewportSize({ width: 1400, height: 900 });

// the GitHub read shows in the status bar as the store's does (req/shell/status-bar/calls, req/setup/github-facts)
{
  // another study's: the Sources sub-tab has read teststudy's already, and a study is read once in a visit
  w.github.serves("elsewhere", { schema: { title: "Elsewhere model", description: "version 1 of the format" } });
  const read = held();
  w.github.holds(() => read.hold());
  await page.evaluate(async () => {
    const base = document.querySelector('script[type=module][src*="setup.js"]').src;
    window.reading = (await import(new URL("../storage/github.js", base).href)).facts("elsewhere", { calls: shellForTests.calls });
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
    const { channelRows } = await import(new URL("../formats/channel_rows.js", document.querySelector('script[type=module][src*="setup.js"]').src).href);
    const { el } = await import(new URL("../base/dom.js", document.querySelector('script[type=module][src*="setup.js"]').src).href);
    const host = Object.assign(document.createElement("div"), { id: "bare-host" });
    document.body.append(host);
    const channels = ["DAPI", "CD31"].map((name, k) => ({ name, colour: ["#4c8dff", "#ff4c4c"][k], on: true, black: 0, white: 255, base: { black: 0, white: 255 } }));
    channelRows({ host, channels, el });
    const row = host.querySelector(".channel"), style = getComputedStyle(row), kids = [...row.children].map((c) => c.getBoundingClientRect());
    const out = { display: style.display, tracks: style.gridTemplateColumns.split(" ").length, oneLine: kids.every((r) => Math.abs(r.top + r.height / 2 - (kids[0].top + kids[0].height / 2)) < 12),
      rowsStacked: host.querySelectorAll(".channel").length === 2 && host.querySelectorAll(".channel")[1].getBoundingClientRect().top >= row.getBoundingClientRect().bottom - 1 };
    host.remove();
    return out;
  });
  await check(rows.display === "grid" && rows.tracks === 4 && rows.oneLine && rows.rowsStacked, "channel rows in a host that is not #channels are grids of four tracks, one line each, one row under the next", rows);
}

// the page opened again starts from the default layout, whatever it showed
// the address as a person types it again, naming no section
await page.evaluate(() => history.replaceState(null, "", location.pathname + location.search));
await page.reload(); // visits again on purpose (a reload is the subject): the layout a second visit opens on is the requirement
await folders(page);
await idle(page);
const again = await page.evaluate(() => [document.querySelector("#setup-rail [aria-current=location]")?.dataset.section, document.querySelector("#setup-rail [data-folder][aria-pressed=true]") ? "folder" : null, document.querySelector("#images-chips button[aria-pressed=true]")?.dataset.chip === "all", !$("#images-view").hidden]);
await check(again[0] === "images" && again[1] === null && again[2] && again[3], "opened again, the page is back on Images & Models with nothing chosen", again);

// an address names a section: the page opens at it; one it does not know opens Images & Models
{
  const there = await open(true, { setup: true, at: `${origin}/web/setup?study=teststudy#tagging` });
  await there.waitForFunction(() => !$("#setup").hidden && document.querySelector("#setup-rail [aria-current=location]")?.dataset.section === "tagging");
  await idle(there);
  await arrived(there, "tagging");
  const got = { ...(await placed(there, "tagging")), ...(await views(there)) };
  await check(got.page && (Math.abs(got.top) <= 4 || got.end), "opened at #tagging, the page shows the settings at Tagging settings", got);
  await there.context().close();
  const lost = await open(true, { setup: true, at: `${origin}/web/setup?study=teststudy#nowhere` });
  await lost.waitForFunction(() => !$("#setup").hidden);
  await idle(lost);
  await check((await views(lost)).images && (await marked(lost)).join() === "images", "opened at an address it does not know, the page shows Images & Models", await views(lost));
  await lost.context().close();
}

// what the sections read (req/setup/settings-page): a study whose images are one folder of the root, which also holds its papers
{
  studyFile({ folders: [SUB] });
  const papers = root.folder("Literature");
  papers.holds({ name: "A paper.pdf", bytes: Buffer.from("%PDF-1.4 a paper") });
  w.studies.summarised("teststudy", [{ file: "a-paper.md", title: "A paper", paper: "A paper.pdf" }]);
  asked.length = 0;
  const gh = w.github.calls.length;
  const reads = () => ({ literature: drive.calls.filter((c) => c.kind === "list" && c.parent === papers.id).length, summaries: times("literature.json"), algorithm: times("development_history.json"), github: w.github.calls.length - gh });
  const there = await open(true, { setup: true, prepare: hear });
  await there.waitForFunction(() => document.querySelectorAll("#setup-rail [data-folder]").length === 1);
  await idle(there);
  await check(Object.values(reads()).every((n) => n === 0), "opened on Images & Models, the page lists no Literature folder, reads no summaries or algorithm and asks GitHub nothing", reads());
  await aspect(there, "about");
  await there.hover("#setup-page");
  for (let k = 0; k < 60 && !(await placed(there, "article")).end; k++) { await there.mouse.wheel(0, 300); await idle(there); }
  await until(there, () => document.querySelector('[data-panel="sources"][data-read="done"]') && document.querySelector('[data-panel="algorithm"][data-read="done"]') && document.querySelector("#literature-papers li"));
  await idle(there);
  const once = reads();
  await check(once.literature === 1 && once.summaries === 1 && once.algorithm === 1 && once.github === 1,
    "scrolled through, each section read once as it came into view: the Literature folder listed once, the summaries, the algorithm's history and GitHub each asked once", once);
  for (const id of ["literature", "sources", "algorithm", "about", "literature"]) await aspect(there, id);
  await idle(there);
  await check(JSON.stringify(reads()) === JSON.stringify(once), "visited again, the sections read nothing more", reads());
  await there.context().close();
}
await done(0);
