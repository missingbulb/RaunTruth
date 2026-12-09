// Study Setup's page as its drivers reach it (req/setup/aspects, req/setup/image): an aspect chosen in the rail, the stage on
// show.
export const aspect = (page, word) => page.evaluate((w) => document.querySelector(`#setup-rail button[data-aspect="${w}"]`).click(), word);
// a stage change from the cogwheel's menu left of the stages: the menu opened, then its item pressed
export const stageAct = async (page, sel) => { await page.click("#stage-menu > summary"); await page.click(sel); };
export const stageNow = (page) => page.evaluate(() => document.querySelector("#stage-steps > li[aria-current] .stage-name")?.textContent.trim() ?? null);
// the aspect that holds what `select` names, chosen: where the page puts a control is the page's own business
export const aspectOf = (page, select) => page.evaluate((sel) => {
  const el = document.querySelector(sel);
  const word = !el ? null : el.closest("#truth-panel") ? "truth" : el.closest("#sharing-box") ? "people" : el.closest("#results-box") ? "results"
    : el.closest("#setup-aspect") ? "images" : null;
  if (word) document.querySelector(`#setup-rail button[data-aspect="${word}"]`).click();
}, select);
