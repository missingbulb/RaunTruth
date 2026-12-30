// Study Setup's Article section (req/setup/settings, req/shell/study/article): the link of the study's article, kept in the settings
// file, last on the page, and whether the header shows it before the study is Public.
"use strict";
import { fieldsPanel, ARTICLE } from "./study.js";
import { settingsWriter } from "../settings_rows.js";
import { showArticle } from "../../shell/study_stage.js";
/** @import { Lent, Panel, SetupStudy } from "../setup_parts.js" */

/**
 * @param {Lent} lent
 * @returns {Panel}
 */
export function panel(lent) {
  const { $, stageAllows } = lent;
  const fields = fieldsPanel(lent, "article", ARTICLE), write = settingsWriter(lent);
  const tick = /** @type {HTMLInputElement} */ (fields.el.querySelector("#set-show-article"));
  /** @type {SetupStudy | null} */
  let manifest = null;
  const draw = () => { tick.checked = manifest?.showArticle === true; tick.disabled = !stageAllows("setup-data"); };
  tick.onchange = async () => {
    const now = tick.checked;
    if (!manifest || tick.disabled) return;
    if (!(await write({ show_article: now }, "Saved whether the header shows the article to the study.", { show_article: !now }))) { tick.checked = !now; return; }
    manifest.showArticle = now; showArticle($, manifest);
  };
  return {
    ...fields,
    mount(m) { manifest = m; fields.mount(m); draw(); },
    stageChanged() { fields.stageChanged(); if (manifest) draw(); },
  };
}
