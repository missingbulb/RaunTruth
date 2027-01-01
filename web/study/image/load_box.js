// The Load box of the left bar (req/shell/load/from, req/shell/load/selector, req/shell/image/file-info): the controls an image is opened with,
// from this computer or the remote store; the selector of the images opened lately, each with its age and its standing in the study; the
// open image's tags and what its file says; and the unload link on the box's header. It needs of the shell the study on show, the page's
// state, the settings' storage, what opens an image's bytes, the Open Image dialog and the study's steps.
"use strict";
import { BLOB } from "../../formats/file_fields.js";
import { STUDY_INDEX } from "../../shell/image_dialog.js";
import { markOffline } from "../../shell/offline_mark.js";
import { CONNECTION } from "../../base/connection.js";
import { el, html, setHTML } from "../../base/dom.js";
import { put, redraw } from "../../base/redrawn.js";
import { RECENT } from "../../base/follows.js";
import { agoWords } from "../../base/text.js";
import { agoTag } from "../../base/age_tag.js";
import { work } from "../../base/pending.js";
import { randomId } from "../../base/random.js";
import { etsPath, isVsi, isVsiAlone, pairBytes } from "../../formats/vsi.js";
import { addTips } from "../../base/tips.js";

export const LOCAL_RECENT = "rauntruth-local-recent"; // [{id, name, study, at}], newest first: files opened from this computer, each the browser's reference to it kept in FILE_HANDLES under id; on this device only
// {study: {id: standing}}: each recent's extraction tag as last read from the study file, drawn at once the next time
export const RECENT_TAGS = "rauntruth-recent-tags";
const FILE_HANDLES = "rauntruth-file-handles-v1"; // the IndexedDB database of those references
/** @import { Json, PageState, ShellState, StudyManifest, ImageSource } from "../study_contract.js" */
/** @import { StoreSource } from "../../storage/store_contract.js" */
/** @import { StudyStore } from "../../storage/study_store.js" */
/** @import { Query } from "../../shell/page.js" */
/** @import { Standing, TruthReader, PeekPush, KeptIndexes } from "../../shell/image_dialog.js" */

// an image opened lately: from the remote store, path its folders under the link, sha its SHA-256 once known; or, local, from
// this computer
/** @typedef {{ id: string, name: string, path?: string[], study?: string, at?: number, sha?: string, local?: boolean, kind?: string, unlisted?: boolean }} Recent kind: the system it is in, none for the first; unlisted: the image open, not among those opened lately */
/** @typedef {{ id: string, name: string, study: string, at: number }} LocalRecent */
// what the Load box needs of the shell
/**
 * @typedef {{
 *   $: Query,
 *   readJSON: <T = Json>(key: string, fallback?: T) => Json | T,
 *   writeJSON: (key: string, value: unknown) => void,
 *   noteJSON: (key: string, value: unknown) => void,
 *   page: Pick<PageState, "get" | "watch">,
 *   st: Pick<ShellState, "kept" | "source" | "img">,
 *   peek: () => PeekPush,
 *   status: (text: string, err?: boolean) => void,
 *   remote: StudyStore,
 *   storeUser: { ready(sought?: "image"): Promise<boolean>, lacking(): boolean },
 *   restudyHeld: (again: boolean) => Promise<unknown>,
 *   closeTip: (id: string) => void,
 *   truth: TruthReader,
 *   standing: (map: Map<string, { needed: boolean }>, marks: import("../../storage/study_root.js").Marks, id: string, sha: string) => Standing | null,
 *   notice: (text: string) => void,
 *   drawSteps: () => void,
 *   keptIds: () => Promise<Set<string>>,
 *   manifest: StudyManifest,
 *   openBytes: (name: string, bytes: ArrayBuffer, source: ImageSource) => unknown,
 *   openRemote: () => void,
 *   gtSession: { leaving(what: string): boolean },
 *   offlineCopy: { offline(): boolean },
 *   putTruthTag: (tag: HTMLElement, g: Standing | null) => void,
 *   openRecent: (r: Recent) => unknown,
 *   steps: { key: string, button?: string }[],
 * }} LoadShell
 */

/** @param {LoadShell} shell */
export function loadBox(shell) {
  const { $, remote, readJSON, page, st, peek, status, storeUser, restudyHeld, closeTip, writeJSON, noteJSON, truth, standing, notice, drawSteps, keptIds } = shell;
  // what the file says about the image ([label, text] rows); null clears it
  // the details (req/shell/image/file-info): the fields pinned, then every other field the file carries, folded
  /**
   * @param {[label: string, text: string][] | null} rows
   * @param {[label: string, text: string][]} [more]
   */
  function fileInfo(rows, more = []) {
    /** @param {HTMLElement} dd */
    const unsaid = (dd) => { dd.className = "unsaid"; dd.dataset.help = "Binary data, which the file holds and the page does not spell out"; return dd; };
    /** @param {[label: string, text: string][]} r */
    const list = (r) => r.flatMap(([k, v]) => [el("dt", { textContent: k }), v === BLOB ? unsaid(el("dd", { textContent: v })) : el("dd", { textContent: v })]);
    redraw($("#file-info"), ...list(rows || []));
    redraw($("#file-more-list"), ...list(rows ? more : []));
    $("#file-more-n").textContent = rows ? String(more.length) : "";
    $("#file-more").hidden = !rows || !more.length; /** @type {HTMLDetailsElement} */ ($("#file-more")).open = false;
    $("#file-box").classList.toggle("empty", !rows);
    if (!rows) /** @type {HTMLDetailsElement} */ ($("#file-box")).open = false;
  }
  // where the study opens images from (req/shell/load/from): Load at the box's foot for this computer alone; else the
  // image selector on its top line, with the store's button, a drop-down where it opens from more than one place
  const fromRemote = () => remote.study(shell.manifest).opens;
  const fromLocal = () => !!shell.manifest?.files.from.includes("local");
  // the browser keeps a reference to a file a page chose only where the page chooses it itself (Chrome and Edge)
  const remembersFiles = () => typeof window.showOpenFilePicker === "function";
  const RECENT_KEEP = 30;
  // the images opened lately in the study on show (req/shell/load/selector): from the remote store, and where it opens local
  // files and the browser can keep a reference to them, from this computer; newest first
  /** @type {<R extends { study?: string }>(list: R[]) => R[]} */
  const recentHere = (list) => list.filter((r) => r.study === shell.manifest?.id);
  /** @returns {Recent[]} */
  function recentAll() {
    const local = fromLocal() && remembersFiles() ? recentHere(/** @type {LocalRecent[]} */ (readJSON(LOCAL_RECENT, []))).map((r) => ({ ...r, local: true })) : [];
    return [...recentHere(/** @type {Recent[]} */ (readJSON(RECENT, []))), ...local].sort((a, b) => (b.at ?? -Infinity) - (a.at ?? -Infinity)).slice(0, RECENT_KEEP);
  }
  // the control the Load image step points at, and the one held while an image opens
  // (a store that cannot be opened from leaves this computer, in the drop-down)
  const loadButton = () => (!fromRemote() ? "#load-main" : recentAll().length ? "#image-pick" : fromLocal() && !remote.from()[0].ready ? "#load-more" : "#load-remote");
  const loadHolder = () => $(fromRemote() ? "#image-pick" : "#load-main");
  /** @param {string} kind @param {string} logo @param {string} name @param {string} unready why it cannot be opened from, "" where it can */
  const way = (kind, logo, name, unready) => {
    const b = el("button", { type: "button", "data-from": kind, "data-log": "load-from", disabled: !!unready });
    if (unready) b.dataset.help = unready;
    setHTML(b, html`<svg viewBox="0 0 24 21" aria-hidden="true"><use href="#${logo}"/></svg>${name}`);
    b.onclick = () => { /** @type {HTMLDetailsElement} */ ($("#load-from")).open = false; if (kind === "local") fromComputer(); else fromStore(kind); };
    return b;
  };
  // the store's button says the store it opens: named as the page starts too, so that a study coming in draws it only where its store is another
  function storeButton() {
    const button = /** @type {HTMLButtonElement} */ ($("#load-remote")), [first] = remote.from(), name = `Open from ${first.label}`;
    const use = /** @type {SVGUseElement} */ (button.querySelector("use")), logo = `#${first.logo.id}`;
    if (use.getAttribute("href") !== logo) use.setAttribute("href", logo);
    put(button, { disabled: !first.ready, attrs: { "aria-label": name, "data-help": first.ready ? name : first.words.unready } });
  }
  storeButton();
  // the controls to load with take the study's form, and show only once they have one (req/shell/load/from)
  function placeLoad() {
    const stores = remote.from();
    storeButton();
    // with more than one place to open from, the button's drop-down lists them all, the store it opens itself first
    const ways = [...stores.map((s) => way(s.kind, s.logo.id, s.label, s.ready ? "" : s.words.unready)), ...(fromLocal() ? [way("local", "computer-logo", "This computer", "")] : [])];
    /** @type {HTMLDetailsElement} */ ($("#load-from")).open = false; $("#load-from").hidden = ways.length < 2;
    redraw($("#load-ways"), ...ways);
    $("#load").toggleAttribute("data-remote", fromRemote()); $("#load").toggleAttribute("data-local", fromLocal()); $("#image-box").dataset.placed = "";
    // moved only when it is not already in place, so the keyboard on Load stays there
    if (fromRemote()) { if ($("#file-tags").previousElementSibling !== $("#load")) $("#file-tags").before($("#load")); }
    else if ($("#image-foot").firstElementChild !== $("#load")) $("#image-foot").prepend($("#load"));
  }
  // the Image box draws from the page's state: the image's name and what its file says (its tags in the study are
  // image_study_data.js's), the
  // control to load with filled until an image is open and plain after, and Unload once one is
  function imageBox() {
    const opening = page.get("opening"), im = page.get("image"), name = opening?.name || im?.name, remoteOn = fromRemote();
    $("#file-name").textContent = remoteOn && name ? "Image Properties..." : name || ""; $("#file-box").hidden = !name;
    fileInfo(opening ? null : im?.info || null, im?.more || []);
    $("#load").classList.toggle("done", !!im); $("#unload").hidden = !im;
    // Download Image saves the file opened, never a preview of it (req/shell/image/download)
    $("#image-dl").hidden = !im || !st.kept || st.source?.kind === "preview";
    const listed = remoteOn && recentAll().length > 0;
    $("#image-pick .pick-name").textContent = name || (listed ? "Recently Opened" : "No image opened here yet");
    $("#image-pick").classList.toggle("dim", !name);
    $("#image-pick").classList.toggle("primary", !im && listed); $("#load-remote").classList.toggle("primary", !im && !listed);
  }
  page.watch(["image", "opening"], imageBox);

  // a cellSens .vsi chosen from this computer alone, {name, vsi, handle}, waiting for its .ets, which the browser lets the
  // page read only once chosen too (req/shell/image/cellsens): the next Load chooses it, among .ets files, from the .vsi's folder
  let /** @type {{ name: string, vsi: Uint8Array<ArrayBuffer>, handle: FileSystemFileHandle | null } | null} */ wantsEts = null;
  // a file of this computer's bytes opened; a lone .vsi waits for its .ets, the .ets it waited for opens the pair
  /**
   * @param {string} name
   * @param {ArrayBuffer} bytes
   * @param {FileSystemFileHandle | null} [handle]
   */
  function openLocalBytes(name, bytes, handle = null) {
    const b = new Uint8Array(bytes);
    if (isVsi(name) && isVsiAlone(b)) {
      wantsEts = { name, vsi: b, handle };
      /** @type {HTMLInputElement} */ ($("#file")).accept = ".ets";
      return status(`Choose ${etsPath(name)} to open ${name}`);
    }
    if (wantsEts && /\.ets$/i.test(name)) {
      const { name: vsiName, vsi } = wantsEts;
      wantsEts = null; /** @type {HTMLInputElement} */ ($("#file")).accept = shell.manifest.files.accept;
      return work.during(pairBytes(vsiName, vsi, b), "a pair of files put together").then((pair) => { peek()(pair.buffer, pair.byteLength); shell.openBytes(vsiName, pair.buffer, { kind: "local" }); });
    }
    peek()(bytes, bytes.byteLength);
    shell.openBytes(name, bytes, { kind: "local" });
  }
  page.watch("image", () => { if (page.get("image") && wantsEts) { wantsEts = null; /** @type {HTMLInputElement} */ ($("#file")).accept = shell.manifest.files.accept; } });
  $("#file").onchange = work.counting("a file of this computer opening", async (/** @type {Event} */ e) => {
    const f = /** @type {FileList} */ (/** @type {HTMLInputElement} */ (e.target).files)[0]; if (!f) return;
    await openLocalBytes(f.name, await f.arrayBuffer()); /** @type {HTMLInputElement} */ (e.target).value = "";
  });
  // a file from this computer: through the browser's own picker where it keeps a reference to the file, so the file
  // opens again from the recents (req/shell/load/selector); else through the file chooser
  async function fromComputer() {
    if (wantsEts && remembersFiles()) {
      let /** @type {FileSystemFileHandle} */ ets;
      try { [ets] = await /** @type {NonNullable<typeof showOpenFilePicker>} */ (showOpenFilePicker)({ types: [{ description: "cellSens pixels", accept: { "application/octet-stream": [".ets"] } }], ...(wantsEts.handle ? { startIn: wantsEts.handle } : {}) }); } catch (e) {
        if (/** @type {Error} */ (e).name !== "AbortError") status("Error: " + (/** @type {Error} */ (e).message || e), true);
        return;
      }
      const file = await ets.getFile();
      return openLocalBytes(file.name, await work.during(file.arrayBuffer(), "a file of this computer read"));
    }
    if (!remembersFiles() || !fromRemote()) return $("#file").click();
    let /** @type {FileSystemFileHandle} */ handle;
    try { [handle] = await /** @type {NonNullable<typeof showOpenFilePicker>} */ (showOpenFilePicker)({ types: [{ description: "Images", accept: { "image/*": shell.manifest.files.accept.split(",") } }] }); } catch (e) {
      if (/** @type {Error} */ (e).name !== "AbortError") status("Error: " + (/** @type {Error} */ (e).message || e), true);
      return;
    }
    openLocal(handle);
  }
  /** @param {string} kind the store to open from */
  function fromStore(kind) {
    /** @type {HTMLDetailsElement} */ ($("#image-menu")).open = false; remote.pick(kind);
    const ready = storeUser.ready();
    if (!storeUser.lacking() || shell.offlineCopy.offline()) return shell.openRemote();
    ready.then((yes) => { if (yes) shell.openRemote(); });
  }
  /** @param {Recent} r */
  function openStoredRecent(r) {
    remote.pick(remote.keeping(r).kind);
    if (!storeUser.lacking() || shell.offlineCopy.offline()) return shell.openRecent(r);
    storeUser.ready("image").then((yes) => { if (yes) shell.openRecent(r); });
  }
  $("#load-main").onclick = fromComputer;
  $("#load-remote").onclick = () => fromStore(remote.from()[0].kind);
  $("#image-pick").addEventListener("click", () => { if (!storeUser.lacking()) storeUser.ready(); });

  // Unload: no image open, the study starting over as one that has just come in
  $("#unload").onclick = () => {
    if (!st.img || loadHolder().classList.contains("working") || !shell.gtSession.leaving("unload it")) return;
    // the link goes with the image: the keyboard it held is handed to the box's Load
    restudyHeld(false).then(() => { if (document.activeElement === document.body) $("#load-main").focus({ preventScroll: true }); });
  };

  // the selector is what the recent-files tip asks the user to open; opened, its selected image has the focus, so
  // Enter opens it, the arrows move between them and Escape closes it
  $("#image-menu").addEventListener("toggle", () => {
    if (!/** @type {HTMLDetailsElement} */ ($("#image-menu")).open) return;
    closeTip("recent-files");
    keptRecents(); markRecentTruth();
    const rows = [...$("#recent").querySelectorAll(".recent")];
    /** @type {HTMLElement | undefined} */ (rows.find((b) => b.getAttribute("aria-selected") === "true") || rows[0])?.focus();
  });
  $("#image-menu").addEventListener("keydown", (e) => {
    const rows = /** @type {HTMLElement[]} */ ([...$("#recent").querySelectorAll(".recent:not(:disabled)")]), at = rows.indexOf(/** @type {HTMLElement} */ (document.activeElement));
    if (e.key === "Escape") { e.preventDefault(); /** @type {HTMLDetailsElement} */ ($("#image-menu")).open = false; $("#image-pick").focus(); }
    else if (e.key === "Delete" && at >= 0) { e.preventDefault(); if (!rows[at].hasAttribute("data-unlisted")) forgetRecent(rows[at]); }
    else if ((e.key === "ArrowDown" || e.key === "ArrowUp") && rows.length) {
      e.preventDefault(); rows[(at + (e.key === "ArrowDown" ? 1 : rows.length - 1)) % rows.length].focus();
    }
  });

  // the images opened from the remote store lately in the study on show, in the image selector; a remote id names one file wherever
  // it is, so two of one name stay apart; one kept from before recents had a study belongs to none. openRecent is the remote files dialog's, which opens the copy kept on this device when there is one.
  /**
   * @param {string} id
   * @param {string} name
   * @param {string[] | undefined} path
   */
  function remember(id, name, path) {
    const study = shell.manifest.id, rest = /** @type {Recent[]} */ (readJSON(RECENT, [])).filter((r) => r.study && !(r.id === id && r.study === study));
    const mine = [{ id, name, path, study, at: Date.now(), ...(remote.keeping({}).kind === remote.kind ? {} : { kind: remote.kind }) }, ...rest.filter((r) => r.study === study)].slice(0, RECENT_KEEP);
    noteJSON(RECENT, [...mine, ...rest.filter((r) => r.study !== study)]);
    showRecent();
  }
  // the SHA-256 of an image the recents list, which names its Analysis Files
  /**
   * @param {string} id
   * @param {string} sha
   */
  function noteSha(id, sha) {
    const all = /** @type {Recent[]} */ (readJSON(RECENT, [])), r = all.find((x) => x.id === id && x.study === shell.manifest.id);
    if (r && r.sha !== sha) { r.sha = sha; noteJSON(RECENT, all); }
  }
  // the recents' extraction tags, as the remote files dialog's (req/shell/extractions/marks-shown); an image whose SHA-256
  // this device never learned carries none
  // A row's tag is drawn at once from what was last read, and again once the study file is read.
  /**
   * @param {string} id
   * @param {Standing | null} g
   */
  function tagRow(id, g) {
    const tag = /** @type {HTMLElement | null} */ ($("#recent").querySelector(`.recent[data-id="${id}"]:not([data-local]) .gt-tag`));
    if (!tag) return;
    tag.replaceChildren(); tag.removeAttribute("role"); tag.removeAttribute("aria-label"); delete tag.dataset.help; delete tag.dataset.state;
    shell.putTruthTag(tag, g);
  }
  async function markRecentTruth() {
    if (shell.offlineCopy.offline() || !fromRemote()) return;
    const shas = Object.fromEntries(Object.values(/** @type {KeptIndexes} */ (readJSON(STUDY_INDEX))).flatMap((k) => k.index?.images || []).filter((f) => f.sha).map((f) => [f.id, f.sha]));
    for (const r of recentHere(/** @type {Recent[]} */ (readJSON(RECENT, [])))) if (r.sha) shas[r.id] = r.sha;
    let /** @type {Map<string, { needed: boolean }>} */ map, /** @type {import("../../storage/study_root.js").Marks} */ marks;
    try { [map, marks] = await Promise.all([truth.status(), truth.marks()]); } catch (e) { console.warn("extractions not read:", e); return; }
    const study = shell.manifest.id, /** @type {Record<string, Standing | null>} */ read = {};
    for (const r of recentAll()) {
      if (r.local || !shas[r.id]) continue;
      tagRow(r.id, (read[r.id] = standing(map, marks, r.id, /** @type {string} */ (shas[r.id]))));
    }
    writeJSON(RECENT_TAGS, { .../** @type {Record<string, Record<string, Standing | null>>} */ (readJSON(RECENT_TAGS, {})), [study]: read });
  }
  // the browser's references to files from this computer, by id, in IndexedDB: what a page cannot keep anywhere else
  /**
   * @param {IDBTransactionMode} mode
   * @param {(s: IDBObjectStore) => IDBRequest | void} act
   * @returns {Promise<unknown>}
   */
  function handles(mode, act) {
    return new Promise((ok, bad) => {
      const q = indexedDB.open(FILE_HANDLES, 1);
      q.onupgradeneeded = () => q.result.createObjectStore("files");
      q.onerror = () => bad(q.error);
      q.onsuccess = () => {
        const t = q.result.transaction("files", mode), r = act(t.objectStore("files"));
        t.oncomplete = () => { q.result.close(); ok(r?.result); }; t.onerror = () => { q.result.close(); bad(t.error); };
      };
    });
  }
  // a file opened from this computer, by the browser's reference to it: one entry however often it is opened, the
  // references the recents no longer list let go
  const openLocal = work.counting("a file of this computer opening", async (/** @type {FileSystemFileHandle} */ handle, /** @type {string | undefined} */ known = undefined) => {
    let /** @type {File} */ file;
    try {
      if ((await handle.queryPermission({ mode: "read" })) !== "granted" && (await work.asking(handle.requestPermission({ mode: "read" }))) !== "granted")
        return notice(`${handle.name} was not opened: the browser was not allowed to read it again.`);
      file = await handle.getFile();
    } catch (e) {
      return notice(`${handle.name} could not be opened: it may have been moved or deleted. (${/** @type {Error} */ (e).message || e})`);
    }
    const bytes = await file.arrayBuffer();
    let id = known;
    try {
      if (!id) for (const r of recentHere(/** @type {LocalRecent[]} */ (readJSON(LOCAL_RECENT, [])))) {
        const h = /** @type {FileSystemFileHandle | undefined} */ (await handles("readonly", (s) => s.get(r.id)));
        if (h && (await h.isSameEntry(handle))) { id = r.id; break; }
      }
      id ||= randomId();
      const study = shell.manifest.id, rest = /** @type {LocalRecent[]} */ (readJSON(LOCAL_RECENT, [])).filter((r) => !(r.id === id && r.study === study));
      const list = [{ id, name: file.name, study, at: Date.now() }, ...rest].filter((r, k, all) => all.filter((x) => x.study === r.study).indexOf(r) < RECENT_KEEP);
      writeJSON(LOCAL_RECENT, list);
      const /** @type {Set<IDBValidKey>} */ keep = new Set(list.map((r) => r.id));
      await handles("readwrite", (s) => { s.put(handle, id); s.getAllKeys().onsuccess = (e) => /** @type {IDBRequest<IDBValidKey[]>} */ (e.target).result.forEach((k) => keep.has(k) || s.delete(k)); });
    } catch (e) { console.warn("this file is not kept among the recent ones:", e); }
    showRecent();
    openLocalBytes(file.name, bytes, handle);
  });
  /** @param {Recent} r */
  async function openLocalRecent(r) {
    const h = /** @type {FileSystemFileHandle | null | undefined} */ (await handles("readonly", (s) => s.get(r.id)).catch(() => null));
    if (!h) return notice(`${r.name} is no longer known to this browser: open it again with the computer's button.`);
    openLocal(h, r.id);
  }
  // the row of the image open, one of those opened lately; else, taken off them or another account's, a row of its own
  /** @param {Recent[]} list @returns {Recent | undefined} */
  function openRow(list) {
    const im = page.get("image"), from = im?.source;
    if (!im || !fromRemote()) return undefined;
    const id = remote.owns(from) ? /** @type {StoreSource} */ (from).id : null;
    return list.find((r) => (id === null ? r.local && r.name === im.name : !r.local && r.id === id)) ?? { id: id ?? "", name: im.name, local: id === null, unlisted: true, ...(id === null ? {} : { kind: /** @type {StoreSource} */ (from).kind }) };
  }
  function showRecent() {
    const lately = recentAll(), box = $("#recent"), open = openRow(lately), list = open?.unlisted ? [open, ...lately] : lately;
    const on = (open ?? list[0])?.id;
    const tags = (shell.manifest && /** @type {Record<string, Record<string, Standing | null>>} */ (readJSON(RECENT_TAGS, {}))[shell.manifest.id]) || {};
    const how = fromLocal() ? "the buttons at the right open one" : `${remote.short}'s button, at the right, opens one`;
    // an image of the store carries the study's tags under its name, as this device's copy of the index lists them
    const tagged = new Map(Object.values(/** @type {KeptIndexes} */ (readJSON(STUDY_INDEX))).flatMap((k) => k.index?.images || []).map((f) => [f.id, (f.tags || []).join(", ")]));
    // each row drawn whole as it shows: its tag, and the offline mark and state the row standing now has from keptRecents
    redraw(box, ...list.map((r) => {
      const b = document.createElement("button"), where = r.local ? "This computer" : tagged.get(r.id) ?? "";
      b.type = "button"; b.className = "item recent"; b.dataset.help = r.name; b.dataset.id = r.id; if (r.local) b.dataset.local = ""; if (r.unlisted) b.dataset.unlisted = "";
      b.setAttribute("role", "option"); b.setAttribute("aria-selected", String(r.id === on));
      const logo = r.local ? "computer-logo" : remote.keeping(r).logo.id;
      setHTML(b, html`<svg class="${r.local ? logo : "remote-logo"}" aria-hidden="true"><use href="#${logo}"/></svg><span class="what"><span class="name">${r.name}</span>${where ? html`<span class="where">${where}</span>` : ""}</span>${r.local ? "" : html`<span class="gt-tag"></span><span class="kept"></span>`}${agoTag(r.at)}${r.unlisted ? "" : html`<span class="forget" aria-hidden="true" data-help="Remove from this list">×</span>`}`);
      b.onclick = (e) => {
        // the × is gone from the list once the click reaches the page, which would read it as one outside the menu
        // the row on the page, which a later draw may keep in place of this one
        if (/** @type {HTMLElement} */ (e.target).closest(".forget")) { e.stopPropagation(); return forgetRecent(/** @type {HTMLElement} */ (e.currentTarget)); }
        /** @type {HTMLDetailsElement} */ ($("#image-menu")).open = false; if (!r.unlisted) r.local ? openLocalRecent(r) : openStoredRecent(r);
      };
      if (!r.local && tags[r.id]) shell.putTruthTag(/** @type {HTMLElement} */ (b.querySelector(".gt-tag")), tags[r.id]);
      const was = /** @type {HTMLButtonElement | null} */ (box.querySelector(`.recent[data-id="${CSS.escape(r.id)}"]:not([data-local])`));
      if (!r.local && was) {
        b.disabled = was.disabled;
        const mark = was.querySelector(".kept > .offline-mark");
        if (mark) /** @type {Element} */ (b.querySelector(".kept")).append(mark.cloneNode(true));
      }
      return b;
    }), ...(list.length ? [] : [Object.assign(document.createElement("p"), { className: "hint", textContent: `No image opened here yet: ${how}.` })]));
    if (/** @type {HTMLDetailsElement} */ ($("#image-menu")).open) keptRecents();
    imageBox();
    const s = shell.steps.find((p) => p.key === "load");
    if (s && s.button !== loadButton()) { s.button = loadButton(); drawSteps(); }
  }
  // a row taken off the selector, with its × or Delete (req/shell/load/selector): off the recents of every device the user signs in
  // on, or, for a file of this computer, with the browser's reference to it; the list stays open, the focus on the row that takes its place
  /** @param {HTMLElement} row */
  function forgetRecent(row) {
    const id = row.dataset.id, local = row.hasAttribute("data-local"), study = shell.manifest.id;
    const at = [...$("#recent").querySelectorAll(".recent")].indexOf(row), gone = (/** @type {{ id: string, study?: string }} */ r) => r.id === id && r.study === study;
    if (local) {
      writeJSON(LOCAL_RECENT, /** @type {LocalRecent[]} */ (readJSON(LOCAL_RECENT, [])).filter((r) => !gone(r)));
      if (!/** @type {LocalRecent[]} */ (readJSON(LOCAL_RECENT, [])).some((r) => r.id === id)) work.during(handles("readwrite", (s) => s.delete(/** @type {string} */ (id))).catch((e) => console.warn("a file's reference not let go:", e)), "a file's reference let go");
    } else noteJSON(RECENT, /** @type {Recent[]} */ (readJSON(RECENT, [])).filter((r) => !gone(r)));
    showRecent();
    const rows = /** @type {HTMLElement[]} */ ([...$("#recent").querySelectorAll(".recent")]);
    (rows[Math.min(at, rows.length - 1)] || $("#image-pick")).focus();
  }
  // the recents are those of every device the user signs in on: an image from the remote store kept on this one carries
  // the offline mark (req/shell/offline/mark); offline, one not kept opens nothing, and is greyed
  async function keptRecents() {
    const off = shell.offlineCopy.offline(), kept = await keptIds();
    for (const b of /** @type {NodeListOf<HTMLButtonElement>} */ ($("#recent").querySelectorAll(".recent:not([data-local])"))) {
      b.disabled = off && !b.hasAttribute("data-unlisted") && !kept.has(/** @type {string} */ (b.dataset.id));
      markOffline(/** @type {Element} */ (b.querySelector(".kept")), "image", kept.has(/** @type {string} */ (b.dataset.id)));
    }
  }
  page.watch("image", () => showRecent());
  addEventListener(CONNECTION, () => keptRecents());
  return { loadButton, loadHolder, noteSha, remember, recentHere, recentAll, agoTag, agoWords, showRecent, placeLoad };
}

// its tips in the empty viewer (req/shell/image/tips)
addTips([
  { n: 14, title: "Your recent images", text: "Open the Image box: the images you opened lately are listed under the image's name, with how long ago. [↑] [↓] and [Enter] work there too.", needs: ["recents"], show: "#image-pick", retires: { clicks: ["#image-pick"] }, demo: "recents" },
  { n: 17, title: "What the file says", text: "Open the Image box and choose Image Properties... to see what the image's file says about it: its size, and for a microscope's file its channels and pixel size.", retires: { clicks: ["#file-name"] }, demo: "properties" },
  { n: 18, title: "The original file", text: `Open the Image box: its download icon saves the image's own file, exactly as it is in the study's {store}.`, needs: ["store"], demo: "download" },
]);
