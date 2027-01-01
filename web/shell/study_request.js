// Add my Study (req/shell/study/request-form): the form a person asks for a new study by, on both pages, opened by
// the switcher's Add my Study and, on Study Setup, by Add my Study beside it. Its lines, each opening once those above it
// pass: its name; its root folder in the remote store, checked as it is typed and drawn as the root, its Data and Literature folders
// and its summary document, each row passing or saying what is wrong, the root offered a share by its link where it is closed to it;
// then the root's study file written where it has none, and an email asking for the study. What it needs of the page: the storage systems, the
// sign-in, the store's logo in its sprite, and the button that opens it beside the switcher's item, where the page has one.
import { holds, rootReader, startStudy, SETTINGS } from "../storage/study_root.js";
import { answersAnyone } from "../storage/store_facts.js";
import { linkRefused, storageAsk } from "./support_request.js";
import { writeToUs } from "./write_to_us.js";
import { wordsOf } from "./sign_in_failure.js";
import { studyStore } from "../storage/study_store.js";
import { work } from "../base/pending.js";
import { composing } from "../base/composing.js";
import { settle } from "../base/pacing.js";
/** @import { Query } from "./page.js" */
/** @import { Account } from "./account.js" */
/** @import { Store } from "../storage/storage.js" */
/** @import { registry } from "../storage/systems.js" */

/** @typedef {import("../storage/store_contract.js").StoreItem} RootItem */
/** @typedef {{ files: number, deeper: boolean }} Counted */
/** @typedef {{ id: string, data: string | null, literature: string | null, files: RootItem[], open: boolean | null, counts: Record<"data" | "literature", Counted | "" | null> }} FoundRoot */

// how long typing in the root's field rests before the root is checked
const REST_MS = 600;
// what a row says where its check fails, approved by the owner on 2026-12-09
/** @type {Record<"data" | "literature", string>} */
const MISSING = {
  data: "Missing: add a folder named Data, holding the study's images",
  literature: "Missing: add a folder named Literature, holding the papers the study builds on",
};
const CLOSED = "Not open to anyone with the link", NOT_IN_ROOT = "Not a document in this root folder", NOT_FOUND = "Not found";

// what a folder holds, counted two levels deep: {files, deeper}, deeper whether a folder lies below the second level, not looked into
/**
 * @param {Pick<Store, "all">} remote
 * @param {string} id
 * @returns {Promise<Counted>}
 */
async function counting(remote, id) {
  const top = /** @type {RootItem[]} */ (await remote.all(id).settle("request.count", {
    ok: (o) => o.value,
    missing: /** @returns {never} */ (o) => { throw o.error; },
    denied: /** @returns {never} */ (o) => { throw o.error; },
    unknown: /** @returns {never} */ (o) => { throw o.error; },
  }));
  const below = await Promise.all(top.filter((f) => f.folder).map((f) => /** @type {Promise<RootItem[]>} */ (remote.all(f.id).settle("request.count-below", {
    ok: (o) => o.value,
    missing: /** @returns {never} */ (o) => { throw o.error; },
    denied: /** @returns {never} */ (o) => { throw o.error; },
    unknown: /** @returns {never} */ (o) => { throw o.error; },
  }))));
  return { files: top.filter((f) => !f.folder).length + below.flat().filter((f) => !f.folder).length, deeper: below.flat().some((f) => f.folder) };
}
/** @type {Record<"data" | "literature", [string, string]>} */
const WHAT = { data: ["image", "images"], literature: ["article", "articles"] };
/**
 * @param {Counted} count
 * @param {[string, string]} words
 */
const counted = ({ files, deeper }, [one, many]) => `${files}${deeper ? "+" : ""} ${files === 1 && !deeper ? one : many}`;

/** @param {{ $: Query, systems: ReturnType<typeof registry>, signIn: Account }} deps */
export function studyRequest({ $, systems, signIn }) {
  // the store of the root the form names, which is the new study's, whatever study is on show
  const remote = studyStore(systems, () => ({ root: /** @type {HTMLInputElement} */ ($("#request-root")).value }));
  const dlg = /** @type {HTMLDialogElement} */ ($("#request-dlg")), reader = rootReader(remote), user = signIn.of(() => remote.kind), writer = remote.writer(user);
  // found: the root as its last check found it, {id, data, literature, files,
  // open}, open whether the site's key reads it (null where the store cannot say), null until one is checked; rootFailed: what the
  // root's row says went wrong, a string or nodes; checking: a check under way; asked: which check is the latest, an older one's answer
  // dropped
  // hidden: whether the root was not found by someone signed in with another company than its store's, who may find it as someone else
  let hidden = false, /** @type {FoundRoot | null} */ found = null, /** @type {string | (string | Node)[] | null} */ rootFailed = null, checking = false, asked = 0;
  const typedRoot = () => /** @type {HTMLInputElement} */ ($("#request-root")).value.trim();
  // the root checked once its typing has rested
  const rest = settle(REST_MS, () => check());
  /** @param {string} t */
  const msg = (t) => { $("#request-msg").textContent = t; };
  /** @param {string} id */
  const folderLink = (id) => remote.sharing.link("folder", id);
  /** @param {string} id */
  const fileLink = (id) => remote.sharing.link("file", id);
  /** @param {string} n */
  const line = (n) => $(`#request-lines [data-line="${n}"]`);
  // the pasted link of a summary whose store names a file by its link, and the root's file it opens, or null
  /** @type {{ link: string, root: string, file: RootItem | null } | null} */
  let opened = null;
  const summaryLink = () => { const l = remote.parse(/** @type {HTMLInputElement} */ ($("#request-summary")).value); return l?.kind === "file" ? l.id : null; };
  // the summary the link names, one of the root's files as the check listed them, or null
  const summary = () => { const l = summaryLink(); return (l && (found?.files.find((f) => f.id === l) ?? (opened?.link === l && opened.root === found?.id ? opened.file : null))) || null; };
  // where the store names a file by its link, the store asked which file that is
  const summaryTyped = work.counting("a new study's summary looked for", async () => {
    draw();
    const link = summaryLink(), root = found;
    if (!root || !link || root.files.some((f) => f.id === link) || opened?.link === link && opened.root === root.id) return;
    const id = await remote.listedAs(link);
    if (summaryLink() !== link || found !== root) return;
    opened = { link, root: root.id, file: root.files.find((f) => f.id === id) ?? null };
    draw();
  });
  const name = () => /** @type {HTMLInputElement} */ ($("#request-name")).value.trim();
  /** @param {string} id */
  const count = (id) => counting(remote.fresh ?? remote, id);
  const rootPasses = () => !!(found?.data && found.literature && found.open);

  // a row's verdict: pass, fail (the words in the error style), or pending (not checked yet); words beside a pass name what passed
  /**
   * @param {string} n
   * @param {"pass" | "fail" | "pending" | "checking"} state
   * @param {...(string | Node)} words
   */
  function verdict(n, state, ...words) {
    line(n).dataset.verdict = state;
    // redrawn whole: one short verdict in place of another
    /** @type {Element} */ (line(n).querySelector(".verdict")).replaceChildren(...words);
  }
  // whether the root can be asked for without a click of the person's first
  const ready = () => signIn.signedIn();
  // signed in, and with another company than the root's store is reached by
  const elsewhere = () => signIn.signedIn() && !user.signedIn();
  // where the person signed in keeps their files, which the form is about until it is given a link
  const theirs = () => systems.orFirst(signIn.with()?.store);
  function draw() {
    const { logo, words } = /** @type {HTMLInputElement} */ ($("#request-root")).value.trim() ? remote : theirs();
    for (const use of line("root").querySelectorAll("use")) if (use.getAttribute("href") !== `#${logo.id}`) use.setAttribute("href", `#${logo.id}`);
    /** @type {HTMLInputElement} */ ($("#request-summary")).placeholder = words.placeholder;
    const passes = { name: !!name(), root: rootPasses(), summary: !!summary() };
    let open = true;
    for (const n of /** @type {const} */ (["name", "root", "summary"])) {
      line(n).dataset.state = !open ? "waiting" : passes[n] ? "passed" : "open";
      /** @type {HTMLInputElement} */ (line(n).querySelector("input")).disabled = !open;
      open &&= passes[n];
    }
    for (const n of ["data", "literature"]) line(n).dataset.state = line("root").dataset.state;
    verdict("name", passes.name ? "pass" : "pending");

    if (checking) verdict("root", "checking");
    else if (rootFailed) verdict("root", "fail", ...[rootFailed].flat());
    else if (!found) verdict("root", "pending");
    else if (found.open === false) verdict("root", "fail", CLOSED);
    else verdict("root", found.open ? "pass" : "pending");
    /** @type {Element} */ (line("root").querySelector(".checking")).toggleAttribute("hidden", !checking);
    $("#request-check").hidden = checking || passes.root || !/** @type {HTMLInputElement} */ ($("#request-root")).value.trim() || (ready() && !found && !rootFailed);
    /** @type {HTMLButtonElement} */ ($("#request-check")).disabled = line("root").dataset.state === "waiting";
    $("#request-share").hidden = !found || found.open !== false;
    const other = $("#request-switch"), its = signIn.opens(remote.kind)?.name;
    other.hidden = !hidden || !elsewhere() || !its;
    if (!other.hidden) other.dataset.help = `The folder may be private. You are signed in with ${signIn.with()?.name}, and it is in ${remote.label}: switch to a ${its} account to look again.`;
    for (const k of /** @type {const} */ (["data", "literature"])) {
      if (!found) verdict(k, "pending"); else if (found[k]) verdict(k, "pass", counted(/** @type {Counted} */ (found.counts[k]), WHAT[k])); else verdict(k, "fail", MISSING[k]);
    }
    const typed = /** @type {HTMLInputElement} */ ($("#request-summary")).value.trim(), doc = summary();
    if (doc) verdict("summary", "pass"); else if (typed && found) verdict("summary", "fail", NOT_IN_ROOT); else verdict("summary", "pending");
    /** @type {HTMLButtonElement} */ ($("#request-send")).disabled = !open;
  }

  function open() {
    msg("");
    /** @type {HTMLInputElement} */ ($("#request-root")).placeholder = theirs().words.folderLink;
    if (/** @type {HTMLInputElement} */ ($("#request-root")).value.trim() && !found && !rootFailed) rootTyped(true); else draw();
    for (const m of document.querySelectorAll("details.menu[open]")) /** @type {HTMLDetailsElement} */ (m).open = false;
    dlg.showModal();
  }

  const rested = () => rest.cancel();
  // the root's field changed: what was found of it is gone, and it is checked once typing rests (at once for a paste), where someone
  // is signed in or the link is of no system the page has; else Check asks them to sign in
  /** @param {boolean} now */
  function rootTyped(now) {
    rested();
    found = null; rootFailed = null; checking = false; hidden = false; asked++;
    draw();
    if (!typedRoot() || (!ready() && !storageAsk(typedRoot(), systems))) return;
    if (now) check(); else rest();
  }

  // whoever is signed in: its store's company asked for in the click that needs it
  /** @param {number} mine */
  async function signedIn(mine) {
    // a person signing in is not the page's work
    try { await signIn.signIn(signIn.opens(remote.kind)?.kind); return true; } catch (e) {
      if (mine === asked && !/** @type {Error & { cancelled?: boolean }} */ (e).cancelled) rootFailed = wordsOf(/** @type {Error} */ (e));
      draw();
      return false;
    }
  }
  async function check() {
    rested();
    const mine = ++asked, link = remote.parse(/** @type {HTMLInputElement} */ ($("#request-root")).value);
    found = null; rootFailed = null; checking = false; hidden = false;
    if (link?.kind !== "folder") { rootFailed = linkRefused(typedRoot(), `That does not look like a ${remote.label} folder link.`, systems); return draw(); }
    if (!ready() && !await signedIn(mine)) return;
    if (mine !== asked) return;
    const unseen = () => { hidden = true; rootFailed = NOT_FOUND; checking = false; draw(); };
    if (elsewhere() && !answersAnyone(remote)) return unseen();
    checking = true; draw();
    // the person checks what they changed in the store just now, so nothing is taken from what the visit read before
    const now = remote.fresh ?? remote;
    try {
      // holds: listing, id, sign-in
      const items = await work.during(now.all(link.id).settle("request.root", {
        ok: (o) => /** @type {RootItem[] | null} */ (o.value),
        missing: (o) => { if (elsewhere()) return null; throw o.error; },
        denied: (o) => { if (elsewhere()) return null; throw o.error; },
        unknown: /** @returns {never} */ (o) => { throw o.error; },
      }), "a new study's root listed");
      if (mine !== asked) return;
      if (!items) return unseen();
      const held = holds(items);
      const [open, data, literature] = await Promise.all([work.during(now.publicly(link.id).settle("request.open", {
        ok: (o) => o.value,
        missing: /** @returns {never} */ (o) => { throw o.error; },
        denied: /** @returns {never} */ (o) => { throw o.error; },
        unknown: /** @returns {never} */ (o) => { throw o.error; },
      }), "whether a new study's root opens by its link"),
        held.data && work.during(count(held.data), "a new study's Data counted"), held.literature && work.during(count(held.literature), "a new study's Literature counted")]);
      if (mine !== asked) return;
      if (open === false && elsewhere()) return unseen();
      found = { id: link.id, ...held, files: items.filter((f) => !f.folder), open, counts: { data, literature } };
    } catch (e) { if (mine !== asked) return; rootFailed = /** @type {Error} */ (e).message; }
    checking = false;
    draw();
    if (rootPasses()) $("#request-summary").focus();
    void summaryTyped();
  }

  // the root shared with anyone with its link to view, as Study Setup's Fix does; a refusal says so on the root's row, with the root's
  // sharing in the store
  const share = work.counting("a new study's root shared by its link", async () => {
    /** @type {HTMLButtonElement} */ ($("#request-share")).disabled = true;
    const root = /** @type {FoundRoot} */ (found);
    // the refusal on the root's row, with the root's sharing in the store
    /** @param {{ message: string }} o */
    const refused = (o) => { rootFailed = [`${o.message}. `, Object.assign(document.createElement("a"), { href: folderLink(root.id), target: "_blank", rel: "noopener", textContent: remote.sharing.open })]; };
    await writer.share(root.id).settle("request.share", {
      ok: ({ value: moved }) => {
        root.open = true; rootFailed = null;
        // opened by another link than the one pasted, which the study is asked for by
        if (moved) { root.id = moved; /** @type {HTMLInputElement} */ ($("#request-root")).value = moved; }
      },
      missing: (o) => refused(o),
      denied: (o) => refused(o),
      unknown: (o) => refused(o),
    });
    /** @type {HTMLButtonElement} */ ($("#request-share")).disabled = false;
    draw();
    if (rootPasses()) $("#request-summary").focus();
  });

  const send = work.counting("a new study asked for", async () => {
    const doc = summary(), by = signIn.email();
    /** @type {HTMLButtonElement} */ ($("#request-send")).disabled = true;
    // the study file is written by someone the store knows alone
    const unwritten = elsewhere(), has = /** @type {FoundRoot} */ (found).files.some((f) => f.name === SETTINGS);
    const wrote = unwritten ? false : await startStudy({ reader, writer, root: /** @type {FoundRoot} */ (found).id, data: /** @type {FoundRoot} */ (found).data, by }).settle("request.start", {
      ok: (o) => o.value,
      missing: (o) => { msg(o.message); return null; },
      denied: (o) => { msg(o.message); return null; },
      changed: (o) => { msg(o.message); return null; },
      unknown: (o) => { msg(o.message); return null; },
    });
    if (wrote === null) { draw(); return; }
    const body = [`Study name: ${name()}`, `Root folder: ${folderLink(/** @type {FoundRoot} */ (found).id)}`, `Data folder: ${folderLink(/** @type {string} */ (/** @type {FoundRoot} */ (found).data))}`, `Literature folder: ${folderLink(/** @type {string} */ (/** @type {FoundRoot} */ (found).literature))}`,
      `Study file: ${unwritten && !has ? `not written, signed in with ${signIn.with()?.name}` : wrote ? "written into the root" : "already in the root, left as it was"}`, `Study summary: ${/** @type {RootItem} */ (doc).name}, ${opened?.file === doc ? opened.link : fileLink(/** @type {RootItem} */ (doc).id)}`, `Requested by: ${by}`].join("\n");
    writeToUs("New study request: " + name(), body);
    for (const f of ["#request-name", "#request-root", "#request-summary"]) /** @type {HTMLInputElement} */ ($(f)).value = "";
    found = null; rootFailed = null;
    dlg.close();
  });

  $("#request-name").oninput = draw;
  $("#request-name").onkeydown = (e) => { if (e.key === "Enter" && !composing(e)) { e.preventDefault(); if (name()) $("#request-root").focus(); } };
  let pasted = false;
  $("#request-root").onpaste = () => { pasted = true; };
  $("#request-root").oninput = () => { rootTyped(pasted); pasted = false; };
  $("#request-root").onkeydown = (e) => { if (e.key === "Enter" && !composing(e)) { e.preventDefault(); check(); } };
  $("#request-check").onclick = check;
  $("#request-switch").onclick = async () => { const mine = asked; if (await signedIn(mine) && mine === asked) check(); };
  $("#request-share").onclick = share;
  $("#request-summary").oninput = summaryTyped;
  $("#request-summary").onkeydown = (e) => { if (e.key === "Enter") e.preventDefault(); };
  $("#request-send").onclick = send;
  dlg.addEventListener("close", () => { rested(); asked++; checking = false; });
  $("#study-request").onclick = open;
  // then once the form is closed, at once where it is: what is typed in it is not taken away
  return { open, closed: (/** @type {() => void} */ then) => { if (dlg.open) dlg.addEventListener("close", then, { once: true }); else then(); } };
}
