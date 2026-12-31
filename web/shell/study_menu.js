// The header's study selector, on both pages (req/shell/study/members): the studies the build lists that the signed-in
// user may see, why one may not be opened here, and the menu that finds one by typing. What it needs of the page it is
// handed: where studies live and how one is opened, the open study, whether the store is not to be asked now (storeUnasked), its
// stage's tag, and, on a page that keeps studies for offline,
// the offline marks (offlineCopy, markOffline, markOf); on the page that manages studies (manages), only those it can manage. Each
// study is shown as the settings file its owner keeps names it, as this
// device last read it (req/shell/study/directory), the list the release wrote standing in until it has.
import { members, readers, offers, released } from "./members.js";
import { kept, keep, usable, overlaid, lacking, differs, valuesOf, listing, refreshed } from "./study_directory.js";
import { work } from "../base/pending.js";
import { redraw } from "../base/redrawn.js";
import { html, setHTML, nodeOf } from "../base/dom.js";
import { addTips } from "../base/tips.js";
/** @import { Query } from "./page.js" */
/** @import { NetworkCalls } from "./network_calls.js" */
/** @import { Account } from "./account.js" */
/** @import { Store } from "../storage/storage.js" */
/** @import { ShownStudy } from "./study_stage.js" */
/** @import { ListedStudy } from "./study_directory.js" */
/** @import { RootedStudy } from "./members.js" */
/** @import { registry } from "../storage/systems.js" */

// a holder showing a study's icon, left as it is while it shows the same study's same icon (req/shell/rendering/no-rebuild)
/** @type {WeakMap<Element, string>} */
const iconShown = new WeakMap();

// what the switcher is handed of its page; offlineCopy, markOffline and markOf come together, on a page that keeps studies for
// offline: M is what marks a row as kept offline, F a study's files as that page keeps them
/**
 * @template {{ id: string }} F
 * @template M
 * @typedef {{ $: Query, calls: NetworkCalls, signIn: Account, systems: ReturnType<typeof registry>, HOME: string, addressOf: (id: string) => string, goTo: (id: string) => void, current: () => Pick<ShownStudy, "id" | "stage" | "title"> | null, storeUnasked: () => boolean, stageTag: (tag: HTMLElement, stage: string | null | undefined) => void, stageHover: (tag: HTMLElement) => void, showStage: () => void, stagePop: HTMLElement, manages?: boolean, offlineCopy?: () => { available(): Promise<Set<string>>, studyFiles(): Promise<F[]> }, markOffline?: (el: Element, what: M, on: boolean) => void, markOf?: (file: F | undefined) => M }} StudyMenuDeps
 */
/** @typedef {{ took: (held: { store: Store }, ids: string[] | null, e?: unknown) => void }} JoinedCalls */
/** @typedef {Pick<ShownStudy, "id" | "stage" | "title">} Shown */

/**
 * @template {{ id: string }} F
 * @template M
 * @param {StudyMenuDeps<F, M>} deps
 */
export function studyMenu({ $, calls, signIn, systems, HOME, addressOf, goTo, current, storeUnasked, stageTag, stageHover, showStage,
  stagePop, manages = false, offlineCopy, markOffline, markOf }) {
  // Who sees a study (shell/study/members): whoever the store lets read its root. The studies the build lists, each with its
  // root's link (null for none), and the ids of those the person can read, asked of each store in one batch request per load; while the
  // token has run out or a store does not answer, its studies are those it last gave this user, and it is one of stale; null while none is known.
  let /** @type {ListedStudy[]} */ listed = [], /** @type {string[] | null} */ memberIds = null, /** @type {Store[]} */ stale = [],
    /** @type {{ key: string, done: Promise<void> } | null} */ asking = null;
  /** @typedef {ReturnType<typeof rooted>[number]} Held */
  const rooted = () => systems.byStore(listed);
  // who a store is read as: its own connection where it has one (req/shell/dropbox/connection), else the person signed in
  const as = (/** @type {Store} */ store) => store.connection ?? signIn;
  const readerOf = (/** @type {Store} */ store) => (store.connection ? store.connection.user()?.email : signIn.email()) ?? null;
  // whether a listed study's store knows who asks
  const known = (/** @type {string} */ id) => {
    const at = systems.ofLink(listed.find((s) => s.id === id)?.root);
    return (at ? as(systems.store(at.system)) : signIn).signedIn();
  };
  async function readMembers() {
    if (storeUnasked()) return;
    const signed = rooted().filter(({ store }) => as(store).signedIn());
    if (!signIn.signedIn() && !signed.length) { asking = null; memberIds = null; stale = []; if (wanted()) readDirectory(); return; }
    const last = /** @type {string[] | null} */ (signIn.learned("members")), ready = signed.filter(({ store }) => as(store).token());
    // the ids of the studies of the stores not asked, or not answering, as last given
    const lastOf = (/** @type {Held[]} */ held) => held.flatMap(({ studies }) => studies).map((s) => s.id).filter((id) => last?.includes(id));
    const unready = signed.filter((h) => !ready.includes(h));
    if (signIn.signedIn() && !signIn.token()) void signIn.signedBackIn("the study list");
    if (!ready.length) { memberIds = last; stale = unready.map(({ store }) => store); return; }
    const key = [...ready.flatMap(({ store }) => [readerOf(store), as(store).token()]), ...listed.map((s) => s.root)].join();
    if (asking?.key !== key) {
      /** @type {Map<Held, string[] | null>} */
      const answers = new Map();
      const heard = () => {
        const failed = ready.filter((h) => !answers.get(h));
        const ids = [...ready.flatMap((h) => answers.get(h) ?? []), ...lastOf([...unready, ...failed])];
        stale = [...unready, ...failed].map(({ store }) => store);
        if (failed.length === ready.length) { memberIds = last; return; }
        memberIds = ids; signIn.learn("members", ids);
      };
      const failed = (/** @type {Held} */ h, /** @type {unknown} */ e) => { console.warn("who may open which study was not read:", e); answers.set(h, null); };
      if (wanted() && !reading && ready.every(open)) {
        // the settings files' listings go in the same batch request; opening a study waits for who may open it, not for the files
        let /** @type {(value?: unknown) => void} */ told;
        const all = new Promise((ok) => { told = ok; });
        readDirectory({ took: (h, ids, e) => {
          const mine = ready.find((r) => r.store === h.store);
          if (mine) { if (ids) answers.set(mine, ids); else failed(mine, e); }
          if (ready.every((r) => answers.has(r))) told();
        } }).catch((e) => { console.warn("the study list was not read:", e); told(); });
        asking = { key, done: all.then(heard) };
      } else asking = { key, done: Promise.all(ready.map((h) => members([h]).then((ids) => { answers.set(h, ids); }, (e) => failed(h, e)))).then(heard) };
    }
    await asking.done;
  }
  // The settings files of the studies with a root read for the list (req/shell/study/directory): each root listed for its file, in
  // one batch request to each store (with whether each root can be read, asked of the same request, the ids of the studies whose root can
  // be handed to joined.took, or null and why where the store did not say), then each file;
  // what they say replaces the device's copy entry by entry, and the switcher is drawn again. One at a time.
  /** @type {Promise<void> | null} */
  let reading = null;
  // whether a store's settings files may be asked for now: one with a connection of its own answers nobody unknown
  const mayRead = (/** @type {Store} */ store) => !storeUnasked() && (as(store).signedIn() ? !!as(store).token() : !store.connection);
  const wanted = () => lacking(rooted().filter(({ store }) => mayRead(store)).flatMap(({ studies }) => studies), usable(kept(), known), known);
  const open = (/** @type {Held} */ { store }) => store.ready && !store.wait.on();
  /**
   * @param {JoinedCalls | null} [joined]
   * @returns {Promise<void>}
   */
  function readDirectory(joined = null) {
    if (reading && !joined) return reading;
    const asked = rooted().filter((h) => mayRead(h.store) && open(h));
    if (!asked.length) return Promise.resolve();
    const signedIn = new Map(asked.map(({ store }) => [store, as(store).signedIn()]));
    const doing = work.during((async () => {
      // one store's failure leaves the others' studies read
      const answers = await Promise.all(asked.map(async (h) => {
        const { store, studies } = h;
        try {
          // holds: listing, id, sign-in
          const got = await store.namedIn(studies.map((s) => listing(s.root)), joined ? studies.map((s) => s.root) : undefined).settle("menu.directory", {
            ok: (o) => o.value,
            missing: /** @returns {never} */ (o) => { throw o.error; },
            denied: /** @returns {never} */ (o) => { throw o.error; },
            unknown: /** @returns {never} */ (o) => { throw o.error; },
          });
          joined?.took(h, readers(studies, got.readable));
          return got.named;
        } catch (e) {
          if (joined) joined.took(h, null, e); else console.warn("the study list was not read:", e);
          return null;
        }
      }));
      let copy = usable(kept(), known);
      for (const [k, { store, studies }] of asked.entries()) {
        const named = answers[k];
        if (named) copy = await refreshed({ remote: store, studies, answers: named, copy, signedIn: !!signedIn.get(store) });
      }
      if (!answers.some(Boolean)) return;
      keep(copy);
      drawStudies();
    })(), "the study list's settings files").finally(() => { reading = null; });
    if (joined) reading = doing; else reading = doing.catch((e) => console.warn("the study list was not read:", e));
    return doing;
  }
  // The study on show's settings file as the page has read it: where it says otherwise than the copy, the copy has it at once and
  // every study is read again; where the copy lacks a study, the read the load makes follows and keeps it
  /**
   * @param {string} id
   * @param {unknown} doc
   */
  function settingsRead(id, doc) {
    const values = valuesOf(doc), copy = usable(kept(), known);
    if (!listed.some((s) => s.id === id && s.root) || wanted() || !differs(copy, id, values)) return;
    keep({ ...kept(), [id]: { ...values, signedIn: known(id) } });
    drawStudies();
    readDirectory().catch((e) => console.warn("the study list was not read:", e));
  }
  // The header's switcher, after GitHub's repository switcher: every study the build lists that the user may see, each a
  // link to its address, found by typing; the arrow keys mark one, Enter opens it. A plain click swaps it in place.
  let /** @type {Promise<void>} */ listFetched = Promise.resolve(), /** @type {Promise<void>} */ listedReady = Promise.resolve();
  function load() {
    listFetched = work.during((async () => {
      try { listed = await (await calls.during("site", "the list of studies", () => fetch(HOME + "studies.json", { cache: "no-cache" }))).json(); } catch (e) { console.warn("no list of studies:", e); }
    })(), "the list of studies read");
    listedReady = (async () => { await listFetched; await readMembers(); drawStudies(); })().catch((e) => console.warn("the study list was not drawn:", e));
  }
  // why a study may not be opened here, or null: signed in, its root is not one the account can read; signed out, its root is members-only
  /**
   * @param {{ id: string, stage?: string | null }} m
   * @returns {Promise<string | null>}
   */
  async function refusal(m) {
    await listFetched;
    if (storeUnasked()) return null;
    const at = systems.ofLink(listed.find((x) => x.id === m.id)?.root);
    if (!at || released(m.stage)) return null;
    const { system, link } = at, store = systems.store(system);
    if (as(store).signedIn()) {
      await listedReady;
      if (!memberIds) return null;
      return memberIds.includes(m.id) ? null : `${readerOf(store)} cannot open this study: ${system.short} does not let that account read it. ${store.connection ? `Connect a ${system.short} account that can.` : "Sign out to see what is open to everyone, or sign in with an account that can."}`;
    }
    // a store that answers nobody unknown is asked once the person has connected to it
    if (store.connection) return null;
    return store.publicly(link.id).settle("menu.open", {
      ok: (o) => (o.value === false ? "That study is not open right now." : null),
      missing: (o) => { console.warn("whether the study is open was not asked:", o.error); return null; },
      denied: (o) => { console.warn("whether the study is open was not asked:", o.error); return null; },
      unknown: (o) => { console.warn("whether the study is open was not asked:", o.error); return null; },
    });
  }
  function drawStudies() {
    // the study on show is listed by its name and stage as the page reads them from its own settings file, the others by the copy this
    // device keeps of theirs, the release's list standing in for one it lacks (req/shell/study/directory)
    const shownId = current()?.id;
    const drawn = overlaid(listed, usable(kept(), known)).map((s) => (s.id === shownId ? { ...s, ...(/** @type {Shown} */ (current()).stage ? { stage: /** @type {Shown} */ (current()).stage } : {}), ...(/** @type {Shown} */ (current()).title ? { title: /** @type {Shown} */ (current()).title } : {}) } : s));
    $("#study-stale").hidden = !(stale.length && memberIds);
    $("#study-stale").textContent = `The list is as ${stale.map((store) => store.short).join(" and ")} last said.`;
    const list = $("#study-list"), shown = drawn.filter((s) => offers(s, { signedIn: known(s.id), ids: memberIds, manages })).map(rowOf);
    shown.forEach((a, k) => { if (list.children[k] !== a) list.insertBefore(a, list.children[k] ?? null); });
    while (list.children.length > shown.length) /** @type {Element} */ (list.lastElementChild).remove();
    for (const id of rowsOf.keys()) if (!shown.some((a) => a.dataset.id === id)) rowsOf.delete(id);
    markCurrent();
    // drawn while the menu is open, the rows are those its search finds, the offline marks theirs again
    if (/** @type {HTMLDetailsElement} */ ($("#study-menu")).open) { filterStudies(); markOfflineRows(); }
    if (current()) showStage();
  }
  // each listed study's row, kept while the study stays listed and changed only where it differs (req/shell/rendering/no-rebuild):
  // its icon loads again only when the study's icon is another
  /** @type {Map<string, { a: HTMLAnchorElement, icon: string | undefined }>} */
  const rowsOf = new Map();
  /** @param {ListedStudy} s */
  function rowOf(s) {
    let row = rowsOf.get(s.id);
    if (!row) {
      const a = document.createElement("a");
      a.dataset.id = s.id;
      setHTML(a, html`<span class="name"></span><span class="stage-tag"></span>`);
      a.prepend(...studyIcon(s.id, s.icon));
      stageHover(/** @type {HTMLElement} */ (a.querySelector(".stage-tag")));
      a.onclick = (e) => {
        if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault(); goTo(s.id);
      };
      a.onmouseenter = () => mark(a);
      row = { a, icon: s.icon };
      rowsOf.set(s.id, row);
    } else if (row.icon !== s.icon) {
      // the icon is what stands before the name: the generic glyph and the image
      while (row.a.firstElementChild && !row.a.firstElementChild.matches(".name")) row.a.firstElementChild.remove();
      row.a.prepend(...studyIcon(s.id, s.icon));
      row.icon = s.icon;
    }
    const { a } = row, href = addressOf(s.id), name = /** @type {Element} */ (a.querySelector(".name"));
    if (a.getAttribute("href") !== href) a.href = href;
    if (name.textContent !== s.title) name.textContent = s.title;
    stageTag(/** @type {HTMLElement} */ (a.querySelector(".stage-tag")), s.stage);
    return a;
  }
  // a new copy of the page's own icon n
  /** @param {string} n */
  const glyph = (n) => {
    const svg = /** @type {Element} */ (nodeOf(html`<svg class="${n}-icon" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"></svg>`));
    svg.append(...$(`#icons .${n}`).cloneNode(true).childNodes);
    return svg;
  };
  // a study's own icon (its study.json's, relative to its folder), the generic one standing while it is missing or fails to load
  /**
   * @param {string} id
   * @param {string} [icon]
   * @returns {Element[]}
   */
  function studyIcon(id, icon) {
    const generic = glyph("study");
    if (!icon) return [generic];
    const img = Object.assign(new Image(16, 16), { className: "study-icon", alt: "", hidden: true });
    // on the image that loads, the one a redraw kept or this one: the generic glyph beside it is hidden once it shows
    img.onload = (e) => { const i = /** @type {HTMLImageElement} */ (e.target); i.hidden = false; i.parentNode?.querySelector(":scope > svg")?.setAttribute("hidden", ""); };
    img.onerror = (e) => /** @type {HTMLImageElement} */ (/** @type {Event} */ (e).target).remove();
    img.src = new URL(`../studies/${id}/${icon}`, location.origin + HOME).href;
    return [generic, img];
  }
  /**
   * @param {Element} holder
   * @param {string} id
   * @param {string} [icon]
   */
  function showIcon(holder, id, icon) {
    const key = icon ? `${id}/${icon}` : "";
    if (iconShown.get(holder) === key) return;
    iconShown.set(holder, key);
    redraw(holder, ...studyIcon(id, icon));
  }
  const rows = () => [.../** @type {HTMLCollectionOf<HTMLAnchorElement>} */ ($("#study-list").children)].filter((a) => !a.hidden);
  /** @param {Element | null | undefined} a */
  function mark(a) { for (const r of $("#study-list").children) r.classList.toggle("active", r === a); }
  function markCurrent() {
    for (const a of /** @type {HTMLCollectionOf<HTMLAnchorElement>} */ ($("#study-list").children)) {
      if (a.dataset.id === current()?.id) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    }
  }
  function filterStudies() {
    const q = /** @type {HTMLInputElement} */ ($("#study-search")).value.trim().toLowerCase();
    for (const a of /** @type {HTMLCollectionOf<HTMLAnchorElement>} */ ($("#study-list").children)) a.hidden = !!q && !/** @type {Element} */ (a.querySelector(".name")).textContent.toLowerCase().includes(q);
    // on the page that manages studies, a visitor signed out is offered none until they sign in
    const none = manages && !q && !signIn.signedIn() && !memberIds ? "Sign in to see your studies" : "No study matches.";
    if ($("#study-none").textContent !== none) $("#study-none").textContent = none;
    $("#study-none").hidden = rows().length > 0;
    mark(rows().find((a) => a.hasAttribute("aria-current")) || rows()[0]);
  }
  function markOfflineRows() {
    if (offlineCopy) work.during(Promise.all([offlineCopy().available(), offlineCopy().studyFiles()]), "the studies available offline found").then(([ids, files]) => {
      for (const a of /** @type {HTMLCollectionOf<HTMLAnchorElement>} */ ($("#study-list").children)) /** @type {NonNullable<typeof markOffline>} */ (markOffline)(a, /** @type {NonNullable<typeof markOf>} */ (markOf)(files.find((s) => s.id === a.dataset.id)), ids.has(/** @type {string} */ (a.dataset.id)));
    }, () => {});
  }
  $("#study-menu").addEventListener("toggle", () => {
    // the marks say what is available offline as the menu opens, so a closed menu holds none
    if (!/** @type {HTMLDetailsElement} */ ($("#study-menu")).open) { mark(null); for (const m of $("#study-list").querySelectorAll(".offline-mark")) m.remove(); if (stagePop.matches(":popover-open")) stagePop.hidePopover(); return; }
    markOfflineRows();
    /** @type {HTMLInputElement} */ ($("#study-search")).value = ""; filterStudies(); $("#study-search").focus();
  });
  $("#study-search").oninput = filterStudies;
  $("#study-search").onkeydown = (e) => {
    const list = rows(), at = list.findIndex((a) => a.classList.contains("active"));
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (list.length) mark(list[(at + (e.key === "ArrowDown" ? 1 : list.length - 1)) % list.length]);
    } else if (e.key === "Enter") {
      e.preventDefault(); const a = list[at] || list[0]; if (a) goTo(/** @type {string} */ (a.dataset.id));
    } else if (e.key === "Escape") {
      /** @type {HTMLDetailsElement} */ ($("#study-menu")).open = false; $("#study-menu summary").focus();
    }
  };

  return { load, refusal, readMembers, settingsRead, draw: drawStudies, studyIcon, showIcon, markCurrent,
    get listed() { return listed; }, get memberIds() { return memberIds; }, get listedReady() { return listedReady; } };
}

// its tips in the empty viewer (req/shell/image/tips)
addTips([
  { n: 25, title: "A study of your own", text: "Have images and a question to ask of them? Add my Study is at the end of the study switcher, the study's name at the top left.", show: "#study-menu > summary", link: { words: "Add my Study", opens: "#study-request" }, demo: "addstudy" },
  { n: 26, for: "owners", title: "How a study looks", text: "A study's owner sets the colours and widths drawn over its images in Study Setup, under Tagging settings, Model view and Areas, with live pictures.", link: { words: "Study Setup", opens: "#open-setup" }, demo: "looks" },
  { n: 27, for: "owners", title: "Tag a whole folder", text: "In Study Setup, a tag put on a folder applies to every image in it.", link: { words: "Study Setup", opens: "#open-setup" }, demo: "tagfolder" },
  { n: 28, for: "owners", title: "Hide, don't delete", text: "A study's owner can hide an image from the study's members in Study Setup, and it stays in place.", link: { words: "Study Setup", opens: "#open-setup" }, demo: "hide" },
]);
