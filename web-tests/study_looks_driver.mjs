// Drives req/setup/settings/looks on the study page, in headless Chromium on TestStudy against the Drive fake of stand_in_drive.mjs:
// each look TestStudy declares is a CSS property of the page, its default where the settings file changes nothing of it, the file's
// where it does, in either theme. Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/study_looks_driver.mjs ANSWERS ROOT
import { standIn } from "./stand_in_drive.mjs";
import { idle } from "./page_until.mjs";

const [answers, rootDir] = process.argv.slice(2);
const { studyFile, open, check, done } = await standIn({ answers, rootDir });
// the looks' properties as the page resolves them in a theme
const looks = (page, theme) => page.evaluate((t) => {
  document.documentElement.dataset.theme = t;
  const css = getComputedStyle(document.documentElement);
  return Object.fromEntries(["--look-fx-mark", "--look-fx-mark-w", "--look-fx-pen", "--look-fx-pen-w", "--look-fx-card"].map((k) => [k, css.getPropertyValue(k).trim()]));
}, theme);

// the file changes nothing: every look is study.json's, a colour given per theme the theme's
{
  studyFile({ stage: "Develop" });
  const page = await open(true);
  await idle(page);
  const dark = await looks(page, "dark"), light = await looks(page, "light");
  await check(dark["--look-fx-mark"] === "#112233" && light["--look-fx-mark"] === "#445566" && dark["--look-fx-mark-w"] === "1.5px",
    "a look the file does not change is study.json's, its colour the theme's", { dark, light });
  await check(dark["--look-fx-pen"] === "#ff00ff" && light["--look-fx-pen"] === "#ff00ff" && dark["--look-fx-pen-w"] === "",
    "a look declared with one colour shows it in both themes, and one declared with no width has none", { dark, light });
  await page.context().close();
}

// the file changes a colour and a width: those are drawn in both themes, the rest stay study.json's; what it says of a look not
// declared, or a width of a look drawn at none, is read by nothing
{
  studyFile({ stage: "Develop", looks: { "fx-mark": { colour: "#abcdef" }, "fx-pen": { width: 3 }, "fx-card": { colour: "red" }, gone: { colour: "#000000" } } });
  const page = await open(true);
  await idle(page);
  const dark = await looks(page, "dark"), light = await looks(page, "light");
  await check(dark["--look-fx-mark"] === "#abcdef" && light["--look-fx-mark"] === "#abcdef" && dark["--look-fx-mark-w"] === "1.5px",
    "a colour the file changes is drawn in both themes, its width still study.json's", { dark, light });
  await check(dark["--look-fx-pen-w"] === "" && dark["--look-fx-card"] === "#0000ff",
    "a width for a look drawn at none, and a colour the page cannot draw, are read by nothing", dark);
  const gone = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--look-gone").trim());
  await check(gone === "", "a look the study does not declare draws nothing", gone);
  await page.context().close();
}

// req/shell/image/model-preview: before an image, the Model menu opens on the study's sample picture of its model, drawn in its
// looks, and each toggle hides what it governs there
{
  studyFile({ stage: "Develop" });
  const page = await open(true);
  await idle(page);
  const pic = () => page.evaluate(() => {
    const svg = document.querySelector("#model-pop .model-preview svg");
    const probe = Object.assign(document.createElement("i"), { style: "color: var(--look-fx-mark)" }); document.body.append(probe);
    const look = getComputedStyle(probe).color; probe.remove();
    return svg && { look, marks: [...svg.querySelectorAll('[data-control="fx-show-marks"]')].map((e) => getComputedStyle(e).display !== "none" && getComputedStyle(e).stroke) };
  });
  const enabled = await page.evaluate(() => !$("#model").hidden && $("#model").getAttribute("aria-disabled") !== "true" && !$("#model").inert);
  await page.click("#model summary");
  const on = await pic();
  await check(enabled && on?.marks.length === 2 && on.marks.every((m) => m === on.look),
    "before an image the Model menu opens on the sample picture, its marks in the study's look", { enabled, on });
  await page.click("#fx-show-marks");
  const off = await pic();
  await check(off?.marks.every((m) => m === false), "Marks unticked hides the marks in the picture", off);
  await page.context().close();
}

await done();
