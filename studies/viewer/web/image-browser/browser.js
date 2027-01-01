// The Image Viewer's own image browser (req/viewer/image-browser, req/shell/study/parts): in the Open Image dialog, a link to the
// store pasted, a folder's subfolders and images listed, down into a subfolder, back by the trail, and Up to the folder holding the
// one listed. It draws its rows and opens an image through the shell's imageBrowser.
export const panels = "browser.html", style = "browser.css";
/** @import { PartShell, PartHooks } from "../../../../web/study/study_contract.js" */
/** @import { ListedFile } from "../../../../web/storage/store_contract.js" */
/** @typedef {{id: string, name: string}} Crumb */
/** @param {PartShell} shell @returns {PartHooks["image-browser"]} */
export function mount(shell) {
  const { $, remote } = shell, ib = shell.imageBrowser;
  // the folders from the one the link gave, or the highest Up reached, down to the one listed: {id, name}
  /** @type {Crumb[]} */
  let trail = [], asked = 0;
  const link = () => /** @type {HTMLInputElement} */ ($("#viewer-link"));
  const drawTrail = () => {
    /** @type {HTMLElement} */ ($("#viewer-path")).hidden = !trail.length;
    shell.redraw(/** @type {HTMLElement} */ ($("#viewer-trail")), ...trail.map((t, k) => {
      const b = Object.assign(document.createElement("button"), { type: "button", className: "link", textContent: t.name });
      b.onclick = () => { trail = trail.slice(0, k + 1); show(); };
      return b;
    }));
    /** @type {HTMLElement} */ ($("#viewer-trail")).scrollLeft = /** @type {HTMLElement} */ ($("#viewer-trail")).scrollWidth;
  };
  // the folder at the trail's end listed; a listing the user has moved on from by the time it arrives is dropped
  async function show() {
    drawTrail();
    if (ib.offline()) return ib.kept();
    const at = /** @type {Crumb} */ (trail.at(-1)), now = ++asked;
    ib.clear(); ib.msg("Reading the folder…");
    /** @param {string} message @returns {ListedFile[] | null} */
    const failed = (message) => { if (now === asked) ib.msg(message, true); return null; };
    // holds: listing, id, sign-in
    const all = /** @type {ListedFile[] | null} */ (await remote.list(at.id, ib.accept()).settle("viewer.listing", {
      ok: ({ value }) => /** @type {ListedFile[] | null} */ (value), missing: ({ message }) => failed(message), denied: ({ message }) => failed(message),
      unknown: ({ why, message }) => { if (why === "throttled" && now === asked) ib.throttle(); return why === "throttled" ? null : failed(message); },
    }));
    if (!all || now !== asked) return;
    const path = trail.slice(1).map((t) => t.name);
    await ib.list(at, all.map((f) => ({ ...f, path })));
  }
  // the link in the box: an image's opens it, a folder's lists it; kept as the last pasted where it is new
  async function go() {
    const text = link().value.trim(), ref = remote.linked(text);
    if (ib.offline()) return ib.kept();
    if (!ref) { trail = []; drawTrail(); ib.clear(); return ib.msg(remote.words.notLink, true); }
    if (text !== ib.lastLink()) ib.keepLink(text);
    if (!await ib.connected(ref.kind === "file" ? "image" : "folder")) return ib.msg(remote.words.hint(false), true);
    trail = [];
    if (ref.kind === "file") { drawTrail(); return ib.open(ref.id); }
    // a pasted folder's name is not asked of the store: "Folder" stands in
    trail = [{ id: ref.id, name: "Folder" }]; show();
  }
  // Up: within the trail, the folder above; at its top, the folder the store says holds it, one request
  async function up() {
    if (trail.length > 1) { trail.pop(); return show(); }
    const top = trail[0];
    if (!top || ib.offline()) return;
    /** @param {string} message @returns {null} */
    const failed = (message) => { ib.msg(message, true); return null; };
    // holds: id, sign-in
    const parent = await remote.parent(top.id).settle("viewer.up", {
      ok: ({ value }) => value || failed(`${remote.label} does not say which folder holds this folder.`),
      missing: ({ message }) => failed(message), denied: ({ message }) => failed(message),
      unknown: ({ why, message }) => { if (why === "throttled") { ib.throttle(); return null; } return failed(message); },
    });
    if (!parent) return;
    trail = [{ id: parent, name: "Folder" }]; show();
  }
  /** @type {HTMLElement} */ ($("#viewer-go")).onclick = go;
  /** @type {HTMLElement} */ ($("#viewer-up")).onclick = up;
  link().addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); go(); } });
  return {
    // the dialog opened, or a folder to list: a row opened from the listing goes down into it, a link that named a folder starts
    // the trail; opened bare, the last link pasted, a folder's listed at once
    browserOpened(folder) {
      link().placeholder = remote.words.placeholder; link().setAttribute("aria-label", `A ${remote.label} link`);
      link().dataset.help = remote.words.hint(ib.signedIn());
      if (folder) { trail = trail.length ? [...trail, { id: folder.id, name: folder.name || "Folder" }] : [{ id: folder.id, name: folder.name || "Folder" }]; return show(); }
      if (ib.offline()) { drawTrail(); return ib.kept(); }
      // the last link where it is of the store this was opened for
      const ref = remote.parse(ib.lastLink());
      link().value = ref ? ib.lastLink() : "";
      if (ref?.kind === "folder") { if (trail[0]?.id !== ref.id && !trail.some((t) => t.id === ref.id)) trail = [{ id: ref.id, name: "Folder" }]; return show(); }
      trail = []; drawTrail(); ib.clear();
    },
    // the network gone or back: what is kept here, or the folder listed again
    browserOnline(online) { if (!online) return ib.kept(); if (trail.length) show(); },
    // while the store asks the site to wait, nothing here calls it
    browserHeld(on) { link().disabled = /** @type {HTMLButtonElement} */ ($("#viewer-go")).disabled = /** @type {HTMLButtonElement} */ ($("#viewer-up")).disabled = on; },
    browserLeft() { trail = []; asked++; },
  };
}
