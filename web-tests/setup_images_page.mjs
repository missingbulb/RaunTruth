// Study Setup's Images & Models as its drivers reach it (req/setup/images-models, req/setup/batch, req/setup/tags-panel): a card by its
// image's name, its checkbox, the detail pane of an image selected, a folder's heading and menu, a tag's icons in the tags pane, and the
// Study index's sentence wherever the page says it.
import { idle } from "./page_until.mjs";

// an image's card in the list, by its name, within a folder's images where in is given (its id)
export const card = (name, inFolder) => `#images-rows .img-row${inFolder ? `[data-folder="${inFolder}"]` : ""}:has(.name:text-is("${name}"))`;
export const pickOf = (name, inFolder) => `${card(name, inFolder)} .pick`;
// a folder's heading, by its id
export const head = (id) => `#images-rows .folder-head[data-id="${id}"]`;
// the cards listed, in order: their ids, names and folders
export const listed = (page) => page.evaluate(() => [...document.querySelectorAll("#images-rows .img-row")].filter((c) => !c.hidden)
  .map((c) => ({ id: c.dataset.id, name: c.querySelector(".label .name").textContent, folder: c.dataset.folder })));
// the Study index's sentence: the image count's hover help while all is well, the line under the heading on a failure
export const indexLine = (page) => page.evaluate(() => {
  const line = document.querySelector("#data-index");
  return line && !line.hidden && line.textContent ? line.textContent : document.querySelector("#images-count")?.dataset.help ?? "";
});
// the image chosen alone, its detail pane showing it
export async function openDetail(page, name, inFolder) {
  await page.click(`${card(name, inFolder)} .label .name`);
  await page.waitForFunction((n) => document.querySelector("#detail-pane .detail.one .detail-name")?.textContent === n, name);
}
// the tags the detail pane shows for the image in it: each tag, with " (from folder X)" for a folder's, and "hidden " before a hidden tag
export const shownTags = (page) => page.evaluate(() => [...document.querySelectorAll("#detail-pane .tag-field .tag-chip")].map((c) =>
  (c.classList.contains("off-page") ? "hidden " : "") + c.dataset.tag + (c.classList.contains("inherited") ? ` (${c.querySelector(".from").textContent.trim()})` : "")));
// a tag typed into the detail pane's tag field and Enter pressed: it is added as the kind the study holds it as, a new one a tag
export async function addInDetail(page, text) {
  await page.fill("#detail-pane .tags-add", text);
  await page.press("#detail-pane .tags-add", "Enter");
}
// an item of a folder's ⋯ menu pressed
export async function folderMenu(page, id, item) {
  await page.click(`${head(id)} .folder-menu > summary`);
  await page.click(`${head(id)} .folder-menu .pop >> text="${item}"`);
}
// the tag dialog answered: text typed, then its button pressed
export async function answerTagDialog(page, { text } = {}) {
  await page.waitForFunction(() => document.querySelector("#tag-dlg").open);
  if (text !== undefined) await page.fill("#tag-dlg-text", text);
  await page.click("#tag-dlg-go");
}
// every image in a folder given a tag from its heading's menu
export async function tagFolder(page, id, tag) {
  await folderMenu(page, id, "Tag every image in this folder…");
  await answerTagDialog(page, { text: tag });
  await idle(page);
}
// a row of the tags pane, by its kind ("tags" or "hidden_tags") and tag
export const tagRow = (tag, kind = "tags") => `#tags-pane .tag-row[data-kind="${kind}"][data-tag="${tag}"]`;
// one of a tag's icons pressed: "rename" its pencil, "take-off" its bin, "kind" its eye
export async function tagTool(page, tag, tool, kind = "tags") {
  await page.hover(tagRow(tag, kind));
  await page.click(`${tagRow(tag, kind)} .tag-${tool}`);
}
// a tag made a hidden tag with its eye, or a hidden tag one members see
export async function flipKind(page, tag, kind = "tags") { await tagTool(page, tag, "kind", kind); await idle(page); }
