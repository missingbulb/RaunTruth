// The Open Image dialog (req/shell/drive/dialog, req/shell/load/study-images): the study index's images by their tags, grouped
// by the study's grouping tag or in one flat list, filtered by chips; each row a card of its thumbnail, tags, model and size; the index as last
// read and the images kept here, offline; and the wait once the store throttles the site's downloads (req/shell/drive/throttle).
// A study bringing its own image browser (the image-browser part, req/shell/study/parts) shows that instead, drawing its rows and
// opening an image through imageBrowser. It needs of the shell the study on show and its place in the store, the settings'
// storage, what opens an image's bytes, the recent images and the viewer.
"use strict";
import { store as remote } from "../../storage/storage.js";
import { every } from "../../base/pacing.js";
import { work } from "../../base/pending.js";
import { asLoaded } from "../../base/as_loaded.js";
import { keptChildren } from "../../base/kept_children.js";
import { markOffline } from "../offline.js";
import { holdOwns, CONNECTION } from "../../base/connection.js";
import { isVsi } from "../../formats/vsi.js";
import { IMAGES, IMAGE_PATH, IMAGE_NAME, IMAGE_STUDY } from "../../storage/kept_images.js";
import { isPreviews } from "../../storage/previews.js";
import { isHidden, groupsOf, chipTags, passes } from "../../formats/tags.js";
import { keptByPage } from "../../formats/accepts.js";
import { REMOTE_LINK, THUMBS } from "../../base/follows.js";
import { THROTTLE, throttled, throttledUntil, throttle as throttleNow } from "../../storage/drive_throttle.js";
import { modelName } from "../../formats/image_names.js";
import { sizeParts } from "../../base/text.js";

/** @import { esc } from "../../base/text.js" */
/** @import { IndexFolder, IndexImage, Marks, studyPlace } from "../../storage/study_root.js" */
/** @import { ListedFile, StoreError } from "../../storage/drive.js" */
/** @import { Previews, PreviewEntry } from "../../storage/previews.js" */
/** @import { ImageGroup, TaggedImage } from "../../formats/tags.js" */
/** @import { ImageBrowser, ImageSource, Json, PageState, PartHooks, StudyManifest } from "../study_contract.js" */
/** @import { imageKeeping } from "./image_keeping.js" */
/** @import { loadBox, Recent } from "./load_box.js" */

// {study root id: {at, index}}: each study's index as the dialog last read it, for working offline (req/shell/load/study-images)
export const STUDY_INDEX = "nor-study-index";
/**
 * @typedef {{ folders: IndexFolder[], images: IndexImage[], group: string | null, hide: string[] }} KeptIndex
 * @typedef {Record<string, { at: number, index: KeptIndex, signedIn: boolean }>} KeptIndexes
 */

// an image's standing in the study: ground truth wanted, its model saved from here, its model locked
/** @typedef {{ needed: boolean | null, locked: boolean, saved: boolean }} Standing */
// what the study's models are read through (truth_tagger.js): by analysis name, whether ground truth is wanted; the study file's marks
/** @typedef {{ status(): Promise<Map<string, { needed: boolean }>>, marks(): Promise<Marks> }} TruthReader */
// a painter of an image's bytes as they arrive: whether it drew them
/** @typedef {(buffer: ArrayBuffer, got: number) => boolean} PeekPush */
// a row of the dialog's list: an image or a folder
/**
 * @typedef {{ id: string, name: string, folder?: boolean, size?: number | null, sha?: string | null, path?: string[], kept?: boolean,
 *   study?: string | null, created?: Date | null, dir?: string, tags?: string[], description?: string, hidden?: boolean, preview?: string | null }} DialogFile
 */
/** @typedef {DialogFile & { size: number, path: string[], kept: true }} KeptRow */
/** @typedef {{ key: string, on: boolean }} Chip */
/** @typedef {{ el: HTMLElement, f: DialogFile & { tags: string[] } }} ListedRow */
/** @typedef {{ g: ImageGroup<IndexImage & { hidden: boolean }>, head: HTMLButtonElement | null, rows: ListedRow[] }} DrawnGroup */
// a row awaiting its ready-made thumbnail
/** @typedef {{ at: number, row: HTMLElement, f: DialogFile, asked: boolean, done: boolean }} ThumbRow */
// an image's model as its folder's search found it: when it last changed and who changed it, where the store says
/** @typedef {{ modified: string | null, by: string | null }} FoundModel */
// the previews a row is shown from: one file's, or each image's folder's
/** @typedef {Promise<Previews | null> | ((f: DialogFile) => Promise<Previews | null> | undefined)} Cover */
// what the dialog needs of the shell
/**
 * @typedef {ReturnType<typeof imageKeeping>} Keeping
 * @typedef {ReturnType<typeof loadBox>} LoadBox
 * @typedef {{
 *   $: import("../../shell/page.js").Query,
 *   readJSON: <T = Json>(key: string, fallback?: T) => Json | T,
 *   writeJSON: (key: string, value: unknown) => void,
 *   peek: () => PeekPush,
 *   remember: LoadBox["remember"],
 *   picture: Keeping["picture"],
 *   tip: (id: string, anchor: HTMLElement, text: string) => void,
 *   openBytes: (name: string, bytes: ArrayBuffer, source: ImageSource) => unknown,
 *   busy: (on: boolean, text?: string, look?: "scan" | "peek" | null | false) => void,
 *   page: Pick<PageState, "get">,
 *   showImage: () => void,
 *   idOf: Keeping["idOf"],
 *   sizeText: (n: number) => string,
 *   esc: typeof esc,
 *   thumbUrl: Keeping["thumbUrl"],
 *   keptIds: Keeping["keptIds"],
 *   recentHere: LoadBox["recentHere"],
 *   RECENT: string,
 *   place: Pick<ReturnType<typeof studyPlace>, "index" | "previewsOf" | "root">,
 *   agoTag: LoadBox["agoTag"],
 *   agoWords: LoadBox["agoWords"],
 *   truth: TruthReader,
 *   standing: (map: Map<string, { needed: boolean }>, marks: Marks, name: string, sha: string) => Standing | null,
 *   signIn: { signedIn(): boolean },
 *   say: () => void,
 *   turning: Keeping["turning"],
 *   manifest: StudyManifest,
 *   offlineCopy: { offline(): boolean },
 *   view: { clear(): void } | null,
 *   loading: string,
 *   base: string,
 *   study: PartHooks["image-browser"] | null,
 * }} DialogShell
 */

/** @param {DialogShell} shell */
export function imageDialog(shell) {
  const { $, readJSON, writeJSON, peek, remember, picture, tip, openBytes, busy, page, showImage, idOf, sizeText, esc,
    thumbUrl, keptIds, recentHere, RECENT, place, agoTag, agoWords, truth, standing, signIn, say, turning } = shell;
  // the study's own image browser, its hooks (browserOpened, browserOnline, browserHeld, browserLeft), or null
  const browser = () => (shell.study?.browserOpened ? shell.study : null);
  let remoteOpened = () => {}, remoteLeft = () => {};
  function openRemote() {
    /** @type {HTMLDetailsElement} */ ($("#image-menu")).open = false;
    $("#remote-dlg").classList.toggle("own-browser", !!browser());
    /** @type {HTMLDialogElement} */ ($("#remote-dlg")).showModal();
    holdRemote();
    remoteOpened();
  }

  let /** @type {(r: Recent) => unknown} */ openRecent = () => {}, /** @type {(id: string, path?: string[], name?: string) => unknown} */ openStored = () => {}, /** @type {() => unknown} */ showKept = () => {};
  const UNREACHED = "The internet cannot be reached, and this image is not kept on this device.";

  // while the store asks to wait (req/shell/drive/throttle) the dialog shows a notice and a countdown, and calls the remote store
  // for nothing. waitEnded is the dialog's, which lists again.
  let /** @type {(() => void) | 0} */ ticker = 0, waitEnded = () => {};
  function holdRemote() {
    const on = throttled(), left = Math.max(0, throttledUntil() - Date.now()), two = (/** @type {number} */ n) => String(n).padStart(2, "0");
    $("#remote-throttle").hidden = !on; $("#remote-dlg").classList.toggle("throttled", on);
    if (on) /** @type {HTMLButtonElement} */ ($("#remote-open")).disabled = true;
    browser()?.browserHeld?.(on);
    $("#remote-clock").textContent = `${two(Math.floor(left / 60000))}:${two(Math.floor(left / 1000) % 60)}`;
    if (on && !ticker) ticker = every(1000, holdRemote, { whenHidden: true });
    if (!on && ticker) {
      ticker(); ticker = 0;
      try { localStorage.removeItem(THROTTLE); } catch { /* nothing kept */ }
      waitEnded();
    }
  }
  function throttle() { throttleNow(); holdRemote(); }

  // what a study's own image browser draws and opens through (req/shell/study/parts)
  const imageBrowser = /** @type {ImageBrowser} */ ({});

  function remoteDialog() {
    /** @type {(t: string, err?: boolean) => void} */
    const msg = (t, err) => { const m = $("#remote-msg"); m.textContent = m.dataset.help = t; m.classList.toggle("err", !!err); };
    let /** @type {DialogFile | null} */ chosen = null, listing = 0;
    // the chips on, by tag, while the page lives in the study (req/shell/load/study-images)
    const /** @type {Set<string>} */ chipsOn = new Set();
    // the listing made last filtered again through the chips on, in place: null while none is listed
    let /** @type {(() => void) | null} */ refilter = null;
    // a chip kept from one filtering to the next, so the one clicked keeps the keyboard (req/shell/kept-lists)
    /** @type {(chip: Chip) => HTMLButtonElement} */
    const makeChip = ({ key: t, on }) => {
      const c = Object.assign(document.createElement("button"), { type: "button", className: "chip tag-chip", textContent: t });
      c.setAttribute("aria-pressed", String(on));
      c.onclick = () => { if (chipsOn.has(t)) chipsOn.delete(t); else chipsOn.add(t); refilter?.(); };
      return c;
    };
    const chipList = keptChildren($("#remote-chips"), makeChip, { refresh: (c, it) => c.setAttribute("aria-pressed", String(it.on)) });
    // what listing changes in the dialog, as the page loaded; its choices (thumbnails, auto-save) are the user's and stay
    const asStarted = asLoaded(["#remote-chips", "#remote-list", "#remote-msg", "#remote-open"].map((s) => $(s)), holdOwns);
    // the study leaving: what the dialog was listing goes with it
    remoteLeft = () => {
      groupsSeen?.disconnect(); thumbs.stop(); chosen = null; listing++; chipsOn.clear(); refilter = null; chipList.set([]); asStarted();
      browser()?.browserLeft?.(); $("#remote-dlg").classList.remove("own-browser");
    };
    // path: the folders the image is in; sha: its SHA-256 as the listing gave it (null when the store gave none), undefined when
    // not yet asked; recent: whether it was chosen from the recents. A recent image opens from its kept copy; one chosen from the
    // remote store does only once its SHA-256 matches the store's. A link that names a folder goes to the study's own browser.
    const take = work.counting("an image opening from the store", /**
     * @param {string} id
     * @param {string | undefined} name
     * @param {string[]} path
     * @param {string | null} [sha]
     * @param {boolean} [recent]
     */ async (id, name, path, sha, recent) => {
      thumbs.stop();
      if (throttled() && !(await remote.kept(id))) { if (!/** @type {HTMLDialogElement} */ ($("#remote-dlg")).open) /** @type {HTMLDialogElement} */ ($("#remote-dlg")).showModal(); return holdRemote(); }
      // the study index names the folder a .vsi's pixels are found beside, which the store tells no visitor not signed in
      if (isVsi(name || "")) await place.index().catch(() => null);
      msg("Downloading " + (name || "the image") + "…");
      /** @param {number} n */
      const mb = (n) => (n / 1048576).toFixed(1);
      let /** @type {PeekPush | undefined} */ push, /** @type {string | undefined} */ what;
      try {
        // the copy kept here where the storage layer finds it current, else downloaded (req/shell/drive/kept-images)
        const f = await remote.image(id, name, { sha, trusted: recent, path, onStart: (n) => {
          what = n; /** @type {HTMLDialogElement} */ ($("#remote-dlg")).close(); msg(""); push = peek(); busy(true, `Downloading ${n}…`, "peek");
        }, onChunk: (buf, got, total) => {
          /** @type {PeekPush} */ (push)(buf, got);
          $("#busy-text").textContent = `Downloading ${what} · ${mb(got)}${total ? " of " + mb(total) : ""} MB`;
        } });
        if (f.folder) { msg(""); return browser()?.browserOpened?.(f); }
        if (f.kept) {
          /** @type {HTMLDialogElement} */ ($("#remote-dlg")).close(); msg("");
          peek()(f.bytes, f.bytes.byteLength); remember(id, f.name, path); picture(id, f.name, f.bytes);
          if (!recent) tip("recent-files", $("#image-pick"), "To load recent files click here");
          return openBytes(f.name, f.bytes, remote.source(id));
        }
        remember(id, f.name, path); picture(id, f.name, f.bytes);
        return openBytes(f.name, f.bytes, remote.source(id));
      } catch (err) {
        busy(false); if (!/** @type {HTMLDialogElement} */ ($("#remote-dlg")).open) /** @type {HTMLDialogElement} */ ($("#remote-dlg")).showModal();
        // what the download had painted goes: the image open before, or none
        if (push) page.get("image") ? showImage() : /** @type {{ clear(): void }} */ (shell.view).clear();
        if (/** @type {StoreError} */ (err).throttled) { msg(""); return throttle(); }
        msg(err instanceof TypeError || shell.offlineCopy.offline() ? UNREACHED : /** @type {StoreError} */ (err).message || String(err), true);
      }
    });
    /** @type {(f: DialogFile | null, b?: HTMLElement) => void} */
    const choose = (f, b) => {
      chosen = f; /** @type {HTMLButtonElement} */ ($("#remote-open")).disabled = !f;
      $("#remote-list").querySelectorAll(".item").forEach((e) => e.setAttribute("aria-selected", String(e === b)));
    };
    // a row opened: an image opens, a folder the study's own browser lists
    /** @param {DialogFile} f */
    const enter = (f) => (f.folder ? browser()?.browserOpened?.(f) : f.kept ? take(f.id, f.name, /** @type {string[]} */ (f.path), undefined, true) : take(f.id, f.name, f.path || [], f.sha));
    const clear = () => { groupsSeen?.disconnect(); thumbs.stop(); listing++; refilter = null; $("#remote-list").replaceChildren(); chipList.set([]); choose(null); msg(""); };
    // offline: the images kept on this device, the study's own first (req/shell/offline/default)
    showKept = work.counting("the images dialog's listing", async () => {
      clear();
      const asked = listing, /** @type {KeptRow[]} */ kept = [];
      try {
        const c = await caches.open(IMAGES);
        for (const q of await c.keys()) {
          const r = /** @type {Response} */ (await c.match(q)), path = r.headers.get(IMAGE_PATH);
          kept.push({ id: idOf(q.url), name: decodeURIComponent(r.headers.get(IMAGE_NAME) || ""),
            path: path ? JSON.parse(decodeURIComponent(path)) : [], study: r.headers.get(IMAGE_STUDY), size: (await r.blob()).size, kept: true });
        }
      } catch (e) { console.warn("cannot read the images kept here:", e); }
      if (asked !== listing) return;
      kept.sort((a, b) => Number(b.study === shell.manifest.id) - Number(a.study === shell.manifest.id) || a.name.localeCompare(b.name));
      msg(kept.length ? "You are offline: the images kept on this device" : "No image is kept here: Make Available Offline, in Manage storage, keeps a study's.");
      for (const f of kept) {
        const b = document.createElement("button"); b.type = "button"; b.className = "item"; b.setAttribute("aria-selected", "false");
        b.innerHTML = card({ name: f.name, desc: [remote.label, ...f.path].join(" / "), size: f.size });
        markOffline(/** @type {Element} */ (b.querySelector(".kept")), "image", true);
        const pic = await thumbUrl(f.id);
        if (pic) /** @type {Element} */ (b.querySelector(".pic")).append(Object.assign(new Image(), { alt: "", src: pic, onload: () => URL.revokeObjectURL(pic), onerror: () => URL.revokeObjectURL(pic) }));
        b.onclick = () => choose(f, b);
        b.ondblclick = () => enter(f);
        b.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); enter(f); } };
        $("#remote-list").append(b);
      }
    });
    openRecent = (r) => take(r.id, r.name, r.path || [], undefined, true);
    // an image of the store by its id, as a link to it opens it (req/setup/image): path, its folders under the study's root
    openStored = (id, path, name = "") => take(id, name, path || [], undefined, false);
    // the studies whose index is kept on this device, the latest read first
    const KEEP_INDEXES = 5;
    // a row as a card (req/shell/drive/dialog): the Wanted strip's place, the thumbnail, the tags over the name and
    // description, and at the right the kept mark beside the size over when it was opened and the model's icon
    /** @type {(c: { name: string, desc?: string, tags?: string, size?: number | null, ago?: string }) => string} */
    const card = ({ name, desc, tags = "", size, ago = "" }) => {
      const [n, unit] = size == null ? ["", ""] : sizeParts(size);
      return `<span class="strip" aria-hidden="true"></span><span class="pic"></span><span class="label">${tags ? `<span class="tags">${tags}</span>` : ""}<span class="name">${esc(name)}</span>${desc ? `<span class="desc">${esc(desc)}</span>` : ""}</span>`
        + `<span class="side"><span class="line"><span class="kept"></span><span class="meta">${n}${unit ? `<span class="unit">${unit}</span>` : ""}</span></span><span class="line">${ago}<span class="model"></span></span></span>`;
    };
    // one row of the list, appended: a folder or an image; offline, an image not kept here and a folder are greyed and open nothing
    /** @type {(f: DialogFile, o: { kept: Set<string>, opened: Record<string, number | undefined>, off: boolean }) => void} */
    const row = (f, { kept, opened, off }) => {
      const b = document.createElement("button"); b.type = "button"; b.className = "item" + (f.folder ? " folder" : "");
      b.setAttribute("aria-selected", "false");
      // an index row's tags, whether it is hidden among them, and its description under its name (req/shell/load/study-images)
      const tags = (f.hidden ? '<span class="tag-chip hidden-mark" data-help="Hidden from viewers and taggers by the study\'s hiding rules">hidden</span>' : "")
        + (f.tags || []).map((t) => `<span class="tag-chip">${esc(t)}</span>`).join("");
      b.innerHTML = card({ name: f.name, desc: f.description, tags, size: f.size, ago: f.folder ? "" : agoTag(opened[f.id], true) });
      if (!f.folder) { b.dataset.id = f.id; markOffline(/** @type {Element} */ (b.querySelector(".kept")), "image", kept.has(f.id)); }
      if (off && (f.folder || !kept.has(f.id))) {
        b.disabled = true; b.dataset.help = f.folder ? "A folder is listed only with the internet." : "Not kept on this device: it needs the internet.";
      }
      b.onclick = () => choose(f, b);
      b.ondblclick = () => enter(f);
      b.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); enter(f); } };
      const list = $("#remote-list");
      list.append(b);
      if (!f.folder) thumbs.watch(/** @type {HTMLElement} */ (b.querySelector(".pic")), f, list.childElementCount - 1);
    };
    // the chips over the list, one per tag the images carry, a click turning one on or off and filtering the listing
    /** @param {TaggedImage[]} images */
    const drawChips = (images) => {
      const all = chipTags(images);
      for (const t of [...chipsOn]) if (!all.includes(t)) chipsOn.delete(t);
      chipList.set(all.map((t) => ({ key: t, on: chipsOn.has(t) })));
    };
    // the study index's images (req/shell/load/study-images), less those its rules hide, through the chips on, in groups by the
    // multi-value tag the study names or in one flat list; each folder's previews file read once one of its images scrolls into view
    let /** @type {IntersectionObserver | null} */ groupsSeen = null;
    const unfolded = new Set();
    const showIndex = work.counting("the images dialog's listing", async (/** @type {KeptIndex} */ ix, /** @type {boolean} */ off) => {
      clear();
      const asked = listing, kept = await keptIds();
      if (asked !== listing) return;
      thumbs.reset();
      const hide = ix.hide || [];
      const all = ix.images.map((im) => ({ ...im, hidden: isHidden(im.tags || [], hide) })).filter((im) => !im.hidden);
      const groups = groupsOf(all, ix.group);
      // a folder's previews read once one of its images is in view
      const /** @type {Map<string, Promise<Previews | null>>} */ covers = new Map(), /** @type {Map<string, (value?: unknown) => void>} */ starts = new Map(), /** @type {Map<Element, string>} */ dirOf = new Map();
      /** @param {string} dir */
      const coverOf = (dir) => {
        if (!covers.has(dir)) covers.set(dir, new Promise((ok) => starts.set(dir, ok)).then(async () => {
          const at = { id: dir }, file = off ? undefined : await place.previewsOf(dir);
          return remote.previews(at, file);
        }).catch(() => null));
        return covers.get(dir);
      };
      groupsSeen = new IntersectionObserver((seen) => { for (const e of seen) if (e.isIntersecting) { starts.get(/** @type {string} */ (dirOf.get(e.target)))?.(); /** @type {IntersectionObserver} */ (groupsSeen).unobserve(e.target); } }, { root: $("#remote-list") });
      thumbs.cover((f) => coverOf(/** @type {string} */ (f.dir)));
      const opened = Object.fromEntries(recentHere(/** @type {Recent[]} */ (readJSON(RECENT, []))).map((r) => [r.id, r.at])), /** @type {DialogFile[]} */ items = [], /** @type {DrawnGroup[]} */ drawn = [];
      // every image listed once, each group under its head; the chips then hide what they filter out
      for (const g of groups) {
        let /** @type {HTMLButtonElement | null} */ head = null;
        if (!g.flat) {
          head = Object.assign(document.createElement("button"), { type: "button", className: "group" });
          head.innerHTML = `<svg class="chev" viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M6 3.5 10.5 8 6 12.5"/></svg><span class="group-name">${esc(g.label)}</span><span class="group-count"></span>`;
          // a group folded until its head is clicked, and as it was left while the page lives
          head.onclick = () => { if (/** @type {HTMLButtonElement} */ (head).getAttribute("aria-expanded") !== "true") unfolded.add(g.label); else unfolded.delete(g.label); /** @type {() => void} */ (refilter)(); };
          $("#remote-list").append(head);
        }
        const /** @type {ListedRow[]} */ rows = [];
        for (const im of g.items) {
          const f = { id: im.id, name: im.name, folder: false, size: im.size, sha: im.sha, created: null, dir: im.folder, path: im.path,
            tags: im.tags || [], description: im.description || "", hidden: im.hidden };
          coverOf(f.dir);
          row(f, { kept, opened, off }); items.push(f);
          const el = /** @type {HTMLElement} */ ($("#remote-list").lastElementChild);
          dirOf.set(el, f.dir); groupsSeen.observe(el); rows.push({ el, f });
        }
        drawn.push({ g, head, rows });
      }
      const marking = off ? null : markTruth(items, asked);
      // the listing through the chips on, in place (req/shell/kept-lists): a group none of whose images passes is hidden, a
      // lone group open, a flat list has no head; an image chosen that no longer passes is chosen no more
      refilter = () => {
        drawChips(all);
        const on = [...chipsOn];
        const live = drawn.map((d) => ({ ...d, pass: new Set(d.rows.filter((r) => passes(r.f.tags, on))) }));
        const lone = live.filter((x) => x.pass.size).length === 1;
        for (const { g, head, rows, pass } of live) {
          const open = g.flat || lone || unfolded.has(g.label);
          if (head) {
            head.hidden = !pass.size; /** @type {HTMLElement} */ (head.querySelector(".group-count")).textContent = `(${pass.size})`;
            head.setAttribute("aria-expanded", String(open));
          }
          for (const r of rows) r.el.hidden = !(pass.has(r) && open);
        }
        msg(all.length ? (live.some((x) => x.pass.size) ? "" : "No image carries these tags.") : "No images in the study's index.");
        if (chosen && !passes(chosen.tags || [], on)) choose(null);
        thumbs.later();
      };
      refilter();
      await marking;
    });
    // each image's model, as its folder's search finds it, by the image's id: one batch request of a search per folder (an
    // image's own, else the folder listed), of at most NAMES models' names each; null where the store did not answer
    const NAMES = 40;
    /** @type {(items: DialogFile[], folder: string | null) => Promise<Map<string, FoundModel> | null>} */
    const modelsOf = async (items, folder) => {
      const byDir = /** @type {Map<string, DialogFile[]>} */ (new Map());
      for (const f of items) { const dir = f.dir || folder; if (!f.folder && dir) byDir.set(dir, [...(byDir.get(dir) || []), f]); }
      const asks = [...byDir].flatMap(([dir, fs]) => Array.from({ length: Math.ceil(fs.length / NAMES) }, (_, k) => ({ dir, fs: fs.slice(k * NAMES, (k + 1) * NAMES) })));
      if (!asks.length) return null;
      try {
        const answers = await remote.batched(asks.map((a) => `files?${remote.namedQuery(a.dir, a.fs.map((f) => modelName(f.name)))}`)), out = new Map();
        asks.forEach((a, k) => {
          const answer = answers[k];
          if (answer?.status !== 200) return;
          const found = new Map(remote.namedEntries(answer.body?.files ?? [], a.fs.map((f) => modelName(f.name))).filter((e) => !e.folder).map((e) => [e.name, e]));
          for (const f of a.fs) { const e = found.get(modelName(f.name)); if (e) out.set(f.id, { modified: e.modified, by: e.by }); }
        });
        return out;
      } catch (e) { console.warn("models not listed:", e); return null; }
    };
    const CUBE = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.5 14 5v6L8 14.5 2 11V5z"/><path d="M2 5l6 3.5L14 5M8 8.5v6"/></svg>';
    const LOCKED_CUBE = '<svg viewBox="0 0 18 18" aria-hidden="true"><path d="M7 1.5 12.5 4.7v5.6"/><path d="M7 1.5 1.5 4.7v6.6L7 14.5"/><path d="M1.5 4.7 7 8l5.5-3.3M7 8v6.5"/>'
      + '<rect x="10" y="11.5" width="7" height="5.5" rx="1" class="fill"/><path d="M11.5 11.5V10a2 2 0 0 1 4 0v1.5"/></svg>';
    // each image's model and its lock as one icon, its tooltip saying who last edited it and when, and a row whose ground
    // truth is wanted marked to draw the eye (req/shell/drive/dialog)
    /** @type {(items: DialogFile[], asked: number, folder?: string | null) => Promise<void>} */
    const markTruth = async (items, asked, folder = null) => {
      let /** @type {Map<string, { needed: boolean }>} */ map, /** @type {Marks} */ marks, /** @type {Map<string, FoundModel> | null} */ models;
      try { [map, marks, models] = await Promise.all([truth.status(), truth.marks(), modelsOf(items, folder)]); } catch (e) { console.warn("extractions not read:", e); return; }
      if (asked !== listing) return;
      for (const f of items) {
        const b = /** @type {HTMLElement | null} */ ($("#remote-list").querySelector(`.item[data-id="${f.id}"]`));
        if (!b || f.folder || !f.sha) continue;
        const g = standing(map, marks, f.name, f.sha), found = models?.get(f.id), icon = /** @type {HTMLElement} */ (b.querySelector(".model"));
        if (g?.needed) { b.classList.add("wanted", "shine"); /** @type {HTMLElement} */ (b.querySelector(".strip")).textContent = "Wanted"; }
        if (!found && !g?.locked && !g?.saved) continue;
        const when = found?.modified ? agoWords(Date.parse(found.modified)) : "";
        const edited = found && (found.by || when) ? `Last edited${found.by ? ` by ${found.by}` : ""}${found.by && when ? "," : ""}${when ? ` ${when}` : ""}` : "";
        icon.innerHTML = g?.locked ? LOCKED_CUBE : CUBE;
        Object.assign(icon.dataset, { state: g?.locked ? "locked" : "model", help: [g?.locked ? "Its model is locked by the study's owner" : "It has a model", edited].filter(Boolean).join("\n") });
        icon.setAttribute("role", "img"); icon.setAttribute("aria-label", g?.locked ? "Locked model" : "Model");
      }
    };
    // what a study's own browser draws and opens through: a folder's rows as the store listed them (at, the folder, whose previews
    // file sits beside its images), the message line, the list emptied, an image opened by its id (name and path where known,
    // sha as the listing gave it), the images kept here, the store's wait, whether the page is offline and someone signed in, and
    // the link last pasted, which follows a signed-in user (req/viewer/image-browser)
    Object.assign(imageBrowser, {
      list: work.counting("the images dialog's listing", async (/** @type {{ id: string, name: string }} */ at, /** @type {(ListedFile & { path?: string[] })[]} */ all) => {
        clear();
        const asked = listing, off = shell.offlineCopy.offline(), kept = await keptIds();
        if (asked !== listing) return;
        thumbs.reset();
        const beside = all.find((f) => !f.folder && isPreviews(f.name)), items = all.filter((f) => f.folder || !keptByPage(f.name));
        const opened = Object.fromEntries(recentHere(/** @type {Recent[]} */ (readJSON(RECENT, []))).map((r) => [r.id, r.at]));
        thumbs.cover(beside ? remote.previews(at, beside).catch(() => null) : null);
        msg(items.length ? "" : "No images here.");
        for (const f of items) row(f, { kept, opened, off });
        if (!off) await markTruth(items, asked, at.id);
      }),
      msg, clear,
      open: /**
       * @param {string} id
       * @param {{ name?: string, path?: string[], sha?: string | null }} [o]
       */ (id, { name, path = [], sha } = {}) => take(id, name, path, sha),
      kept: () => showKept(),
      throttled, throttle,
      // the kinds of file the study opens (its files.accept)
      accept: () => shell.manifest.files.accept,
      offline: () => shell.offlineCopy.offline(),
      signedIn: () => signIn.signedIn(),
      lastLink: () => readJSON(REMOTE_LINK, ""),
      keepLink: (/** @type {string} */ link) => writeJSON(REMOTE_LINK, link),
    });
    // each image's thumbnail: the one saved when it was last opened here, else the study's ready-made one,
    // fetched for the rows in view and the next AHEAD, in order, as the user scrolls; never read from the remote store,
    // which refuses a burst of reads and then the image itself. One fetched stays for the page's life. Progress
    // shows beside the checkbox and in the status bar.
    const thumbs = (() => {
      const made = new Map(), AT_ONCE = 4, AHEAD = 10;
      // rows: the listing's image rows that await a ready-made thumbnail, in the list's order, each {at, row, f, asked,
      // done}, at its place in the list; epoch: which listing they belong to; dir: the study on show's ready-made thumbnails;
      // asked, done and bytes count the thumbnails, which the note beside the checkbox reports
      let ctl = new AbortController(), running = 0, /** @type {ThumbRow[]} */ rows = [], epoch = 0, /** @type {Promise<Set<string>> | null | undefined} */ ready, frame = 0, asked = 0, done = 0, bytes = 0, /** @type {string | null} */ dir = null;
      /** @type {(pic: Element, url: string, own?: boolean) => void} */
      const put = (pic, url, own) => {
        const i = new Image(); i.alt = "";
        if (own) i.addEventListener("load", () => URL.revokeObjectURL(url), { once: true }), i.addEventListener("error", () => URL.revokeObjectURL(url), { once: true });
        i.src = url; pic.replaceChildren(i);
      };
      const tell = () => {
        const t = asked ? `${done} of ${asked} · ${sizeText(bytes)}` : "";
        shell.loading = running && t ? "Thumbnails " + t : ""; say();
      };
      // the rows from the first in view to AHEAD past the last, that no fetch has been started for
      const wanted = () => {
        const list = $("#remote-list"), items = /** @type {HTMLElement[]} */ ([...list.children]).filter((e) => !e.hidden);
        if (!/** @type {HTMLDialogElement} */ ($("#remote-dlg")).open || readJSON(THUMBS, "on") === "off" || throttled() || !items.length) return [];
        const box = list.getBoundingClientRect();
        let first = 0, last = items.length - 1;
        for (let hi = last; first < hi; ) { const m = (first + hi) >> 1; if (items[m].getBoundingClientRect().bottom > box.top) hi = m; else first = m + 1; }
        for (last = first; last + 1 < items.length && items[last + 1].getBoundingClientRect().top < box.bottom; ) last++;
        const near = new Set(items.slice(first, last + AHEAD + 1));
        return rows.filter((r) => !r.asked && near.has(r.row));
      };
      const next = () => {
        frame = 0;
        for (const want = wanted(); running < AT_ONCE && want.length; ) {
          const r = /** @type {ThumbRow} */ (want.shift()), signal = ctl.signal;
          r.asked = true; running++; asked++;
          job(r, signal).catch((e) => { if (e.throttled) throttle(); })
            .finally(() => { if (signal.aborted) return; r.done = true; running--; done++; tell(); next(); });
        }
        tell();
      };
      /** @type {(r: ThumbRow, signal: AbortSignal) => Promise<void>} */
      const job = async (r, signal) => {
        const res = await fetch(`${dir}${r.f.id}.jpg`, { signal }), b = res.ok ? await res.blob() : null;
        if (b && !signal.aborted) { bytes += b.size; made.set(r.f.id, URL.createObjectURL(b)); put(/** @type {Element} */ (r.row.querySelector(".pic")), /** @type {string} */ (made.get(r.f.id))); }
      };
      const later = () => { frame = frame || requestAnimationFrame(next); };
      // fetches in flight are dropped, and their rows fetched again when next wanted
      const stop = () => {
        ctl.abort(); ctl = new AbortController(); running = asked = done = bytes = 0;
        for (const r of rows) if (!r.done) r.asked = false;
        tell();
      };
      const reset = () => {
        stop(); rows = []; epoch++; covered = Promise.resolve(null);
        const own = remote.study(shell.manifest).thumbs ? shell.base + remote.study(shell.manifest).thumbs : null;
        if (own !== dir) { dir = own; ready = null; }
        ready = ready || (dir ? fetch(dir + "index.json").then((r) => r.json()).then((ids) => new Set(ids)).catch(() => new Set()) : Promise.resolve(new Set()));
      };
      // the folder's previews file, once read, or for a list of several folders the image's folder's, by a function of
      // the image; an image it covers is shown from it with no read of its own
      let /** @type {Cover} */ covered = Promise.resolve(null);
      /** @param {Cover | null} p */
      const cover = (p) => { covered = p || Promise.resolve(null); };
      /** @type {(pic: HTMLElement, e: PreviewEntry, pv: Previews) => Promise<void>} */
      const fromPreviews = async (pic, e, pv) => {
        const row = /** @type {HTMLElement} */ (pic.closest(".item"));
        put(pic, await pv.picture(e));
        if (e.kind === "stack") turning(row, pic, pv.volume(e));
      };
      /** @type {(pic: HTMLElement, f: DialogFile, at: number) => Promise<void>} */
      const watch = async (pic, f, at) => {
        const of = epoch, pv = await (typeof covered === "function" ? covered(f) : covered), e = pv?.entry(f.name, f.sha);
        if (of !== epoch) return;
        if (e) return fromPreviews(pic, e, /** @type {Previews} */ (pv));
        const saved = made.get(f.id) ? "" : await thumbUrl(f.id);
        if (of !== epoch) { if (saved) URL.revokeObjectURL(saved); return; }
        const url = made.get(f.id) || saved || f.preview;
        if (url) put(pic, url, !!saved);
        const thumb = !url && (await /** @type {Promise<Set<string>>} */ (ready)).has(f.id);
        if (of !== epoch || !thumb) return;
        rows.push({ at, row: /** @type {HTMLElement} */ (pic.closest(".item")), f, asked: false, done: false }); later();
      };
      $("#remote-list").addEventListener("scroll", later, { passive: true });
      $("#remote-dlg").addEventListener("close", stop);
      return { reset, watch, stop, later, cover };
    })();
    $("#remote-open").onclick = () => chosen && enter(chosen);
    if (!remote.ready) {
      const d = /** @type {HTMLButtonElement} */ ($("#load-remote"));
      d.disabled = true; d.dataset.help = remote.words.unready;
    }
    // the study index read afresh and kept for working offline; offline, the one kept; with none, the images kept here
    const open = work.counting("the images dialog's listing", async () => {
      if (browser()) return /** @type {Required<PartHooks["image-browser"]>} */ (browser()).browserOpened();
      const off = shell.offlineCopy.offline(), top = place.root();
      if (!top) { clear(); return msg(`This study names no ${remote.label} folder.`); }
      let /** @type {KeptIndex | null} */ ix = /** @type {KeptIndexes} */ (readJSON(STUDY_INDEX))[top]?.index || null;
      if (!off) {
        try {
          ix = await place.index({ fresh: true });
          const rest = Object.entries(/** @type {KeptIndexes} */ (readJSON(STUDY_INDEX))).filter(([k]) => k !== top).sort((a, b) => b[1].at - a[1].at).slice(0, KEEP_INDEXES - 1);
          // the folders and images alone: who built it stays in the store
          writeJSON(STUDY_INDEX, Object.fromEntries(ix ? [[top, { at: Date.now(), index: { folders: ix.folders, images: ix.images, group: ix.group ?? null, hide: ix.hide ?? [] }, signedIn: signIn.signedIn() }], ...rest] : rest));
        } catch (e) { if (/** @type {StoreError | undefined} */ (e)?.throttled) return throttle(); if (!/** @type {StoreError | undefined} */ (e)?.noAccess) console.warn("the study index was not read:", e); }
      }
      if (ix) return showIndex(ix, off);
      if (off) return showKept();
      clear(); msg("This study has no image index yet: a study owner builds it in Study Setup.");
    });
    waitEnded = () => { if (/** @type {HTMLDialogElement} */ ($("#remote-dlg")).open) open(); };
    remoteOpened = () => { if (!throttled() || shell.offlineCopy.offline()) open(); };
    // the open dialog follows the network: listed again from what is kept here, or read afresh once it is back
    addEventListener(CONNECTION, (e) => {
      if (!/** @type {HTMLDialogElement} */ ($("#remote-dlg")).open) return;
      if (browser()) return /** @type {PartHooks["image-browser"]} */ (browser()).browserOnline?.(e.detail.online);
      open();
    });
    holdRemote();
  }
  return { throttle, throttled, openRemote, openRecent: (/** @type {[r: Recent]} */ ...a) => openRecent(...a), openStored: (/** @type {[id: string, path?: string[], name?: string]} */ ...a) => openStored(...a), remoteLeft: (/** @type {[]} */ ...a) => remoteLeft(...a), remoteDialog, imageBrowser };
}
