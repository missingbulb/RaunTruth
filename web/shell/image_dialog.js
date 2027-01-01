// The Open Image dialog (req/shell/drive/dialog, req/shell/load/study-images): the study index's images by their tags, in one
// flat list by name, filtered by chips; each row a card of its thumbnail, tags, model and size; the index as last
// read and the images kept here, offline; and the wait once the store throttles the site's downloads (req/shell/drive/throttle).
// A study bringing its own image browser, in a frame of its own (req/shell/study/sandbox/image-browser), shows that above
// the rows the dialog draws for it: what it lists and opens is asked of ownBrowser. It needs of the shell the study on show and its place in the store, the settings'
// storage, what opens an image's bytes, the recent images and the viewer.
"use strict";
import { every } from "../base/pacing.js";
import { work } from "../base/pending.js";
import { asLoaded } from "../base/as_loaded.js";
import { keptChildren } from "../base/kept_children.js";
import { markOffline } from "./offline_mark.js";
import { holdOwns, CONNECTION } from "../base/connection.js";
import { isVsi } from "../formats/vsi.js";
import { IMAGES, IMAGE_PATH, IMAGE_NAME, IMAGE_STUDY, IMAGE_STORE, keptSize } from "../storage/kept_images.js";
import { isPreviews } from "../storage/previews.js";
import { hiddenImage, byName, chipTags, passes } from "../formats/tags.js";
import { keptByPage } from "../formats/accepts.js";
import { REMOTE_LINK } from "../base/follows.js";
import { modelName } from "../formats/image_names.js";
import { imageCards } from "./image_cards.js";
import { marksOf } from "../models/truth_folders.js";
import { lockedFile } from "../models/lock.js";
import { addTips } from "../base/tips.js";
import { redraw } from "../base/redrawn.js";
import { systems } from "../storage/systems.js";
import { linkRefused } from "./support_request.js";

/** @import { IndexFolder, IndexImage, Marks, studyPlace } from "../storage/study_root.js" */
/** @import { ListedFile, StoreError } from "../storage/store_contract.js" */
/** @import { StoreImage } from "../storage/storage.js" */
/** @import { BrowserOpened } from "../study/study_contract.js" */
/** @import { StudyStore } from "../storage/study_store.js" */
/** @import { Previews, PreviewEntry } from "../storage/previews.js" */
/** @import { TaggedImage } from "../formats/tags.js" */
/** @import { CardFile } from "./image_cards.js" */
/** @import { ImageSource, Json, StudyManifest } from "../study/study_contract.js" */
/** @import { imageKeeping } from "./image_keeping.js" */
/** @import { loadBox, Recent } from "../study/image/load_box.js" */

// {study root id: {at, index}}: each study's index as the dialog last read it, for working offline (req/shell/load/study-images)
export const STUDY_INDEX = "rauntruth-study-index";
/**
 * @typedef {{ folders: IndexFolder[], images: IndexImage[], hide: string[] }} KeptIndex
 * @typedef {Record<string, { at: number, index: KeptIndex, signedIn: boolean, areas?: Record<string, { damaged: [x: number, y: number][][], interest: [x: number, y: number][][] }> }>} KeptIndexes
 */

// an image's standing in the study: ground truth wanted, its model saved from here, its model locked
/** @typedef {{ needed: boolean | null, locked: boolean, saved: boolean }} Standing */
// an image's standing from the study's models (TruthReader's status and marks) and the SHA-256s of the models saved from here; null for none
/** @type {(map: Map<string, { needed: boolean }>, marks: Marks, id: string, sha: string, saved: Set<string>) => Standing | null} */
export function standingOf(map, marks, id, sha, saved) {
  const g = { needed: map.get(id)?.needed || null, locked: !!lockedFile(marksOf(marks, sha)), saved: saved.has(sha) };
  return g.needed || g.saved || g.locked ? g : null;
}
// what the study's models are read through (truth_reader.js): by file id, whether ground truth is wanted; the study file's marks
/** @typedef {{ status(): Promise<Map<string, { needed: boolean }>>, marks(): Promise<Marks> }} TruthReader */
// a row of the dialog's list: an image or a folder
/**
 * @typedef {{ id: string, name: string, folder?: boolean, size?: number | null, sha?: string | null, path?: string[], kept?: boolean,
 *   study?: string | null, created?: Date | null, dir?: string, tags?: string[], description?: string, hidden?: boolean, preview?: string | null }} DialogFile
 */
/** @typedef {DialogFile & { size: number, path: string[], kept: true }} KeptRow */
/** @typedef {{ key: string, on: boolean }} Chip */
/** @typedef {DialogFile & CardFile} DialogCard */
// a row awaiting its ready-made thumbnail
/** @typedef {{ at: number, row: HTMLElement, f: DialogFile, asked: boolean, done: boolean }} ThumbRow */
// an image's model as its folder's search found it: when it last changed and who changed it, where the store says
/** @typedef {{ modified: string | null, by: string | null }} FoundModel */
// the previews a row is shown from: one file's, or each image's folder's
/** @typedef {Promise<Previews | null> | ((f: DialogFile) => Promise<Previews | null> | undefined)} Cover */
// what the dialog needs of the shell; opens: whether an image chosen opens, false where the dialog only shows what a member is
// shown (req/setup/images-models/as-members), which has no Open button and never calls what opens an image
/**
 * @typedef {ReturnType<typeof imageKeeping>} Keeping
 * @typedef {ReturnType<typeof loadBox>} LoadBox
 * @typedef {{
 *   $: import("./page.js").Query,
 *   readJSON: <T = Json>(key: string, fallback?: T) => Json | T,
 *   writeJSON: (key: string, value: unknown) => void,
 *   remember: LoadBox["remember"],
 *   picture: Keeping["picture"],
 *   tip: (id: string, anchor: HTMLElement, text: string) => void,
 *   openBytes: (name: string, bytes: ArrayBuffer, source: ImageSource) => unknown,
 *   busy: (on: boolean, text?: string, look?: "scan" | null | false) => void,
 *   idOf: Keeping["idOf"],
 *   sizeText: (n: number) => string,
 *   thumbUrl: Keeping["thumbUrl"],
 *   keptIds: Keeping["keptIds"],
 *   recentHere: LoadBox["recentHere"],
 *   RECENT: string,
 *   place: Pick<ReturnType<typeof studyPlace>, "index" | "previewsOf" | "root">,
 *   agoTag: LoadBox["agoTag"],
 *   agoWords: LoadBox["agoWords"],
 *   truth: TruthReader,
 *   standing: (map: Map<string, { needed: boolean }>, marks: Marks, id: string, sha: string) => Standing | null,
 *   remote: StudyStore,
 *   storeUser: Pick<ReturnType<typeof import("./store_sign_in.js").storeSignIn>, "user" | "lacking" | "ready">,
 *   say: () => void,
 *   turning: Keeping["turning"],
 *   manifest: StudyManifest,
 *   offlineCopy: { offline(): boolean },
 *   loading: string,
 *   base: string,
 *   study: Partial<BrowserHooks> | null,
 *   studyIn: Promise<unknown>,
 *   opens: boolean,
 * }} DialogShell
 */

/**
 * What the dialog calls of a study's own browser
 * @typedef {{ browserOpened: (folder?: { id: string, name?: string }) => Promise<unknown> | void, browserOnline: (online: boolean) => void, browserHeld: (on: boolean) => void }} BrowserHooks
 */
/**
 * What the dialog does for a study's own browser, what it is told when it opens among it
 * @typedef {object} OwnBrowser
 * @property {(folder: { id: string, name?: string } | undefined, held: boolean) => BrowserOpened} opening
 * @property {(text: string) => Promise<object>} link
 * @property {(trail: string[]) => Promise<object | null>} show  null for a folder the study was not handed
 * @property {(ref: string) => Promise<object | null>} up  null for the same
 * @property {() => void} kept  the images kept here listed
 * @property {() => void} left  the study gone
 */

/** @param {DialogShell} shell */
export function imageDialog(shell) {
  const { $, remote, readJSON, writeJSON, remember, picture, tip, openBytes, busy, idOf, sizeText,
    thumbUrl, keptIds, recentHere, RECENT, place, agoTag, agoWords, truth, standing, storeUser, say, turning } = shell;
  // the study's own image browser, or null
  const browser = () => (shell.study?.browserOpened ? shell.study : null);
  let remoteOpened = () => {}, remoteLeft = () => {};
  // the dialog, where it is open, listed again
  const reopenRemote = () => { if (/** @type {HTMLDialogElement} */ ($("#remote-dlg")).open) remoteOpened(); };
  function openRemote() {
    const dlg = /** @type {HTMLDialogElement} */ ($("#remote-dlg"));
    dlg.showModal();
    // a study still coming in may bring its own browser: what the dialog lists is chosen once it is in
    work.during(shell.studyIn.catch(() => {}), "waiting for the study").then(() => {
      if (!dlg.open) return;
      dlg.classList.toggle("own-browser", !!browser());
      holdRemote();
      remoteOpened();
    });
  }

  let /** @type {(r: Recent) => unknown} */ openRecent = () => {}, /** @type {(id: string, path?: string[], name?: string) => unknown} */ openStored = () => {}, /** @type {() => unknown} */ showKept = () => {};
  const UNREACHED = "The internet cannot be reached, and this image is not kept on this device.";

  // while the store asks to wait (req/shell/drive/throttle) the dialog shows a notice and a countdown, and calls the remote store
  // for nothing. waitEnded is the dialog's, which lists again.
  let /** @type {(() => void) | 0} */ ticker = 0, waitEnded = () => {};
  function holdRemote() {
    const on = throttled(), left = Math.max(0, remote.wait.until() - Date.now()), two = (/** @type {number} */ n) => String(n).padStart(2, "0");
    $("#remote-throttle").hidden = !on; $("#remote-dlg").classList.toggle("throttled", on);
    if (on) /** @type {HTMLButtonElement} */ ($("#remote-open")).disabled = true;
    browser()?.browserHeld?.(on);
    $("#remote-clock").textContent = `${two(Math.floor(left / 60000))}:${two(Math.floor(left / 1000) % 60)}`;
    if (on && !ticker) ticker = every(1000, holdRemote, { whenHidden: true });
    if (!on && ticker) {
      ticker(); ticker = 0;
      try { localStorage.removeItem(remote.wait.key); } catch { /* nothing kept */ }
      waitEnded();
    }
  }
  const throttled = () => remote.wait.on();
  function throttle() { remote.wait.begin(); holdRemote(); }

  // what the dialog does for a study's own image browser
  const ownBrowser = /** @type {OwnBrowser} */ ({});

  function remoteDialog() {
    $("#remote-title").textContent = "Open Image";
    $("#remote-throttle-say").textContent = remote.words.throttled;
    $("#remote-open").hidden = !shell.opens;
    /** @type {(said: string | (string | Node)[], err?: boolean) => void} */
    const msg = (said, err) => { const m = $("#remote-msg"); redraw(m, ...[said].flat()); m.dataset.help = m.textContent; m.classList.toggle("err", !!err); };
    let /** @type {DialogFile | null} */ chosen = null, listing = 0;
    // the chips on, by tag, while the page lives in the study (req/shell/load/study-images)
    const /** @type {Set<string>} */ chipsOn = new Set();
    // the listing made last filtered again through the chips on, in place: null while none is listed
    let /** @type {(() => void) | null} */ refilter = null;
    // the images the store said are gone while the study is on show, listed no more
    const /** @type {Set<string>} */ gone = new Set();
    // a chip kept from one filtering to the next, so the one clicked keeps the keyboard (req/shell/kept-lists)
    /** @type {(chip: Chip) => HTMLButtonElement} */
    const makeChip = ({ key: t, on }) => {
      const c = Object.assign(document.createElement("button"), { type: "button", className: "chip tag-chip", textContent: t });
      c.setAttribute("aria-pressed", String(on));
      c.onclick = () => { if (chipsOn.has(t)) chipsOn.delete(t); else chipsOn.add(t); refilter?.(); };
      return c;
    };
    const chipList = keptChildren($("#remote-chips"), makeChip, { refresh: (c, it) => c.setAttribute("aria-pressed", String(it.on)) });
    // the list's cards (req/shell/image-cards): a click chooses one, a double-click or Enter opens it
    const cards = imageCards($("#remote-list"), {
      onChoose: (f, el) => choose(/** @type {DialogCard} */ (f), el),
      onEnter: (f) => enter(/** @type {DialogCard} */ (f)),
    });
    // what listing changes in the dialog, as the page loaded; its choices (thumbnails, auto-save) are the user's and stay
    const asStarted = asLoaded(["#remote-chips", "#remote-list", "#remote-msg", "#remote-open"].map((s) => $(s)), holdOwns);
    // the study leaving: what the dialog was listing goes with it
    remoteLeft = () => {
      groupsSeen?.disconnect(); thumbs.stop(); chosen = null; listing++; chipsOn.clear(); gone.clear(); refilter = null; chipList.set([]); asStarted();
      ownBrowser.left(); $("#remote-dlg").classList.remove("own-browser");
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
      let /** @type {string | undefined} */ what;
      // the open given up: the dialog back and why said
      /** @param {string} [why] @returns {StoreImage | null} */
      const failed = (why) => {
        busy(false); if (!/** @type {HTMLDialogElement} */ ($("#remote-dlg")).open) /** @type {HTMLDialogElement} */ ($("#remote-dlg")).showModal();
        if (why === undefined) { msg(""); holdRemote(); } else msg(why, true);
        return null;
      };
      try {
        // the copy kept here where the storage layer finds it current, else downloaded (req/shell/drive/kept-images)
        const f = await remote.image(id, name, { sha, trusted: recent, path, onStart: (n) => {
          what = n; /** @type {HTMLDialogElement} */ ($("#remote-dlg")).close(); msg(""); busy(true, `Downloading ${n}…`);
        }, onChunk: (_, got, total) => {
          $("#busy-text").textContent = `Downloading ${what} · ${mb(got)}${total ? " of " + mb(total) : ""} MB`;
        } }).settle("images.open", {
          ok: ({ value }) => value,
          // gone from the store: its row goes from the list
          missing: () => { gone.add(id); if (refilter) refilter(); else cards.filter((c) => !gone.has(c.id)); if (chosen?.id === id) choose(null); return failed(`${name || "This image"} is no longer in ${remote.label}.`); },
          denied: ({ message }) => failed(message),
          // throttled, the store's wait is begun: the dialog shows it
          unknown: ({ why, message }) => failed(why === "throttled" ? undefined : why === "offline" || shell.offlineCopy.offline() ? UNREACHED : message),
        });
        if (!f) return;
        if (f.folder) { msg(""); return browser()?.browserOpened?.(f); }
        if (f.kept) {
          /** @type {HTMLDialogElement} */ ($("#remote-dlg")).close(); msg("");
          remember(id, f.name, path); picture(id, f.name, f.bytes);
          if (!recent) tip("recent-files", $("#image-pick"), "To load recent files click here");
          return openBytes(f.name, f.bytes, remote.source(id));
        }
        remember(id, f.name, path); picture(id, f.name, f.bytes);
        return openBytes(f.name, f.bytes, remote.source(id));
      } catch (err) {
        failed(/** @type {Error} */ (err).message || String(err));
      }
    });
    /** @type {(f: DialogFile | null, b?: HTMLElement) => void} */
    const choose = (f, b) => {
      chosen = f; /** @type {HTMLButtonElement} */ ($("#remote-open")).disabled = !f;
      $("#remote-list").querySelectorAll(".item").forEach((e) => e.setAttribute("aria-selected", String(e === b)));
    };
    // a row opened: an image opens, a folder the study's own browser lists
    /** @param {DialogFile} f */
    const enter = (f) => (f.folder ? browser()?.browserOpened?.(f) : !shell.opens ? undefined : f.kept ? take(f.id, f.name, /** @type {string[]} */ (f.path), undefined, true) : take(f.id, f.name, f.path || [], f.sha));
    const clear = () => { groupsSeen?.disconnect(); thumbs.stop(); listing++; refilter = null; cards.clear(); chipList.set([]); choose(null); msg(""); };
    // offline: the images of this store kept on this device, the study's own first (req/shell/offline/default)
    showKept = work.counting("the images dialog's listing", async () => {
      clear();
      const asked = listing, /** @type {KeptRow[]} */ kept = [];
      try {
        const c = await caches.open(IMAGES);
        for (const q of await c.keys()) {
          const r = /** @type {Response} */ (await c.match(q)), path = r.headers.get(IMAGE_PATH);
          if (remote.keeping({ kind: r.headers.get(IMAGE_STORE) ?? undefined }).kind !== remote.kind) continue;
          kept.push({ id: idOf(q.url), name: decodeURIComponent(r.headers.get(IMAGE_NAME) || ""),
            path: path ? JSON.parse(decodeURIComponent(path)) : [], study: r.headers.get(IMAGE_STUDY), size: await keptSize(r), kept: true });
        }
      } catch (e) { console.warn("cannot read the images kept here:", e); }
      if (asked !== listing) return;
      kept.sort((a, b) => Number(b.study === shell.manifest.id) - Number(a.study === shell.manifest.id) || a.name.localeCompare(b.name));
      msg(kept.length ? "You are offline: the images kept on this device" : "No image is kept here: Make Available Offline, in Manage storage, keeps a study's.");
      cards.set([{ key: "", label: "", flat: true, items: kept }]);
      for (const f of kept) markOffline(/** @type {Element} */ (cards.card(f.id)?.querySelector(".kept")), "image", true);
      for (const f of kept) {
        const pic = await thumbUrl(f.id), at = cards.pic(f.id);
        if (pic && at) at.append(Object.assign(new Image(), { alt: "", src: pic, onload: () => URL.revokeObjectURL(pic), onerror: () => URL.revokeObjectURL(pic) }));
        else if (pic) URL.revokeObjectURL(pic);
      }
    });
    openRecent = (r) => take(r.id, r.name, r.path || [], undefined, true);
    // an image of the store by its id, as a link to it opens it (req/setup/image): path, its folders under the study's root
    openStored = (id, path, name = "") => take(id, name, path || [], undefined, false);
    // the studies whose index is kept on this device, the latest read first
    const KEEP_INDEXES = 5;
    // a row of the list as its card: a folder or an image, an index row's tags, whether it is hidden among them, and its
    // description under its name (req/shell/load/study-images); offline, an image not kept here and a folder are greyed and open nothing
    /** @type {(f: DialogFile, o: { kept: Set<string>, opened: Record<string, number | undefined>, off: boolean }) => DialogCard} */
    const cardOf = (f, { kept, opened, off }) => {
      const greyed = off && (f.folder || !kept.has(f.id));
      return { ...f, marks: f.hidden ? [{ text: "hidden", className: "hidden-mark", help: "Hidden from viewers and taggers by the study's hiding rules" }] : [],
        ago: f.folder ? null : agoTag(opened[f.id], true), disabled: greyed,
        help: greyed ? (f.folder ? "A folder is listed only with the internet." : "Not kept on this device: it needs the internet.") : undefined };
    };
    // the cards drawn: each image's kept mark, and its thumbnail watched for, by its place in the list
    /** @type {(groups: { key: string, label: string, flat: boolean, items: DialogCard[] }[], kept: Set<string>) => void} */
    const draw = (groups, kept) => {
      cards.set(groups);
      let at = 0;
      for (const g of groups) {
        if (!g.flat) at++;
        for (const f of g.items) {
          const el = /** @type {HTMLElement} */ (cards.card(f.id));
          if (!f.folder) { markOffline(/** @type {Element} */ (el.querySelector(".kept")), "image", kept.has(f.id)); thumbs.watch(/** @type {HTMLElement} */ (cards.pic(f.id)), f, at); }
          at++;
        }
      }
    };
    // the chips over the list, one per tag the images carry, a click turning one on or off and filtering the listing
    /** @param {TaggedImage[]} images */
    const drawChips = (images) => {
      const all = chipTags(images);
      for (const t of [...chipsOn]) if (!all.includes(t)) chipsOn.delete(t);
      chipList.set(all.map((t) => ({ key: t, on: chipsOn.has(t) })));
    };
    // the study index's images (req/shell/load/study-images), less those its rules hide, through the chips on, in one flat list by
    // name; each folder's previews file read once one of its images scrolls into view
    let /** @type {IntersectionObserver | null} */ groupsSeen = null;
    const showIndex = work.counting("the images dialog's listing", async (/** @type {KeptIndex} */ ix, /** @type {boolean} */ off) => {
      clear();
      const asked = listing, kept = await keptIds();
      if (asked !== listing) return;
      thumbs.reset();
      const hide = ix.hide || [];
      const all = ix.images.filter((im) => !hiddenImage(im, hide));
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
      const opened = Object.fromEntries(recentHere(/** @type {Recent[]} */ (readJSON(RECENT, []))).map((r) => [r.id, r.at]));
      // every image listed once; the chips then hide what they filter out
      const items = byName(all).map((im) => cardOf({ id: im.id, name: im.name, folder: false,
        size: im.size, sha: im.sha, created: null, dir: im.folder, path: im.path, tags: im.tags || [], description: im.description || "", hidden: im.hidden }, { kept, opened, off }));
      for (const f of items) coverOf(/** @type {string} */ (f.dir));
      draw(items.length ? [{ key: "", label: "", flat: true, items }] : [], kept);
      for (const f of items) { const el = /** @type {HTMLElement} */ (cards.card(f.id)); dirOf.set(el, /** @type {string} */ (f.dir)); groupsSeen.observe(el); }
      const marking = off ? null : markTruth(items, asked);
      // the listing through the chips on, in place (req/shell/kept-lists); an image chosen that no longer passes is chosen no more
      refilter = () => {
        drawChips(all);
        const on = [...chipsOn];
        const passing = cards.filter((f) => !gone.has(f.id) && passes(f.tags || [], on));
        msg(all.length ? (passing.length ? "" : "No image carries these tags.") : "No images in the study's index.");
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
      /** @param {unknown} e */
      const unlisted = (e) => { console.warn("models not listed:", e); return null; };
      const answers = await remote.namedIn(asks.map((a) => ({ folder: a.dir, names: a.fs.map((f) => modelName(f.name)) }))).settle("images.models", {
        ok: ({ value }) => /** @type {import("../storage/store_contract.js").NamedIn["named"] | null} */ (value.named),
        missing: ({ error }) => unlisted(error),
        denied: ({ error }) => unlisted(error),
        unknown: ({ error }) => unlisted(error),
      });
      if (!answers) return null;
      const out = new Map();
      asks.forEach((a, k) => {
        const answer = answers[k];
        if (!Array.isArray(answer)) return;
        const found = new Map(answer.filter((e) => !e.folder).map((e) => [e.name, e]));
        for (const f of a.fs) { const e = found.get(modelName(f.name)); if (e) out.set(f.id, { modified: e.modified, by: e.by }); }
      });
      return out;
    };
    // each image's model and its lock as one icon, its tooltip saying who last edited it and when, and a row whose ground
    // truth is wanted marked to draw the eye (req/shell/drive/dialog)
    /** @type {(items: DialogFile[], asked: number, folder?: string | null) => Promise<void>} */
    const markTruth = async (items, asked, folder = null) => {
      let /** @type {Map<string, { needed: boolean }>} */ map, /** @type {Marks} */ marks, /** @type {Map<string, FoundModel> | null} */ models;
      try { [map, marks, models] = await Promise.all([truth.status(), truth.marks(), modelsOf(items, folder)]); } catch (e) { console.warn("extractions not read:", e); return; }
      if (asked !== listing) return;
      for (const f of items) {
        if (!cards.card(f.id) || f.folder) continue;
        const g = f.sha ? standing(map, marks, f.id, f.sha) : null, found = models?.get(f.id);
        if (g?.needed) cards.mark(f.id, { wanted: true });
        if (!found && !g?.locked && !g?.saved) continue;
        const when = found?.modified ? agoWords(Date.parse(found.modified)) : "";
        const edited = found && (found.by || when) ? `Last edited${found.by ? ` by ${found.by}` : ""}${found.by && when ? "," : ""}${when ? ` ${when}` : ""}` : "";
        cards.mark(f.id, { model: g?.locked ? "locked" : "model", help: [g?.locked ? "Its model is locked by the study's owner" : "It has a model", edited].filter(Boolean).join("\n") });
      }
    };
    // a study's own image browser (req/viewer/image-browser): the study names a folder by a ref made here, the same for a
    // folder each time, and by nothing else, so it can have listed only what the dialog handed it. A folder reached by a
    // link or by Up has no name asked of the store: "Folder" stands in until a row gives one
    const /** @type {Map<string, string>} */ refs = new Map(), /** @type {Map<string, { id: string, name: string }>} */ folders = new Map();
    // the listing asked last, one the user has moved on from by the time it arrives being dropped
    let browsing = 0;
    /** @param {string} id @param {string} [name] */
    const refOf = (id, name) => {
      let ref = refs.get(id);
      if (!ref) { refs.set(id, ref = `f${refs.size + 1}`); folders.set(ref, { id, name: name || "Folder" }); } else if (name) /** @type {{ name: string }} */ (folders.get(ref)).name = name;
      return ref;
    };
    const listFolder = work.counting("the images dialog's listing", async (/** @type {{ id: string, name: string }} */ at, /** @type {(ListedFile & { path?: string[] })[]} */ all) => {
      clear();
      const asked = listing, off = shell.offlineCopy.offline(), kept = await keptIds();
      if (asked !== listing) return;
      thumbs.reset();
      const beside = all.find((f) => !f.folder && isPreviews(f.name)), items = all.filter((f) => f.folder || !keptByPage(f.name));
      const opened = Object.fromEntries(recentHere(/** @type {Recent[]} */ (readJSON(RECENT, []))).map((r) => [r.id, r.at]));
      thumbs.cover(beside ? remote.previews(at, beside).catch(() => null) : null);
      msg(items.length ? "" : "No images here.");
      draw([{ key: "", label: "", flat: true, items: items.map((f) => cardOf(f, { kept, opened, off })) }], kept);
      if (!off) await markTruth(items, asked, at.id);
    });
    Object.assign(ownBrowser, {
      opening(/** @type {{ id: string, name?: string } | undefined} */ folder, /** @type {boolean} */ held) {
        const words = { placeholder: remote.words.placeholder, label: `A ${remote.label} link`, hint: remote.words.hint(storeUser.user.signedIn()) };
        if (folder) return { words, held, folder: { ref: refOf(folder.id, folder.name), name: folder.name || "Folder" } };
        if (shell.offlineCopy.offline()) { showKept(); return { words, held, kept: true }; }
        // the link last pasted, which follows a signed-in user, where it is of the store this was opened for
        const last = /** @type {string} */ (readJSON(REMOTE_LINK, "")), ref = remote.parse(last);
        if (ref?.kind === "folder") return { words, held, link: last, linked: refOf(ref.id) };
        clear();
        return { words, held, link: ref ? last : "" };
      },
      // the link in the box: an image's opens it, a folder's is the study's to list; kept as the last pasted where it is new
      async link(/** @type {string} */ text) {
        const ref = remote.linked(text);
        if (shell.offlineCopy.offline()) { showKept(); return { kept: true }; }
        if (!ref) { clear(); msg(linkRefused(text, remote.words.notLink, systems), true); return {}; }
        if (text !== readJSON(REMOTE_LINK, "")) writeJSON(REMOTE_LINK, text);
        if (storeUser.lacking() && !(await storeUser.ready())) { msg(remote.words.hint(false), true); return {}; }
        if (ref.kind === "file") { take(ref.id, undefined, []); return {}; }
        return { folder: { ref: refOf(ref.id), name: "Folder" } };
      },
      async show(/** @type {string[]} */ trail) {
        const path = /** @type {{ id: string, name: string }[]} */ (trail.map((ref) => folders.get(ref)));
        if (path.some((p) => !p)) return null;
        const at = path.at(-1), now = ++browsing;
        if (!at) return {};
        if (shell.offlineCopy.offline()) { showKept(); return {}; }
        clear(); msg("Reading the folder…");
        /** @param {string} message @returns {ListedFile[] | null} */
        const failed = (message) => { if (now === browsing) msg(message, true); return null; };
        // holds: listing, id, sign-in
        const all = /** @type {ListedFile[] | null} */ (await remote.list(at.id, shell.manifest.files.accept).settle("viewer.listing", {
          ok: ({ value }) => /** @type {ListedFile[] | null} */ (value), missing: ({ message }) => failed(message), denied: ({ message }) => failed(message),
          unknown: ({ why, message }) => { if (why === "throttled" && now === browsing) throttle(); return why === "throttled" ? null : failed(message); },
        }));
        if (all && now === browsing) await listFolder(at, all.map((f) => ({ ...f, path: path.slice(1).map((p) => p.name) })));
        return {};
      },
      // the folder the store says holds this one, one request
      async up(/** @type {string} */ ref) {
        const id = folders.get(ref)?.id;
        if (id === undefined) return null;
        if (shell.offlineCopy.offline()) return {};
        /** @param {string} message @returns {null} */
        const failed = (message) => { msg(message, true); return null; };
        // holds: id, sign-in
        const parent = await remote.parent(id).settle("viewer.up", {
          ok: ({ value }) => value || failed(`${remote.label} does not say which folder holds this folder.`),
          missing: ({ message }) => failed(message), denied: ({ message }) => failed(message),
          unknown: ({ why, message }) => { if (why === "throttled") { throttle(); return null; } return failed(message); },
        });
        return parent ? { folder: { ref: refOf(parent), name: "Folder" } } : {};
      },
      kept: () => { showKept(); },
      left() { refs.clear(); folders.clear(); browsing++; },
    });
    // each image's thumbnail: the one saved when it was last opened here, else the store's small picture or the study's ready-made one,
    // fetched for the rows in view and the next AHEAD, in order, as the user scrolls; never read from the store's files,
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
        // redrawn whole: one picture in place of another
        i.src = url; pic.replaceChildren(i);
      };
      const tell = () => {
        const t = asked ? `${done} of ${asked} · ${sizeText(bytes)}` : "";
        shell.loading = running && t ? "Thumbnails " + t : ""; say();
      };
      // the rows from the first in view to AHEAD past the last, that no fetch has been started for
      const wanted = () => {
        const list = $("#remote-list"), items = /** @type {HTMLElement[]} */ ([...list.children]).filter((e) => !e.hidden);
        if (!/** @type {HTMLDialogElement} */ ($("#remote-dlg")).open || throttled() || !items.length) return [];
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
          // the note counts what the page fetches itself, not what the store pictures
          const told = r.f.preview ? 0 : 1;
          r.asked = true; running++; asked += told;
          work.during(job(r, signal), "a thumbnail").catch((e) => { if (e.throttled) throttle(); })
            .finally(() => { if (signal.aborted) return; r.done = true; running--; done += told; tell(); next(); });
        }
        tell();
      };
      /** @type {(r: ThumbRow, signal: AbortSignal) => Promise<void>} */
      const job = async (r, signal) => {
        if (r.f.preview) {
          const url = await remote.picture(r.f.preview);
          if (url && !signal.aborted) put(/** @type {Element} */ (r.row.querySelector(".pic")), url);
          return;
        }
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
        ready = ready || (dir ? work.during(fetch(dir + "index.json").then((r) => r.json()), "the ready-made thumbnails listed").then((ids) => new Set(ids)).catch(() => new Set()) : Promise.resolve(new Set()));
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
        const url = made.get(f.id) || saved;
        if (url) put(pic, url, !!saved);
        const thumb = !url && (!!f.preview || (await /** @type {Promise<Set<string>>} */ (ready)).has(f.id));
        if (of !== epoch || !thumb) return;
        rows.push({ at, row: /** @type {HTMLElement} */ (pic.closest(".item")), f, asked: false, done: false }); later();
      };
      $("#remote-list").addEventListener("scroll", later, { passive: true });
      $("#remote-dlg").addEventListener("close", stop);
      return { reset, watch, stop, later, cover };
    })();
    $("#remote-open").onclick = () => chosen && enter(chosen);
    // the study index read afresh and kept for working offline; offline, the one kept; with none, the images kept here
    const open = work.counting("the images dialog's listing", async () => {
      if (browser()) return /** @type {BrowserHooks} */ (browser()).browserOpened();
      const off = shell.offlineCopy.offline(), top = place.root();
      if (!top) { clear(); return msg(`This study names no ${remote.label} folder.`); }
      let refused = false, /** @type {KeptIndex | null} */ ix = /** @type {KeptIndexes} */ (readJSON(STUDY_INDEX))[top]?.index || null;
      if (!off) {
        try {
          ix = await place.index({ fresh: true });
          const rest = Object.entries(/** @type {KeptIndexes} */ (readJSON(STUDY_INDEX))).filter(([k]) => k !== top).sort((a, b) => b[1].at - a[1].at).slice(0, KEEP_INDEXES - 1);
          // the folders and images alone: who built it stays in the store; the outlines of the images' areas last read kept
          const areas = /** @type {KeptIndexes} */ (readJSON(STUDY_INDEX))[top]?.areas;
          writeJSON(STUDY_INDEX, Object.fromEntries(ix ? [[top, { at: Date.now(), index: { folders: ix.folders, images: ix.images, hide: ix.hide ?? [] }, signedIn: storeUser.user.signedIn(), ...(areas ? { areas } : {}) }], ...rest] : rest));
        } catch (e) { if (/** @type {StoreError | undefined} */ (e)?.throttled) return throttle(); refused = !!/** @type {StoreError | undefined} */ (e)?.noAccess; if (!refused) console.warn("the study index was not read:", e); }
      }
      if (ix) return showIndex(ix, off);
      if (off) return showKept();
      clear();
      const who = refused && storeUser.user.user()?.email;
      msg(who ? `This study's images are not shared with ${who}. Ask a study owner for access.`
        : "This study has no image index yet: a study owner builds it in Study Setup.");
    });
    waitEnded = () => { if (/** @type {HTMLDialogElement} */ ($("#remote-dlg")).open) open(); };
    remoteOpened = () => { if (!throttled() || shell.offlineCopy.offline()) open(); };
    // the open dialog follows the network: listed again from what is kept here, or read afresh once it is back
    addEventListener(CONNECTION, (e) => {
      if (!/** @type {HTMLDialogElement} */ ($("#remote-dlg")).open) return;
      if (browser()) return /** @type {BrowserHooks} */ (browser()).browserOnline(e.detail.online);
      open();
    });
    holdRemote();
  }
  return { ownBrowser, reopenRemote, throttle, throttled, openRemote, openRecent: (/** @type {[r: Recent]} */ ...a) => openRecent(...a), openStored: (/** @type {[id: string, path?: string[], name?: string]} */ ...a) => openStored(...a), remoteLeft: (/** @type {[]} */ ...a) => remoteLeft(...a), remoteDialog };
}

// its tips in the empty viewer (req/shell/image/tips)
addTips([
  { n: 15, title: "Find by tag", text: "Open Image filters the study's images by their tags: click a tag above the list to narrow it.", needs: ["store"], show: "#load-remote", link: { words: "Open Image", opens: "#load-remote" }, demo: "filter" },
]);
