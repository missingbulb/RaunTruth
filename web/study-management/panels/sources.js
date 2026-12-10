// Study Setup's Sources panel (req/setup/sources): where the study's things live, in the store's section and a GitHub section, each with
// one Open link and its rows plain text. The study's folders are added to the study and taken out of it here (req/shell/data/folders)
// while the stage lets the study's data change. Everything is read the first time the panel is shown for a study in a visit: the names
// in one request, and the Data folder's folders only for someone who may add them.
"use strict";
import { work } from "../../shared/pending.js";
import { facts, link as githubLink, label as githubLabel } from "../../shared/github.js";
import { SETTINGS, IMAGES, setFolders } from "../../shared/study_root.js";
import { etsPath, isVsi } from "../../shared/vsi.js";

const DASH = "—";
const el_ = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };

// ctx: what the page lends its parts ($, the store, the calls in flight, the stage's rules, among them)
export function panel({ $, remote, account, place, calls, stageAllows, status, foldersChanged }) {
  const el = $('#setup-aspect > [data-panel="sources"]');
  let manifest = null, started = false, epoch = 0, managing = false, last = null;
  // the names the store gave, by id: a name is asked for once
  const names = new Map();
  const reader = place.reader, sd = remote.writer(account);
  const writer = { folder: sd.folder, create: sd.create, replace: sd.replace, share: sd.share, ours: sd.ours };
  const editable = () => managing && !!manifest && stageAllows("setup-data");

  const store = el_("section", { className: "box" }), github = el_("section", { className: "box" });
  store.dataset.section = "store"; github.dataset.section = "github";
  el.replaceChildren(store, github);

  const open = (href) => el_("a", { href, target: "_blank", rel: "noopener noreferrer", textContent: "Open ↗", className: "open" });
  const head = (text, href) => el_("div", { className: "sec-head" }, el_("h2", { textContent: text }), ...(href ? [open(href)] : []));
  const item = (key, label, name, id) => {
    const li = el_("li", {}, el_("span", { className: "label", textContent: label }), el_("span", { className: "name", textContent: name }));
    li.dataset.row = key; if (id) li.dataset.id = id;
    return li;
  };

  const message = el_("p", { className: "hint", role: "status" });
  const link = el_("input", { type: "url", placeholder: "A folder's link" });
  link.setAttribute("aria-label", "A folder's link, to add it to the study"); link.dataset.needsNetwork = "";
  const add = el_("button", { type: "button", textContent: "Add folder" });
  add.dataset.needsNetwork = "";
  const say = (text, err) => { message.textContent = text; message.classList.toggle("err", !!err); };

  // the study's folders written into the study file, and the section drawn again from what the store then holds
  const change = work.counting("the study's folders changed", async (next, said = "") => {
    const root = place.root();
    if (!root || !editable()) return;
    store.classList.add("busy");
    try { await calls.saving("store", "Saved the study's folders.", () => setFolders({ reader, writer, root, folders: next })); }
    catch (e) { store.classList.remove("busy"); return say(e.message || String(e), true); }
    say(said);
    await read({ fresh: true });
    await foldersChanged(names);
  });
  async function addLink() {
    if (!editable()) return;
    const ref = remote.parse(link.value || "");
    if (ref?.kind !== "folder") return say("Paste the link of a folder.", true);
    if (last.listed.includes(ref.id)) return say("That folder is in the study already.");
    let shared = null;
    try { shared = await remote.publicly(ref.id); } catch { shared = null; }
    link.value = "";
    await change([...last.listed, ref.id], shared === false ? `Added. It is not shared as "Anyone with the link", so a viewer cannot read its images: share it so in ${remote.label}.` : "");
  }
  add.onclick = addLink;
  link.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); addLink(); } };

  const nameOf = (id) => (id && names.get(id)) || DASH;

  function drawStore(d) {
    last = d;
    const rows = [item("root", "Root folder", nameOf(d.rootId)), ...d.listed.map((id) => item("data", "Data folder", nameOf(id), id)), item("literature", "Literature folder", nameOf(d.literature)),
      item("settings", "Settings file", SETTINGS), item("index", "Index file", d.index ? IMAGES : DASH), item("accepted", "Files accepted", manifest.files?.accept || DASH)];
    const can = editable();
    for (const li of rows) {
      if (li.dataset.row !== "data" || !can || li.dataset.id === d.data) continue;
      const b = el_("button", { type: "button", className: "unlist" });
      b.setAttribute("aria-label", "Remove from study"); b.dataset.help = "Remove from study: take this folder out of the study's folders"; b.dataset.needsNetwork = "";
      b.innerHTML = '<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8"/></svg>';
      b.onclick = () => change(d.listed.filter((id) => id !== li.dataset.id));
      li.append(b);
    }
    const out = can ? (d.unlisted ?? []).map((f) => {
      const li = item("unlisted", "Not in the study", f.name, f.id);
      const b = el_("button", { type: "button", className: "link add", textContent: "Add to study" });
      b.dataset.needsNetwork = ""; b.onclick = () => change([...d.listed, f.id]);
      li.append(b);
      return li;
    }) : [];
    store.replaceChildren(head(remote.label, d.rootId ? remote.sharing.link("folder", d.rootId) : null), el_("ul", { className: "rows" }, ...rows, ...out), ...(can ? [el_("div", { className: "add-row" }, link, add), message] : []));
    store.classList.remove("busy");
  }

  function drawGithub(format) {
    const study = manifest.id, name = format === "failed" ? `${githubLabel} did not answer` : format ? [format.title ?? DASH, format.version == null ? null : `version ${format.version}`].filter(Boolean).join(", ") : DASH;
    github.replaceChildren(head(githubLabel, githubLink(study, "")), el_("ul", { className: "rows" },
      item("folder", "Study folder", `studies/${study}`), item("study", "Study file", "study.json"), ...(manifest.python ? [item("algorithm", "Algorithm", "algorithm/")] : []),
      item("format", "Model format", name), item("scorer", "Scorer", "scorer.py"), item("ui", "UI controls", "web/")));
  }

  // the Data folder's own folders that no listed folder is, to add; the root's others, such as its Literature folder, are not the study's images
  async function unlistedOf(data, listed) {
    if (!data || listed.includes(data)) return [];
    try {
      const held = await remote.all(data), pairs = new Set(held.filter((f) => !f.folder && isVsi(f.name)).map((f) => etsPath(f.name).split("/")[0]));
      for (const f of held) if (f.folder) names.set(f.id, f.name);
      return held.filter((f) => f.folder && !listed.includes(f.id) && !pairs.has(f.name)).map((f) => ({ id: f.id, name: f.name }));
    } catch (e) { console.warn("the Data folder's folders were not listed:", e); return []; }
  }

  // the names not yet known, asked for together; one the store does not give stays unknown
  async function learn(ids) {
    const ask = [...new Set(ids)].filter((id) => id && !names.has(id));
    if (!ask.length) return;
    try { (await remote.names(ask)).forEach((n, k) => { if (n != null) names.set(ask[k], n); }); }
    catch (e) { console.warn("the folders' names were not read:", e); }
  }

  async function readStore(fresh) {
    const rootId = place.root();
    if (!rootId) return drawStore({ rootId: "", data: null, listed: [], unlisted: [], literature: null, index: false });
    const s = await place.settings({ fresh }), listed = s.folders, literature = await place.literature();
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

  async function read({ fresh = false } = {}) {
    const mine = ++epoch;
    const done = [
      readStore(fresh).catch((e) => { if (mine === epoch) status(`The study's places in the store could not be read: ${e.message || e}`, true); }),
      ...(fresh ? [] : [facts(manifest.id, { calls }).then((f) => f.format, () => "failed").then((format) => { if (mine === epoch) drawGithub(format); })]),
    ];
    await work.during(Promise.all(done), "the study's sources");
    if (mine === epoch) el.dataset.read = "done";
  }

  return {
    el,
    mount(m) {
      manifest = m; started = false; epoch++; last = null; names.clear(); delete el.dataset.read;
      store.replaceChildren(head(remote.label)); github.replaceChildren(head(githubLabel));
    },
    open(on) { managing = !!on; if (last) { drawStore(last); offer(); } },
    stageChanged() { if (last) { drawStore(last); offer(); } },
    show(on) {
      el.hidden = !on;
      if (on && manifest && !started) { started = true; read(); }
    },
  };
}
