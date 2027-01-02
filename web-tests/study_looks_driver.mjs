// Drives req/setup/settings/looks on the study page, in headless Chromium on TestStudy against the Drive fake of stand_in_drive.mjs:
// each look TestStudy declares is a CSS property of the page, its default where the settings file changes nothing of it, the file's
// where it does, in either theme. Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/study_looks_driver.mjs ANSWERS ROOT
import path from "node:path";
import { standIn, idle, look, fromScratch } from "./world.mjs";

const [answers, rootDir] = process.argv.slice(2);
const { studyFile, open, deviceOf, check, done } = await standIn({ answers, rootDir });
// the theme the page shows, its own or, following the computer, the computer's
const shown = (page) => look(page, () => document.documentElement.dataset.theme ?? (matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark"));
// the looks' properties as the page resolves them in a theme, switched to with the header's button
const looks = async (page, theme) => {
  if (await shown(page) !== theme) await page.click("#theme");
  return look(page, () => {
    const css = getComputedStyle(document.documentElement);
    return Object.fromEntries(["--look-fx-mark", "--look-fx-mark-w", "--look-fx-pen", "--look-fx-pen-w", "--look-fx-card"].map((k) => [k, css.getPropertyValue(k).trim()]));
  });
};
// a colour #rrggbb as getComputedStyle says it
const rgb = (hex) => `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(", ")})`;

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
  await deviceOf(page).close();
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
  const gone = await look(page, () => getComputedStyle(document.documentElement).getPropertyValue("--look-gone").trim());
  await check(gone === "", "a look the study does not declare draws nothing", gone);
  await deviceOf(page).close();
}

// req/shell/image/model-preview: with a model on view, the Model menu opens on the study's sample picture of its model, drawn in its
// looks, and each toggle hides what it governs there
{
  studyFile({ stage: "Develop" });
  const page = await open(true);
  await idle(page);
  const pic = async () => {
    const drawn = await look(page, () => {
      const svg = document.querySelector("#model-pop .model-preview svg");
      return svg && { look: getComputedStyle(document.documentElement).getPropertyValue("--look-fx-mark").trim(),
        marks: [...svg.querySelectorAll('[data-control="fx-show-marks"]')].map((e) => getComputedStyle(e).display !== "none" && getComputedStyle(e).stroke) };
    });
    return drawn && { ...drawn, look: rgb(drawn.look) };
  };
  await page.setInputFiles("#file", path.join(rootDir, "e plain.tif")); await idle(page);
  await fromScratch(page, "#run", { edit: false });
  await page.click("#model summary");
  const on = await pic();
  await check(on?.marks.length === 2 && on.marks.every((m) => m === on.look),
    "viewing a model, the Model menu opens on the sample picture, its marks in the study's look", on);
  await page.click("#fx-show-marks");
  const off = await pic();
  await check(off?.marks.every((m) => m === false), "Marks unticked hides the marks in the picture", off);
  await deviceOf(page).close();
}

await done();
