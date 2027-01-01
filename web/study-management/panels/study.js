// Study Setup's About section (req/setup/settings): the study's name and description, kept in the settings file; fieldsPanel draws the
// Article section's field too. A value is written when its field is left or Enter is pressed, and refused, saying why, when it is no name
// or no link.
"use strict";
import { refusal, settingsWriter } from "../settings_rows.js";
import { showArticle } from "../../shell/study_stage.js";
/** @import { Lent, Panel, SetupStudy } from "../setup_parts.js" */

/**
 * A field of the panel: the settings file's key, its input's id, its name in what is said, and why a value is refused, or null
 * @typedef {{ key: "title" | "description" | "article", id: string, said: string, check: (v: string) => string | null }} StudyField
 */

const NO_NAME = "A study needs a name.", NO_LINK = "An article is a link, starting https://.";
/** @type {StudyField[]} */
export const ABOUT = [
  { key: "title", id: "set-name", said: "name", check: (v) => (v ? null : NO_NAME) },
  { key: "description", id: "set-description", said: "description", check: () => null },
];
/** @type {StudyField[]} */
export const ARTICLE = [{ key: "article", id: "set-article", said: "article", check: (v) => (!v || /^https:\/\/\S+$/i.test(v) ? null : NO_LINK) }];

/**
 * @param {Lent} lent
 * @returns {Panel}
 */
export const panel = (lent) => fieldsPanel(lent, "study", ABOUT);

// the section whose data-panel is `name`, drawn from its template, its fields those given
/**
 * @param {Lent} lent
 * @param {string} name
 * @param {StudyField[]} FIELDS
 * @returns {Panel}
 */
export function fieldsPanel(lent, name, FIELDS) {
  const { $, stageAllows } = lent;
  const el = $(`[data-panel="${name}"]`);
  const write = settingsWriter(lent);
  // redrawn whole: the panel's empty form, put in once as it is made
  /** @type {HTMLElement} */ (el.querySelector(".set-body")).replaceChildren(/** @type {HTMLTemplateElement} */ ($(`template[data-panel-template="${name}"]`)).content.cloneNode(true));
  const say = refusal(/** @type {HTMLElement} */ (el.querySelector(".set-msg")));
  const inputs = /** @type {Record<StudyField["key"], HTMLInputElement>} */ (Object.fromEntries(FIELDS.map((f) => [f.key, el.querySelector(`#${f.id}`)])));
  /** @type {SetupStudy | null} */
  let manifest = null;
  // filled as a study is drawn, before any field is committed
  const held = /** @type {Record<StudyField["key"], string>} */ ({});

  const draw = () => {
    for (const f of FIELDS) {
      held[f.key] = manifest?.[f.key] ?? "";
      inputs[f.key].value = held[f.key];
      inputs[f.key].disabled = !stageAllows("setup-data");
    }
    say.clear();
  };
  // the page takes the value at once: its header, the switcher's row and the article's link
  /** @param {StudyField["key"]} key @param {string} value */
  const taken = (key, value) => {
    /** @type {SetupStudy} */ (manifest)[key] = value;
    if (key === "title") {
      $("#title").textContent = value; document.title = `Study Setup · ${value}`;
      const name = $(`#study-list a[data-id="${CSS.escape(/** @type {SetupStudy} */ (manifest).id)}"] .name`);
      if (name) name.textContent = value;
    }
    if (key === "article") showArticle($, /** @type {SetupStudy} */ (manifest));
  };
  /** @param {StudyField} f */
  async function commit(f) {
    const input = inputs[f.key], value = input.value.trim();
    if (value === held[f.key] || input.disabled) { input.value = held[f.key]; return say.clear(input); }
    const why = f.check(value);
    if (why) { input.value = held[f.key]; return say.refuse(input, why); }
    say.clear(input);
    const saved = await write({ [f.key]: value }, `Saved the ${f.said} to the study.`, { [f.key]: held[f.key] });
    if (!saved) { input.value = held[f.key]; return; }
    held[f.key] = value; input.value = value; taken(f.key, value);
  }
  for (const f of FIELDS) inputs[f.key].onchange = () => commit(f);
  return {
    el,
    mount(m) { manifest = m; draw(); },
    open() {},
    stageChanged() { if (manifest) draw(); },
    show() {},
  };
}
