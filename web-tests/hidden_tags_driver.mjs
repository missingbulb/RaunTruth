// Drives req/shell/data/hidden-tags on the study page in headless Chromium on the tests' own study, against the stand-in Google of
// stand_in_drive.mjs serving ROOT: a Data folder holding acme.png and beta.png, the index file's tags giving acme.png a tag and two
// hidden tags, beta.png a hidden tag alone, and the Data folder a hidden tag; the study file's hide rules naming two hidden tags
// and a group key of before naming a hidden tag's word. To the study's owner and to someone signed out alike, the page shows and uses none of them:
// Open Image lists both images in one flat list with the tag's chip alone, the Image box shows the tag alone, Batch run lists both,
// no text, hover help or label on the page and nothing the page keeps names one; and a tag the owner adds keeps every hidden tag
// in the index file. Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/hidden_tags_driver.mjs ANSWERS STUDIES ROOT
import { standIn } from "./stand_in_drive.mjs";
import { unfoldTo, unfold, pressDrive } from "./drive_open.mjs";
import { idle } from "./page_until.mjs";
import { check } from "./checks.mjs";

const [answers, studies, rootDir] = process.argv.slice(2);
const { w, FILES, ROOT, settings, studyFile, open, done } = await standIn({ answers, studies, rootDir });
const idOf = (name) => FILES.find((f) => f.name === name).id;
const DATA = FILES.find((f) => f.folder && f.parent === ROOT && f.name === "Data").id;
const ACME = idOf("acme.png"), BETA = idOf("beta.png");
w.of(DATA).writableOnlyBy("tester@example.com");
const HIDDEN = { images: { [ACME]: ["cohort:b", "secret-word"], [BETA]: ["hidden"] }, folders: { [DATA]: ["litter:3"] } };
// the words only the hidden tags, and the rules naming them, carry
const WORDS = ["cohort", "secret-word", "litter"];
studyFile({
  stage: "Develop", data: DATA, folders: [DATA], group: "cohort", hide: ["hidden", "cohort:b"],
  tags: { images: { [ACME]: { tags: ["group:sick"], hidden_tags: HIDDEN.images[ACME] }, [BETA]: { hidden_tags: HIDDEN.images[BETA] } },
    folders: { [DATA]: { hidden_tags: HIDDEN.folders[DATA] } } },
  index: { built_by: "tester@example.com", built_at: "2026-12-01T10:00:00Z", folders: [{ id: DATA, name: "Data" }], next: 3, images: [
    { id: ACME, n: 1, name: "acme.png", folder: DATA, path: ["Data"], tags: ["group:sick"] },
    { id: BETA, n: 2, name: "beta.png", folder: DATA, path: ["Data"], tags: [] }] },
});
// the hidden tags the index file holds now, as Drive has it
const heldHidden = () => {
  const doc = JSON.parse(settings.bytes.toString()), tags = JSON.parse(FILES.find((f) => f.id === doc.index_file).bytes.toString()).tags;
  return { images: Object.fromEntries(Object.entries(tags.images).map(([id, r]) => [id, r.hidden_tags])), folders: Object.fromEntries(Object.entries(tags.folders).map(([id, r]) => [id, r.hidden_tags])) };
};
// the hidden words anywhere on the page: its text, every hover help, title and label, and what it keeps
const leaks = (page) => page.evaluate((words) => {
  const said = [document.body.innerText, ...[...document.querySelectorAll("[data-help], [title], [aria-label]")]
    .flatMap((e) => [e.getAttribute("data-help"), e.getAttribute("title"), e.getAttribute("aria-label")]),
  ...[...document.querySelectorAll("input, textarea, option")].map((e) => e.value), JSON.stringify({ ...localStorage })].join("\n");
  return words.filter((x) => said.includes(x));
}, WORDS);

// Open Image's list, as shown: [group heads as "# name", image names], its chips, and whether a card names a hidden word
async function listed(page) {
  await pressDrive(page);
  await page.waitForFunction(() => document.querySelectorAll("#remote-list .item").length >= 2);
  await idle(page);
  const list = await page.evaluate((words) => ({
    rows: [...document.querySelectorAll("#remote-list > *")].filter((e) => e.checkVisibility() || (e.classList.contains("group") && !e.hidden))
      .map((e) => (e.classList.contains("group") ? "# " + e.querySelector(".group-name").textContent : e.querySelector(".name").textContent)),
    chips: [...document.querySelectorAll("#remote-chips .chip")].map((c) => c.textContent),
    named: words.filter((x) => document.querySelector("#remote-dlg").innerText.includes(x)),
  }), WORDS);
  await page.evaluate(() => document.querySelector("#remote-dlg").close());
  await idle(page);
  return list;
}
// an image of the study's store opened from Open Image, its study data drawn
async function opened(page, name) {
  await unfold(page);
  await page.click("#load-remote");
  await unfoldTo(page, `#remote-list .item:has(.name:text-is("${name}"))`);
  await page.dblclick(`#remote-list .item:has(.name:text-is("${name}"))`);
  await page.waitForFunction((n) => st.fileName === n && !!shellForTests.page.get("image") && shellForTests.page.get("tags")?.of === st.source?.id, name);
  await idle(page);
  await unfold(page);
  await idle(page);
}
// the Image box's tags: those read only, and those in the owner's field
const boxTags = (page) => page.evaluate(() => [...document.querySelectorAll("#file-tags .tag-chip, #areas .tag-chip")].filter((c) => c.checkVisibility()).map((c) => c.firstChild.textContent));
// Batch run's list, as its dialog shows it: the images' names, and whether it names a hidden word
async function batchListed(page) {
  await page.click("#user-menu summary");
  await page.click("#open-batch-run");
  await page.waitForFunction(() => document.querySelector("#batch-run-dlg").open && document.querySelectorAll("#batch-run-list .batch-image").length > 0);
  await idle(page);
  const got = await page.evaluate((words) => ({ names: [...document.querySelectorAll("#batch-run-list .batch-image .name")].map((n) => n.textContent).sort(),
    named: words.filter((x) => document.querySelector("#batch-run-dlg").innerText.includes(x)) }), WORDS);
  await page.keyboard.press("Escape");
  await idle(page);
  return got;
}

for (const [who, signedIn] of [["someone signed out", false], ["the study's owner", true]]) {
  const page = await open(signedIn);
  const list = await listed(page);
  check(JSON.stringify(list.rows) === '["acme.png","beta.png"]', `to ${who}, Open Image lists both images in one flat list: a hidden tag a hide rule names hides nothing, and a group key of before groups nothing`, list);
  check(JSON.stringify(list.chips) === '["group:sick"]' && !list.named.length, `to ${who}, the chips are the tags alone, and no card names a hidden tag`, list);
  await opened(page, "acme.png");
  const tags = await boxTags(page);
  check(JSON.stringify(tags) === '["group:sick"]', `to ${who}, the Image box shows the image's tag alone`, tags);
  if (signedIn) {
    const batch = await batchListed(page);
    check(JSON.stringify(batch.names) === '["acme.png","beta.png"]' && !batch.named.length, `to ${who}, Batch run lists both images and names no hidden tag`, batch);
  }
  const leaked = await leaks(page);
  check(!leaked.length, `to ${who}, no text, hover help, label or kept value on the page names a hidden tag`, leaked);
  if (signedIn) {
    const before = JSON.stringify(heldHidden());
    await page.fill("#file-tags-add", "batch-2");
    await page.click("#file-tags-go");
    await idle(page);
    const after = heldHidden();
    check(JSON.stringify(after) === before && JSON.stringify(after) === JSON.stringify(HIDDEN), "a tag the owner adds in the Image box keeps every hidden tag in the index file", { before: JSON.parse(before), after });
    check(!(await leaks(page)).length, "and the page names none after the save", await leaks(page));
  }
  await page.context().close();
}
await done(0);
