// Study Setup's page as its drivers reach it (req/setup/aspects, req/setup/settings-page, req/setup/image): Images & Models or a section
// of the settings page chosen in the rail, the stage on show.
// the section each older word named, before the settings were one page
const WORDS = { settings: "about", study: "about", models: "tagging", permissions: "people", view_defaults: "image-view" };
// a section's address, or a data-panel's, to the rail entry that chooses it
const sectionOf = (word) => WORDS[word] ?? word;
const choose = async (page, id) => {
  await page.evaluate((id) => {
    const rail = document.querySelector("#setup-rail");
    const a = rail.querySelector(`a[data-section="${id}"]`) || rail.querySelector(`a[data-section="${document.querySelector(`.set-card[data-panel="${id}"]`)?.id}"]`);
    a.click();
  }, id);
  await page.waitForFunction((id) => {
    const a = document.querySelector("#setup-rail a[aria-current=location]");
    return !!a && (a.dataset.section === id || document.querySelector(`.set-card[data-panel="${id}"]`)?.id === a.dataset.section);
  }, id);
  // the page's scroll ended at the section, whether it glided there or jumped
  await page.waitForFunction(() => {
    const s = document.querySelector("#setup-page"), id = document.querySelector("#setup-rail a[aria-current=location]").dataset.section;
    if (s.hidden) return id === "images";
    return Math.abs(document.getElementById(id).getBoundingClientRect().top - s.getBoundingClientRect().top) <= 1 || s.scrollTop + s.clientHeight >= s.scrollHeight - 1;
  });
};
// Images & Models, or a section of the settings page (about, people, sources, image-view, literature, tagging, results, algorithm,
// article, or a section's data-panel), chosen in the rail; the words of the old tabs choose the section that holds what they held
export const aspect = (page, word) => choose(page, sectionOf(word));
// a stage change from the cogwheel's menu left of the stages: the menu opened, then its item pressed
export const stageAct = async (page, sel) => { await page.click("#stage-menu > summary"); await page.click(sel); };
export const stageNow = (page) => page.evaluate(() => document.querySelector("#stage-steps > li[aria-current] .stage-name")?.textContent.trim() ?? null);
// the view or section that holds what `select` names, chosen: where the page puts a control is the page's own business
export const aspectOf = async (page, select) => {
  const id = await page.evaluate((sel) => {
    const el = document.querySelector(sel);
    return el?.closest(".set-card")?.id ?? (el?.closest("#images-view") ? "images" : null);
  }, select);
  if (id) await choose(page, id);
};
