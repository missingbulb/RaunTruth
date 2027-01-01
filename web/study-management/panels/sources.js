// Study Setup's Sources panel (req/setup/sources): where the study's things live, in the store's section and a GitHub section, each with
// one Open link and its rows plain text. The study's folders are added to the study and taken out of it here (req/shell/data/folders)
// while the stage lets the study's data change. Everything is read the first time the panel is shown for a study in a visit: the names
// in one request, and the Data folder's folders only for someone who may add them.
"use strict";
import { work } from "../../base/pending.js";
import { composing } from "../../base/composing.js";
// el is the panel's own element, as in every panel
import { el as el_, html, setHTML } from "../../base/dom.js";
import { facts, link as githubLink, label as githubLabel } from "../../storage/github.js";
import { SETTINGS, IMAGES, setFolders } from "../../storage/study_root.js";
import { reapply } from "../../formats/save_policy.js";
import { etsPath, isVsi } from "../../formats/vsi.js";
import { redraw } from "../../base/redrawn.js";
import { linkRefused } from "../../shell/support_request.js";
/** @import { Lent, Panel, SetupStudy } from "../setup_parts.js" */
/** @import { ModelFormat } from "../../storage/github.js" */
/** @import { StudySettings } from "../../storage/study_root.js" */

/**
 * What the store's section draws: the root, the data folder, the study's folders, the Data folder's others to add (null where not
 * listed yet), the Literature folder, whether an index file is there; asked once the others to add have been asked for
 * @typedef {{ rootId: string, data: string | null, listed: string[], unlisted: { id: string, name: string }[] | null, literature: string | null, index: boolean, asked?: boolean }} StoreRows
 */

const DASH = "—";

// ctx: what the page lends its parts ($, the store, the calls in flight, the stage's rules, among them)
/**
 * @param {Lent} lent
 * @returns {Panel}
 */
export function panel({ $, systems, remote, account, place, calls, stageAllows, status, failed, foldersChanged, images }) {
  const el = $('[data-panel="sources"]');
  let /** @type {SetupStudy | null} */ manifest = null, started = false, epoch = 0, managing = false, /** @type {StoreRows | null} */ last = null;
  // the names the store gave, by id: a name is asked for once
  /** @type {Map<string, string>} */
  const names = new Map();
  const reader = place.reader, sd = remote.writer(account);
  const writer = { folder: sd.folder, create: sd.create, replace: sd.replace, share: sd.share, ours: sd.ours, trash: sd.trash, together: sd.together };
  const editable = () => managing && !!manifest && stageAllows("setup-data");

  // redrawn whole: the panel's empty form, put in once as it is made
  /** @type {HTMLElement} */ (el.querySelector(".set-body")).replaceChildren(/** @type {HTMLTemplateElement} */ ($('template[data-panel-template="sources"]')).content.cloneNode(true));
  const store = /** @type {HTMLElement} */ (el.querySelector('[data-section="store"]')), github = /** @type {HTMLElement} */ (el.querySelector('[data-section="github"]'));

  const open = (/** @type {string} */ href) => el_("a", { href, target: "_blank", rel: "noopener noreferrer", textContent: "Open ↗", className: "open" });
  /** @param {string} text @param {string | null} [href] */
  const head = (text, href) => el_("div", { className: "sec-head" }, el_("h4", { textContent: text }), ...(href ? [open(href)] : []));
  /** @param {string} key @param {string} label @param {string} name @param {string} [id] */
  const item = (key, label, name, id) => {
    const li = el_("li", {}, el_("span", { className: "label", textContent: label }), el_("span", { className: "name", textContent: name }));
    li.dataset.row = key; if (id) li.dataset.id = id;
    return li;
  };

  const message = el_("p", { className: "hint", role: "status" });
  const link = el_("input", { type: "url", "data-log": "folder-link", placeholder: "A folder's link" });
  link.setAttribute("aria-label", "A folder's link, to add it to the study"); link.dataset.needsNetwork = "";
  const add = el_("button", { type: "button", "data-log": "folder-add", textContent: "Add folder" });
  add.dataset.needsNetwork = "";
  /** @param {string | (string | Node)[]} said @param {boolean} [err] */
  const say = (said, err) => { redraw(message, ...[said].flat()); message.classList.toggle("err", !!err); };

  // the study's folders written into the study file, and the section drawn again from what the store then holds
  const change = work.counting("the study's folders changed", async (/** @type {{ add?: string[], drop?: string[] }} */ { add: joins, drop }, /** @type {string} */ said = "") => {
    const root = place.root();
    if (!root || !editable()) return;
    store.classList.add("busy");
    try {
      await calls.saving("store", "Saved the study's folders.", () => setFolders({ onEdited: reapply("the one folder added or taken out"), reader, writer, root, add: joins, drop }).settle("sources.folders", {
        ok: () => {}, missing: ({ error }) => { throw error; }, denied: ({ error }) => { throw error; }, changed: ({ error }) => { throw error; }, unknown: ({ error }) => { throw error; },
      }));
    }
    catch (e) { store.classList.remove("busy"); return say(/** @type {Error} */ (e).message || String(e), true); }
    say(said);
    await read();
    await foldersChanged(names);
  });
  async function addLink() {
    if (!editable()) return;
    const ref = remote.parse(link.value || "");
    if (ref?.kind !== "folder") {
      const other = systems.ofLink(link.value)?.system;
      return say(other && other.kind !== remote.kind ? `This study is in ${remote.label}: paste the link of a ${remote.label} folder.` : linkRefused(link.value, "Paste the link of a folder.", systems), true);
    }
    if (/** @type {StoreRows} */ (last).listed.includes(ref.id)) return say("That folder is in the study already.");
    /** @returns {boolean | null} */
    const unsaid = () => null;
    const shared = await remote.publicly(ref.id).settle("sources.publicly", { ok: ({ value }) => value, missing: () => unsaid(), denied: () => unsaid(), unknown: () => unsaid() });
    link.value = "";
    await change({ add: [ref.id] }, shared === false ? `Added. It is not shared as "${remote.sharing.general.link.name}", so a viewer cannot read its images: share it so in ${remote.label}.` : "");
  }
  add.onclick = addLink;
  link.onkeydown = (e) => { if (e.key === "Enter" && !composing(e)) { e.preventDefault(); addLink(); } };

  const nameOf = (/** @type {string | null} */ id) => (id && names.get(id)) || DASH;

  // a folder taken out is asked about first: which it is, and what leaves the study with it
  const ask = /** @type {HTMLDialogElement} */ ($("#folder-dlg"));
  /** @type {string | null} */
  let leaving = null;
  /** @param {string} id */
  function askToDrop(id) {
    leaving = id;
    const n = images.onlyBy(id), whose = n === 0 ? "No image leaves the study with it." : `${n === null ? "Its images leave" : n === 1 ? "Its 1 image leaves" : `Its ${n} images leave`} the study.`;
    $("#folder-dlg-title").textContent = `Take ${names.get(id) ?? "this folder"} out of the study?`;
    $("#folder-dlg-says").textContent = `${whose} The folder and its files stay in ${remote.label}.`;
    ask.showModal();
  }
  $("#folder-dlg-cancel").onclick = () => ask.close();
  $("#folder-dlg-go").onclick = () => { ask.close(); if (leaving) change({ drop: [leaving] }); };

  /** @param {StoreRows} d */
  function drawStore(d) {
    last = d;
    const rows = [item("root", "Root folder", nameOf(d.rootId)), ...d.listed.map((id) => item("data", "Data folder", nameOf(id), id)), item("literature", "Literature folder", nameOf(d.literature)),
      item("settings", "Settings file", SETTINGS), item("index", "Index file", d.index ? IMAGES : DASH), item("accepted", "Files accepted", /** @type {SetupStudy} */ (manifest).files?.accept || DASH)];
    const can = editable();
    for (const li of rows) {
      if (li.dataset.row !== "data" || !can || li.dataset.id === d.data) continue;
      const b = el_("button", { type: "button", className: "unlist icon", "data-log": "folder-remove" });
      b.setAttribute("aria-label", "Remove from study"); b.dataset.help = "Remove from study: take this folder out of the study's folders"; b.dataset.needsNetwork = "";
      setHTML(b, html`<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8"/></svg>`);
      b.onclick = () => askToDrop(/** @type {string} */ (li.dataset.id));
      li.append(b);
    }
    const out = can ? (d.unlisted ?? []).map((f) => {
      const li = item("unlisted", "Not in the study", f.name, f.id);
      const b = el_("button", { type: "button", className: "link add", "data-log": "folder-add-unlisted", textContent: "Add to study" });
      b.dataset.needsNetwork = ""; b.onclick = () => change({ add: [f.id] });
      li.append(b);
      return li;
    }) : [];
    redraw(store, head(remote.label, d.rootId ? remote.sharing.link("folder", d.rootId) : null), el_("ul", { className: "rows" }, ...rows, ...out), ...(can ? [el_("div", { className: "add-row" }, link, add), message] : []));
    store.classList.remove("busy");
  }

  /** @param {ModelFormat | null | "failed"} format */
  function drawGithub(format) {
    const study = /** @type {SetupStudy} */ (manifest).id, name = format === "failed" ? `${githubLabel} did not answer` : format ? [format.title ?? DASH, format.version == null ? null : `version ${format.version}`].filter(Boolean).join(", ") : DASH;
    redraw(github, head(githubLabel, githubLink(study, "")), el_("ul", { className: "rows" },
      item("folder", "Study folder", `studies/${study}`), item("study", "Study file", "study.json"), ...(/** @type {SetupStudy} */ (manifest).python ? [item("algorithm", "Algorithm", "algorithm/")] : []),
      item("format", "Model format", name), item("scorer", "Scorer", "scorer.py"), item("ui", "UI controls", "web/")));
  }

  // the Data folder's own folders that no listed folder is, to add; the root's others, such as its Literature folder, are not the study's images
  /** @param {string | null} data @param {string[]} listed */
  async function unlistedOf(data, listed) {
    if (!data || listed.includes(data)) return [];
    /** @param {unknown} e */
    const unlisted = (e) => { console.warn("the Data folder's folders were not listed:", e); return []; };
    // holds: listing, id, sign-in
    return remote.all(data).settle("sources.unlisted", {
      ok: ({ value: held }) => {
        const pairs = new Set(held.filter((f) => !f.folder && isVsi(f.name)).map((f) => etsPath(f.name).split("/")[0]));
        for (const f of held) if (f.folder) names.set(f.id, f.name);
        return held.filter((f) => f.folder && !listed.includes(f.id) && !pairs.has(f.name)).map((f) => ({ id: f.id, name: f.name }));
      },
      missing: ({ error }) => unlisted(error), denied: ({ error }) => unlisted(error), unknown: ({ error }) => unlisted(error),
    });
  }

  // the names not yet known, asked for together; one the store does not give stays unknown
  /** @param {(string | null)[]} ids */
  async function learn(ids) {
    const ask = /** @type {string[]} */ ([...new Set(ids)].filter((id) => id && !names.has(id)));
    if (!ask.length) return;
    /** @param {unknown} e */
    const unread = (e) => console.warn("the folders' names were not read:", e);
    // holds: id, sign-in
    await remote.names(ask).settle("sources.names", {
      ok: ({ value }) => value.forEach((n, k) => { if (n != null) names.set(ask[k], n); }),
      missing: ({ error }) => unread(error), denied: ({ error }) => unread(error), unknown: ({ error }) => unread(error),
    });
  }

  /** @param {boolean} fresh */
  async function readStore(fresh) {
    const rootId = place.root();
    if (!rootId) return drawStore({ rootId: "", data: null, listed: [], unlisted: [], literature: null, index: false });
    const s = /** @type {StudySettings} */ (await place.settings({ fresh })), listed = s.folders, literature = await place.literature();
    const [unlisted] = await Promise.all([editable() ? unlistedOf(s.data, listed) : null, learn([rootId, ...listed, literature])]);
    drawStore({ rootId, data: s.data, listed, unlisted, literature, index: !!s.indexFile });
  }

  // the folders to add, listed once somebody may add them, where the panel was read for somebody who could not
  async function offer() {
    const d = last;
    if (!d?.rootId || d.unlisted || d.asked || !editable()) return;
    d.asked = true;
    const unlisted = await work.during(unlistedOf(d.data, d.listed), "the study's folders to add");
    if (last === d) drawStore({ ...d, unlisted });
  }

  // a section's place while it is first read: its heading over the page's waiting control
  /** @param {HTMLElement} section @param {string} title @param {string} key @param {string} what */
  function waiting(section, title, key, what) {
    const at = el_("div", {});
    redraw(section, head(title), at);
    return calls.fill(at, key, what);
  }

  async function read({ fresh = false } = {}) {
    const mine = ++epoch;
    const waits = last ? [] : [waiting(store, remote.label, "store", "the study's folders"), ...(fresh ? [] : [waiting(github, githubLabel, "github", "the model format")])];
    const done = [
      readStore(fresh).finally(() => waits[0]?.done()).catch((e) => { if (mine === epoch) failed("Folders not read", e); }),
      ...(fresh ? [] : [facts(/** @type {SetupStudy} */ (manifest).id, { calls }).then((f) => f.format, /** @returns {"failed"} */ () => "failed").then((format) => { waits[1]?.done(); if (mine === epoch) drawGithub(format); })]),
    ];
    await work.during(Promise.all(done), "the study's sources");
    if (mine === epoch) el.dataset.read = "done";
  }

  return {
    el,
    mount(m) {
      manifest = m; started = false; epoch++; last = null; names.clear(); delete el.dataset.read;
      redraw(store, head(remote.label)); redraw(github, head(githubLabel));
    },
    /** @param {boolean} [on] */
    open(on) { managing = !!on; if (last) { drawStore(last); offer(); } },
    stageChanged() { if (last) { drawStore(last); offer(); } },
    show(on) {
      if (on && manifest && !started) { started = true; read(); }
    },
  };
}
