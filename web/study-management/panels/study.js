// Study Setup's Study panel (req/setup/settings): the study's name, description and article, kept in the settings file. A value is written
// when its field is left or Enter is pressed, and refused, saying why, when it is no name or no link.
"use strict";
import { refusal, settingsWriter } from "../settings_rows.js";

const NO_NAME = "A study needs a name.", NO_LINK = "An article is a link, starting https://.";
const FIELDS = [
  { key: "title", id: "set-name", said: "name", check: (v) => (v ? null : NO_NAME) },
  { key: "description", id: "set-description", said: "description", check: () => null },
  { key: "article", id: "set-article", said: "article", check: (v) => (!v || /^https:\/\/\S+$/i.test(v) ? null : NO_LINK) },
];

export function panel(lent) {
  const { $, stageAllows } = lent;
  const el = $('#setup-aspect > [data-panel="study"]');
  const write = settingsWriter(lent);
  el.replaceChildren($('template[data-panel-template="study"]').content.cloneNode(true));
  const say = refusal(el.querySelector("#set-msg"));
  const inputs = Object.fromEntries(FIELDS.map((f) => [f.key, el.querySelector(`#${f.id}`)]));
  let manifest = null;
  const held = {};

  const draw = () => {
    for (const f of FIELDS) {
      held[f.key] = manifest?.[f.key] ?? "";
      inputs[f.key].value = held[f.key];
      inputs[f.key].disabled = !stageAllows("setup-data");
    }
    say.clear();
  };
  // the page takes the value at once: its header, the switcher's row and the article's link
  const taken = (key, value) => {
    manifest[key] = value;
    if (key === "title") {
      $("#title").textContent = value; document.title = `Study Setup · ${value}`;
      const name = $(`#study-list a[data-id="${manifest.id}"] .name`);
      if (name) name.textContent = value;
    }
    if (key === "article") { $("#article-link").hidden = !value; if (value) $("#article-link").href = value; else $("#article-link").removeAttribute("href"); }
  };
  async function commit(f) {
    const input = inputs[f.key], value = input.value.trim();
    if (value === held[f.key] || input.disabled) { input.value = held[f.key]; return say.clear(input); }
    const why = f.check(value);
    if (why) { input.value = held[f.key]; return say.refuse(input, why); }
    say.clear(input);
    const saved = await write({ [f.key]: value }, `Saved the ${f.said} to the study.`);
    if (!saved) { input.value = held[f.key]; return; }
    held[f.key] = value; input.value = value; taken(f.key, value);
  }
  for (const f of FIELDS) inputs[f.key].onchange = () => commit(f);
  return {
    el,
    mount(m) { manifest = m; draw(); },
    open() {},
    stageChanged() { if (manifest) draw(); },
    show(on) { el.hidden = !on; },
  };
}
