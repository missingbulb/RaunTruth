// Study Setup's page as its drivers reach it (req/setup/aspects, req/setup/image): a tab or a sub-tab chosen in the rail, the stage on
// show.
// a tab of the rail (settings, images, literature, results) or a sub-tab of Study Settings (study, view_defaults, models, algorithm,
// permissions, sources), chosen
export const aspect = (page, word) => page.evaluate((w) => {
  const rail = document.querySelector("#setup-rail");
  (rail.querySelector(`button[data-sub="${w}"]`) || rail.querySelector(`button[data-aspect="${w}"]`)).click();
}, word);
// a stage change from the cogwheel's menu left of the stages: the menu opened, then its item pressed
export const stageAct = async (page, sel) => { await page.click("#stage-menu > summary"); await page.click(sel); };
export const stageNow = (page) => page.evaluate(() => document.querySelector("#stage-steps > li[aria-current] .stage-name")?.textContent.trim() ?? null);
// the tab or sub-tab that holds what `select` names, chosen: where the page puts a control is the page's own business
export const aspectOf = (page, select) => page.evaluate((sel) => {
  const panel = document.querySelector(sel)?.closest("[data-panel]")?.dataset.panel;
  if (!panel) return;
  const rail = document.querySelector("#setup-rail");
  (rail.querySelector(`button[data-sub="${panel}"]`) || rail.querySelector(`button[data-aspect="${panel}"]`)).click();
}, select);
