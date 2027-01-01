// Working without the internet. Offline by default (req/shell/offline/default): the service worker keeps the site's copy,
// which keepSite() brings up to the release now published, and asks all session long whether the site answers: a plane's
// Wi-Fi with no internet beyond it leaves the browser saying it is online. What the page does with no network is the
// connection's (connection.js).
// Making a study available offline (req/shell/offline/per-study), from the Storage tab: a popup of what the study's Python and the images
// in its remote folder take, then the download; and Install as an app, at the top of the tab.
// A study is asked for by its key: one the site ships, or one at any other root, which runs the Python of the study whose code it
// runs and has images of its own (req/shell/study/key-and-address).
// deps: $, sizeText; systems, signIn; storeOf(manifest), the store a study is in; kept(id), whether an image is kept on this device;
// keptIn(), the ids of the studies an image is kept in; keep(id, name, bytes, {path, study}), keeping one; stored(),
// once something is kept.
import { CORE, packagesOf } from "./python_files.js";
import { complete } from "../storage/study_layout.js";
import { isListed, rootOf } from "../shell/study_key.js";
import { listed } from "../shell/study_list.js";
import { kept as directoryKept, usable } from "../shell/study_directory.js";
import { STUDIES } from "../base/follows.js";
import { keptByPage } from "../formats/accepts.js";
import { work } from "../base/pending.js";
import { every, within } from "../base/pacing.js";
import { studyPlace } from "../storage/study_root.js";
import { connection, CONNECTION } from "../base/connection.js";
import { redraw } from "../base/redrawn.js";
import { html, setHTML } from "../base/dom.js";
import { markOffline } from "../shell/offline_mark.js";
import { hostLoad } from "../formats/package_host.js";
import { addTips } from "../base/tips.js";
/** @import { Query } from "../shell/page.js" */
/** @import { NetworkCalls } from "../shell/network_calls.js" */
/** @import { KeptWhere } from "../storage/kept_images.js" */
/** @import { ListedFile } from "../storage/store_contract.js" */
/** @import { StudyManifest, StudyJson } from "./study_contract.js" */
/** @import { Store } from "../storage/storage.js" */
/** @import { ListedStudy } from "../shell/study_directory.js" */
/** @import { Account } from "../shell/account.js" */
/** @import { registry } from "../storage/systems.js" */
/**
 * @typedef {ListedStudy & { manifest: StudyManifest, python: string[] }} StudyFiles
 * @typedef {{ id: string, title: string, root: string | null, files: StudyFiles | null }} NamedStudy
 * @typedef {ListedFile & { path: string[], study: string, kept: boolean }} FolderImage
 * @typedef {{ type: "site", cache: string | null, files?: number, unreached?: boolean, error?: string }} SiteAnswer
 * @typedef {Event & { prompt(): Promise<void>, userChoice: Promise<{ outcome: "accepted" | "dismissed" }> }} InstallEvent
 * @typedef {{ s: StudyFiles, python: string[], pythonBytes: number, images: FolderImage[], bytes: number }} DownloadPlan
 * @typedef {{ $: Query, sizeText: (n: number) => string, systems: ReturnType<typeof registry>, signIn: Pick<Account, "of">, storeOf: (manifest: StudyManifest) => Store,
 *   kept: (id: string) => Promise<boolean>, keptIn: () => Promise<Set<string>>,
 *   keep: (id: string, name: string, bytes: ArrayBuffer, where: KeptWhere) => Promise<unknown>,
 *   stored: () => void, calls?: NetworkCalls }} OfflineDeps
 */

// the browser key that says the user asked for the app, so the page names its manifest from then on
export const APP_ASKED = "rauntruth-app-asked";

// a ticked study's remote folder is read this deep and this far at most
const MAX_FOLDERS = 200, MAX_FILES = 2000;

/** @param {OfflineDeps} deps */
export function offline({ $, sizeText, systems, signIn, storeOf, kept, keptIn, keep, stored, calls }) {
  // ---------- offline by default ----------
  const AGAIN_MS = 30000, AGAIN_OFF_MS = 5000;
  const { isOffline, unreached } = connection({ online: $("#sb-online"), net: $("#sb-net"),
    says: { online: "Online. Click to set up working offline.", offline: "Offline: no internet. The page runs what is on this device. Click to set up working offline." },
    netOffline: "Offline: no internet. The page runs what is on this device. Click for more." });
  addEventListener("online", () => keepSite());
  // asked every AGAIN_MS, and every AGAIN_OFF_MS while offline, so coming back shows soon; a hidden tab asks once shown again
  let asked = 0;
  every(AGAIN_OFF_MS, () => { if (isOffline() || Date.now() - asked >= AGAIN_MS) keepSite(); });

  // the site's copy, brought up to date by the service worker: {files, unreached, cache} once it answers
  /** @type {string | null} */
  let siteCache = null;
  /** @returns {Promise<SiteAnswer | { error: string }>} */
  async function keepSite() {
    asked = Date.now();
    const sw = navigator.serviceWorker && (await navigator.serviceWorker.ready.catch(() => null))?.active;
    if (!sw) return { error: "no service worker" };
    /** @type {Promise<SiteAnswer>} */
    const answer = new Promise((ok) => {
      const on = (/** @type {MessageEvent} */ e) => { if (e.data?.type !== "site") return; navigator.serviceWorker.removeEventListener("message", on); ok(e.data); };
      navigator.serviceWorker.addEventListener("message", on);
    });
    sw.postMessage({ type: "site" });
    const m = await answer;
    siteCache = m.cache;
    unreached(m.unreached);
    if (m.error) console.warn("the site's copy for offline is not up to date:", m.error);
    return m;
  }

  // ---------- Install as an app ----------
  let /** @type {InstallEvent | null} */ installEvent = null, offered = () => {};
  const installed = () => matchMedia("(display-mode: standalone)").matches || (/** @type {Navigator & { standalone?: boolean }} */ (navigator)).standalone === true;
  const nameManifest = () => {
    if (document.querySelector("link[rel=manifest]")) return;
    document.head.append(Object.assign(document.createElement("link"), { rel: "manifest", href: new URL("../app.webmanifest", import.meta.url).href }));
  };
  try { if (localStorage.getItem(APP_ASKED)) nameManifest(); } catch { /* no storage: asked again next time */ }
  addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); installEvent = /** @type {InstallEvent} */ (e); offered(); showApp(); });
  addEventListener("appinstalled", () => { installEvent = null; showApp(); });
  /** @param {string} [text] */
  function showApp(text) {
    const b = /** @type {HTMLButtonElement} */ ($("#offline-install")), t = $("#offline-app-text");
    b.hidden = installed(); b.disabled = false;
    b.dataset.help = "An icon that opens the site in its own window, offline too.";
    t.textContent = installed() ? "The site is installed as an app on this device." : text || "";
    t.hidden = !t.textContent;
  }
  $("#offline-install").onclick = async () => {
    try { localStorage.setItem(APP_ASKED, "true"); } catch { /* no storage */ }
    nameManifest();
    if (!("onbeforeinstallprompt" in window)) {
      const safari = /Safari\//.test(navigator.userAgent) && !/Chrome|Chromium|Edg\//.test(navigator.userAgent);
      return showApp(safari ? "In Safari, choose File › Add to Dock on a Mac, or Share › Add to Home Screen on an iPhone or iPad."
        : "This browser has no install button for the page to press: look in its menu for Install or Add to Home Screen. The site opens offline here either way.");
    }
    if (!installEvent) {
      (/** @type {HTMLButtonElement} */ ($("#offline-install"))).disabled = true; showApp("Getting the app ready…");
      await within(5000, /** @type {Promise<void>} */ (new Promise((ok) => { offered = ok; })));
      if (!installEvent) return showApp("The browser offers no install now: it may already be installed, or it installs from its own menu.");
    }
    // the browser asks only within the user's click: one that has run out asks for another
    if (!navigator.userActivation?.isActive) { $("#offline-install").textContent = "Install now"; return showApp("Ready: press Install now."); }
    const e = installEvent; installEvent = null;
    await e.prompt();
    const { outcome } = await e.userChoice;
    showApp(outcome === "accepted" ? "Installed: the site's icon opens it in its own window." : "Not installed. You can install it later from here.");
  };

  // ---------- the studies, and making one available offline ----------
  /** @type {Map<string, number | null>} */
  const sizes = new Map(); // url → its size in bytes, as the network said, or null when it would not say
  /** @type {(url: string) => number | null | Promise<number | null>} */
  const sizeOf = (url) => sizes.has(url) ? /** @type {number | null} */ (sizes.get(url)) : fetch(url, { method: "HEAD" })
    .then((r) => +(/** @type {string} */ (r.headers.get("content-length"))) || null, () => null).then((n) => (sizes.set(url, n), n));
  const here = work.counting("whether a file is kept looked up", async (/** @type {string} */ url) => !!(await caches.match(url).catch(() => null)));
  // every study the site ships, [{id, title, manifest, python}], python the urls of Python, its packages and the files its page
  // names to keep offline (offline), Python none for a study with no step to run; read once, and again after a failure
  /** @type {Promise<StudyFiles[]> | null} */
  let listing = null;
  /** @returns {Promise<StudyFiles[]>} */
  const shipped = () => (listing ||= work.during((async () => {
    // each counted by itself: one that fails ends the listing with the others still being read
    const json = work.counting("one of the studies' lists read", async (/** @type {string | URL} */ u) => { const r = await fetch(u); if (!r.ok) throw new Error(`${u}: HTTP ${r.status}`); return r.json(); });
    const [all, lock, vendored] = await Promise.all([json(new URL("../studies.json", import.meta.url)), hostLoad("offline.listing", () => json(/** @type {string} */ (CORE.at(-1)))),
      json(new URL("../vendor/wheels.json", import.meta.url))]);
    return Promise.all(/** @type {ListedStudy[]} */ (all).map(async (s) => {
      const m = /** @type {StudyManifest} */ (complete(/** @type {StudyJson} */ (await (await fetch(new URL(`../../studies/${s.id}/study.json`, import.meta.url))).json()), s.id));
      const own = m.python ? [...CORE, ...packagesOf(m.python, lock, vendored, new URL("../vendor/", import.meta.url).href).map((w) => w.url)] : [];
      return { ...s, manifest: m, python: [...own, ...(m.offline || [])] };
    }));
  })(), "the studies' files listed").catch((e) => { listing = null; throw e; }));
  // The keys of the studies on the person's list, and a study by its key, all being those the site ships: its name as this device's copy of
  // its settings file last said it, else that of the study the site ships it as or whose code it runs, else its storage
  // system's, since a key can be a sharing link that opens its folder; root the link to its root; files null where its code is not
  // known here; null for what is no study's key.
  const ownList = () => { try { return listed(localStorage.getItem(STUDIES)); } catch { return []; } };
  /**
   * @param {string} key
   * @param {readonly StudyFiles[]} all
   * @returns {NamedStudy | null}
   */
  function named(key, all) {
    const own = all.find((s) => s.id === key), at = isListed(key) ? null : rootOf(key, systems), root = own?.manifest.root ?? at?.link ?? null;
    if (!isListed(key) && !at) return null;
    const system = systems.ofLink(root)?.system, said = usable(directoryKept(), () => !!system && signIn.of(system.kind).signedIn())[key];
    const code = own ?? all.find((s) => s.id === said?.code), title = said?.title ?? code?.title ?? at?.system.label ?? key;
    const files = own ? { ...own, title } : code && root ? { ...code, id: key, title, manifest: { ...code.manifest, id: key, root } } : null;
    return { id: key, title, root, files };
  }
  // the files of every study the site ships and of every one on the person's list
  async function studyFiles() {
    const all = await shipped();
    return [...all.map((s) => s.id), ...ownList().filter((key) => !isListed(key))].flatMap((key) => named(key, all)?.files ?? []);
  }
  // the ids of those of the studies available offline: their Python all on this device and, with a remote folder of their
  // own, at least one of its images; a study with no Python needs only the site's copy, which the page keeps itself
  /** @param {readonly StudyFiles[]} [studies] */
  async function available(studies) {
    /** @type {Set<string>} */
    const out = new Set();
    const images = await keptIn().catch(() => new Set());
    for (const s of studies ?? await studyFiles()) {
      if (storeOf(s.manifest).study(s.manifest).root && !images.has(s.id)) continue;
      if ((await Promise.all(s.python.map(here))).every(Boolean)) out.add(s.id);
    }
    return out;
  }
  // what is missing of a list of urls, and its size
  /** @param {readonly string[]} urls */
  async function missing(urls) {
    /** @type {string[]} */
    const out = [];
    for (const u of urls) if (!(await here(u))) out.push(u);
    const n = await Promise.all(out.map(sizeOf));
    return { urls: out, bytes: n.reduce((/** @type {number} */ a, b) => a + (b || 0), 0), unknown: n.some((b) => b == null) };
  }

  // the images in a study's own remote folder and the folders under it: [{id, name, size, path, study, kept}], or
  // a sentence saying why there are none
  /**
   * @param {StudyFiles} s
   * @returns {Promise<FolderImage[] | string>}
   */
  async function imagesOf(s) {
    const remote = storeOf(s.manifest), top = remote.study(s.manifest).root;
    if (!top) return `This study has no ${remote.label} folder of its own.`;
    if (!remote.ready) return `Its ${remote.label} folder ${remote.words.noKey}.`;
    if (isOffline()) return `Its ${remote.label} folder can be read once you are online.`;
    if (remote.wait.on()) return `${remote.words.throttling}; try again in a while.`;
    // its images are in the data folder its root's settings name, else in the root itself; a study file naming none has none to read
    const data = (await studyPlace(remote, () => s.manifest).dataFolders())[0];
    if (!data) return `Its ${remote.label} folder holds no images.`;
    const refs = [{ id: data }];
    /** @type {FolderImage[]} */
    const found = [];
    for (const queue = refs.map((r) => ({ id: r.id, path: /** @type {string[]} */ ([]) })), seen = new Set(); queue.length && seen.size < MAX_FOLDERS && found.length < MAX_FILES; ) {
      const at = /** @type {{ id: string, path: string[] }} */ (queue.shift());
      if (seen.has(at.id)) continue;
      seen.add(at.id);
      /** @param {string} message */
      const unread = (message) => `Its ${remote.label} folder could not be read: ${message}`;
      const listed = await remote.list(at.id, s.manifest.files.accept).settle("offline.listing", {
        ok: ({ value }) => /** @type {ListedFile[] | string} */ (value),
        missing: ({ message }) => unread(message),
        denied: ({ message }) => unread(message),
        unknown: ({ message }) => unread(message),
      });
      if (typeof listed === "string") return listed;
      for (const f of listed) {
        if (f.folder) queue.push({ id: f.id, path: [...at.path, f.name] });
        else if (!keptByPage(f.name)) found.push({ ...f, path: at.path, study: s.id, kept: await kept(f.id) });
      }
    }
    return found.length ? found : `Its ${remote.label} folder holds no images.`;
  }

  // The popup for one study: what making it available offline takes, then the download. done() once it closes.
  let /** @type {AbortController | null} */ ctl = null, run = 0, /** @type {DownloadPlan | null} */ plan = null,
    /** @type {{ id: string, done: (() => void) | undefined } | null} */ showing = null;
  addEventListener(CONNECTION, () => { if ((/** @type {HTMLDialogElement} */ ($("#offline-dlg"))).open && !ctl && showing) makeAvailable(showing.id, showing.done); });
  /**
   * @param {string} id
   * @param {() => void} [done]
   */
  async function makeAvailable(id, done) {
    showing = { id, done };
    const dlg = /** @type {HTMLDialogElement} */ ($("#offline-dlg")), msg = (/** @type {string} */ t) => { $("#offline-msg").textContent = t; };
    const s = named(id, await shipped())?.files;
    if (!s) return;
    const remote = storeOf(s.manifest);
    for (const el of ["#offline-python", "#offline-warn"]) $(el).textContent = "";
    $("#offline-dlg .file-row.python").hidden = !s.python.length;
    $("#offline-dlg .file-row.python .name").textContent = s.manifest.offline?.length ? "Python and models" : "Python";
    $("#offline-files").textContent = `Reading its ${remote.label} folder…`; msg(""); (/** @type {HTMLButtonElement} */ ($("#offline-go"))).disabled = true; $("#offline-go").hidden = false;
    $("#offline-go").textContent = "Download Now";
    $("#offline-close").onclick = () => dlg.close();
    dlg.onclose = () => { ctl?.abort(); showing = null; done?.(); };
    if (!dlg.open) dlg.showModal();
    const asked = ++run;
    /** @type {FolderImage[] | string} */
    let images = [];
    try { images = await imagesOf(s); } catch (e) {
      images = `Its ${remote.label} folder could not be read: ${/** @type {Error} */ (e).message || e}`;
    }
    if (asked !== run) return;
    if (typeof images === "string") setHTML($("#offline-files"), html`<p class="hint">${images}</p>`);
    else {
      const fresh = images.filter((f) => !f.kept);
      setHTML($("#offline-files"), html`${fresh.length ? html`<label class="all-row"><input type="checkbox" class="all" checked> All ${fresh.length} images on ${remote.label}</label>` : ""}<div class="files"></div>`);
      redraw($("#offline-files .files"), ...images.map((f) => {
        const l = document.createElement("label"); l.className = "file-row";
        setHTML(l, html`<input type="checkbox" class="file"><span class="name">${f.name}</span><span class="size">${f.size == null ? "" : sizeText(f.size)}</span>`);
        const box = /** @type {HTMLInputElement} */ (l.querySelector("input")); box.checked = true; box.disabled = f.kept; box.dataset.id = f.id;
        if (f.kept) markOffline(/** @type {Element} */ (l.querySelector(".size")), "image", true);
        box.onchange = () => recount(s, /** @type {FolderImage[]} */ (images));
        return l;
      }));
      const all = /** @type {HTMLInputElement | null} */ ($("#offline-files input.all"));
      if (all) all.onchange = () => { for (const b of $("#offline-files").querySelectorAll("input.file:not(:disabled)")) (/** @type {HTMLInputElement} */ (b)).checked = all.checked; recount(s, /** @type {FolderImage[]} */ (images)); };
    }
    await recount(s, typeof images === "string" ? [] : images);
  }
  // what the choice downloads, on Download; Download is refused a choice larger than the room left
  const recount = work.counting("the download counted", async (/** @type {StudyFiles} */ s, /** @type {FolderImage[]} */ images) => {
    const asked = ++run;
    const all = /** @type {HTMLInputElement | null} */ ($("#offline-files input.all")), boxes = [.../** @type {NodeListOf<HTMLInputElement>} */ ($("#offline-files").querySelectorAll("input.file:not(:disabled)"))];
    if (all) { all.checked = boxes.every((b) => b.checked); all.indeterminate = !all.checked && boxes.some((b) => b.checked); }
    const python = await missing(s.python);
    const ticked = new Set([...$("#offline-files").querySelectorAll("input.file:checked:not(:disabled)")].map((b) => (/** @type {HTMLInputElement} */ (b)).dataset.id));
    const chosen = images.filter((f) => ticked.has(f.id)), imageBytes = chosen.reduce((a, f) => a + (f.size || 0), 0);
    const free = await (navigator.storage?.estimate?.().then((e) => /** @type {number} */ (e.quota) - /** @type {number} */ (e.usage), () => null) ?? null);
    if (asked !== run) return;
    const bytes = python.bytes + imageBytes;
    $("#offline-python").textContent = python.urls.length ? `${sizeText(python.bytes)}${python.unknown ? " or more" : ""}` : "On this device";
    markOffline($("#offline-python"), "study", !python.urls.length);
    $("#offline-go").textContent = bytes ? `Download ${sizeText(bytes)} Now` : "Download Now";
    const tooMuch = free != null && bytes > free;
    $("#offline-warn").hidden = !tooMuch;
    $("#offline-warn").textContent = tooMuch ? `That is more than this browser lets the site keep (${sizeText(free)}). Untick some images.` : "";
    (/** @type {HTMLButtonElement} */ ($("#offline-go"))).disabled = !bytes || tooMuch || isOffline() || !!ctl;
    plan = { s, python: python.urls, pythonBytes: python.bytes, images: chosen, bytes };
  });

  // a row's part in a download, as its data-state: waiting, downloading (with how much of it is in) or done (marked kept);
  // none once a download ends before it
  /**
   * @param {HTMLElement} row
   * @param {"waiting" | "downloading" | "done" | null} state
   * @param {number} [got]
   * @param {number | null} [total]
   */
  function rowState(row, state, got, total) {
    const size = /** @type {HTMLElement} */ (row.querySelector(".size"));
    if (state === "waiting" || size.dataset.size === undefined) size.dataset.size = /** @type {string} */ (size.textContent);
    if (state) row.dataset.state = state; else delete row.dataset.state;
    const share = state === "downloading" && total ? Math.min(1, /** @type {number} */ (got) / total) : null;
    row.style.setProperty("--done", share == null ? "0" : String(share));
    const text = share == null ? size.dataset.size : `${Math.floor(100 * share)}% of ${size.dataset.size}`;
    if (size.firstChild?.nodeType === Node.TEXT_NODE) size.firstChild.textContent = text; else size.prepend(text);
    if (state === "done") markOffline(size, row.classList.contains("python") ? "study" : "image", true);
  }
  // how fast the bytes come, over the last few seconds, and so how long the rest takes
  function pace() {
    const WINDOW = 4000, /** @type {{ t: number, done: number }[]} */ seen = [];
    return {
      /** @param {number} done */
      at(done) { const t = performance.now(); seen.push({ t, done }); while (seen.length > 2 && t - seen[1].t > WINDOW) seen.shift(); },
      // "12.4 MB/s · 1 min left", or nothing until a second has been timed
      /** @param {number} left */
      says(left) {
        const a = seen[0], b = seen.at(-1);
        if (!a || /** @type {{ t: number, done: number }} */ (b).t - a.t < 1000) return "";
        const rate = ((/** @type {{ t: number, done: number }} */ (b).done - a.done) * 1000) / (/** @type {{ t: number, done: number }} */ (b).t - a.t);
        if (!rate) return "";
        const s = Math.max(1, Math.ceil(left / rate));
        const when = s < 60 ? `${s} s` : s < 3600 ? `${Math.round(s / 60)} min` : `${Math.floor(s / 3600)} h ${Math.round((s % 3600) / 60)} min`;
        return ` · ${sizeText(rate)}/s · ${when} left`;
      },
    };
  }

  // Download: the browser asked to keep the site's storage, the site's copy brought up to date, then each download
  // in turn, the Python first: each row says whether it waits, is downloading and how far, or is in, the line below the list
  // what is downloading, how much of the whole is in, the speed and the time left, and the status bar what is read from where
  $("#offline-go").onclick = async () => {
    if (!plan) return;
    const { s, python, pythonBytes, images: chosen, bytes } = plan, remote = storeOf(s.manifest);
    ctl = new AbortController(); const signal = ctl.signal;
    (/** @type {HTMLButtonElement} */ ($("#offline-go"))).disabled = true; $("#offline-go").hidden = true; $("#offline-stop").hidden = false;
    const bar = /** @type {HTMLProgressElement} */ ($("#offline-progress")), msg = (/** @type {string} */ t) => { $("#offline-msg").textContent = t; };
    bar.hidden = false; bar.max = bytes || 1; bar.value = 0;
    const pyRow = $("#offline-dlg .file-row.python");
    const rowOf = new Map([.../** @type {NodeListOf<HTMLElement>} */ ($("#offline-files").querySelectorAll(".file-row"))].map((r) => [/** @type {HTMLInputElement} */ (r.querySelector("input")).dataset.id, r]));
    const rows = [...(python.length ? [pyRow] : []), ...chosen.map((f) => /** @type {HTMLElement} */ (rowOf.get(f.id)))];
    for (const r of rows) rowState(r, "waiting");
    let done = 0, images = 0, /** @type {unknown} */ error = null, doing = "", shown = 0;

    const speed = pace();
    // the line below the list, at most a few times a second unless `now`
    /** @type {(now?: boolean) => void} */
    const say = (now) => {
      const t = performance.now();
      speed.at(done); bar.value = done;
      if (!now && t - shown < 250) return;
      shown = t; msg(`Downloading ${doing} · ${sizeText(done)} of ${sizeText(bytes)}${speed.says(bytes - done)}`);
    };
    const begin = (/** @type {HTMLElement} */ row) => { rowState(row, "downloading", 0, 0); row.scrollIntoView?.({ block: "nearest" }); };
    // asked, never awaited: Firefox asks the person, and the download goes on while they answer, or never do
    navigator.storage?.persist?.().catch(() => false);
    try {
      msg("Keeping the site itself…"); await keepSite();
      if (python.length) {
        doing = "Python"; begin(pyRow); say(true);
        const end = calls?.begin("python", "Python and its packages");
        let got = 0;
        try {
          await hostLoad("offline.python", async () => { for (const url of python) {
            if (signal.aborted) break;
            const r = await fetch(url, { signal });
            if (!r.ok) throw new Error(`${url.split("/").pop()}: HTTP ${r.status}`);
            for (const reader = /** @type {ReadableStream<Uint8Array>} */ (r.body).getReader(); ; ) {
              const { done: over, value } = await reader.read();
              if (over) break;
              done += value.length; got += value.length;
              rowState(pyRow, "downloading", got, pythonBytes);
              end?.says?.(`Python and its packages · ${Math.min(100, Math.floor((100 * got) / (pythonBytes || 1)))}%`);
              say();
            }
          } });
          end?.(); if (!signal.aborted) rowState(pyRow, "done");
        } catch (e) { end?.(/** @type {Error} */ (e).name === "AbortError" ? undefined : e); throw e; }
      }
      for (const [i, f] of chosen.entries()) {
        if (signal.aborted) break;
        if (remote.wait.on()) throw new Error(remote.words.throttling);
        const row = /** @type {HTMLElement} */ (rowOf.get(f.id)), before = done;
        doing = `${i + 1} of ${chosen.length}`; begin(row); say(true);
        // a refusal ends the download, said as it stopped it
        const got = await remote.file(f.id, f.name, null, (buf, n, total) => {
          done = before + n; rowState(row, "downloading", n, total || f.size); say();
        }).settle("offline.download", {
          ok: ({ value }) => value,
          missing: ({ error }) => { throw error; },
          denied: ({ error }) => { throw error; },
          unknown: ({ error }) => { throw error; },
        });
        await keep(f.id, got.name, got.bytes, { path: f.path, study: f.study, kind: remote.kind });
        done = before + got.bytes.byteLength; images++; rowState(row, "done"); say(true);
      }
    } catch (e) {
      if (/** @type {Error} */ (e).name !== "AbortError") error = e;
    }
    for (const r of rows) if (r.dataset.state !== "done") rowState(r, null);
    ctl = null; bar.hidden = true; $("#offline-stop").hidden = true; $("#offline-go").hidden = true;
    stored();
    const soFar = images ? ` ${images === 1 ? "1 image" : images + " images"} kept so far.` : "";
    const persisted = await work.during(navigator.storage?.persisted?.().catch(() => false), "whether the browser keeps it asked");
    const keptFor = persisted ? "The browser keeps it until you delete it here." : "The browser may clear it if this device runs low on space.";
    if (error) {
      // what is kept stays kept: the popup counts again, Download offered for the rest once the network allows
      await makeAvailable(s.id, showing?.done);
      msg(`Could not finish: ${/** @type {Error} */ (error).message || error}.${soFar}`);
    }
    else if (signal.aborted) msg(`Stopped.${soFar}`);
    else {
      const what = [python.length && "its Python", images && (images === 1 ? "1 image" : images + " images")].filter(Boolean).join(" and ");
      msg(`${s.title} is available offline${what ? ": " + what : ""}. ${keptFor}`);
    }
  };
  $("#offline-stop").onclick = () => ctl?.abort();

  showApp();
  return { keepSite, siteCache: () => siteCache, offline: isOffline, shipped, ownList, named, studyFiles, available, makeAvailable, core: CORE };
}

// its tips in the empty viewer (req/shell/image/tips)
addTips([
  { n: 20, title: "No connection needed", text: "A study can be kept on this device and opened with no connection: click the online icon in the status bar to set it up.", show: "#sb-online", link: { words: "online icon", opens: "#sb-online" }, demo: "offline" },
]);
