// The header's study selector, on both pages (req/shell/study/members): the studies of the person's own list
// (req/shell/study/own-list) whose root they can read, after the site's own study with no root, why one may not be opened here,
// and the menu that finds one by typing. What it needs of the page it is handed: where studies live and how one is opened, the open
// study, whether the store is not to be asked now (storeUnasked), its stage's tag, and, on a page that keeps studies for offline,
// the offline marks (offlineCopy, markOffline, markOf); on the page that manages studies (manages), only those it can manage. Each
// study is shown as the settings file its owner keeps names it, as this
// device last read it (req/shell/study/directory), the list the release wrote standing in until it has.
import { members, readers, offers, released } from "./members.js";
import { kept, keep, usable, overlaid, lacking, differs, valuesOf, listing, refreshed } from "./study_directory.js";
import { isListed, keyOf, rootOf, studyAt } from "./study_key.js";
import { listed, onShow, removed } from "./study_list.js";
import { STUDIES } from "../base/follows.js";
import { work } from "../base/pending.js";
import { answersAnyone } from "../storage/store_facts.js";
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
 * @typedef {{ $: Query, calls: NetworkCalls, signIn: Account, systems: ReturnType<typeof registry>, HOME: string, addressOf: (id: string) => string, goTo: (id: string) => void, current: () => Pick<ShownStudy, "id" | "root" | "stage" | "title"> | null, storeUnasked: () => boolean, stageTag: (tag: HTMLElement, stage: string | null | undefined) => void, stageHover: (tag: HTMLElement) => void, showStage: () => void, stagePop: HTMLElement, manages?: boolean, offlineCopy?: () => { available(): Promise<Set<string>>, studyFiles(): Promise<F[]> }, markOffline?: (el: Element, what: M, on: boolean) => void, markOf?: (file: F | undefined) => M }} StudyMenuDeps
 */
// a store's studies to ask about: those of the list, whose settings files are read, and every one asked whether its root can be read
/** @typedef {{ store: Store, studies: RootedStudy[] }} Held */
/** @typedef {{ held: Held[], took: (held: { store: Store }, ids: string[] | null, e?: unknown) => void }} JoinedCalls */
/** @typedef {Pick<ShownStudy, "id" | "root" | "stage" | "title">} Shown */

/**
 * @template {{ id: string }} F
 * @template M
 * @param {StudyMenuDeps<F, M>} deps
 */
export function studyMenu({ $, calls, signIn, systems, HOME, addressOf, goTo, current, storeUnasked, stageTag, stageHover, showStage,
  stagePop, manages = false, offlineCopy, markOffline, markOf }) {
  // the studies the site ships, whose list the release wrote, each with its root's link (null for none)
  let /** @type {ListedStudy[]} */ shipped = [];
  // the link to a study's root, by its key
  const linkOf = (/** @type {string} */ key) => (isListed(key) ? shipped.find((s) => s.id === key)?.root : rootOf(key, systems)?.link) ?? null;

  // The person's own list (req/shell/study/own-list), as the page's key holds it now: the account's, or this computer's with nobody
  // signed in.
  const keptList = () => { try { return localStorage.getItem(STUDIES); } catch { return null; } };
  /** @param {string} is */
  function keepList(is) {
    if (is === keptList()) return;
    try { localStorage.setItem(STUDIES, is); } catch { return; /* private mode: no list */ }
    signIn.recorded(STUDIES);
  }
  // the study on show and when it was opened, which adds it to the list over any removal from before then, unless the person has
  // taken it off here since (off)
  let /** @type {{ id: string, at: number, off?: true } | null} */ shown = null;
  function enlist() {
    if (shown && !shown.off && current()?.id === shown.id) keepList(onShow(keptList(), shown.id, shown.at, Date.now()));
  }
  // its studies, as the site ships them, and one of any other root as the copy of its settings file says it is: its name until that
  // says one is that of the study whose code it runs, or else its storage system's, its key being a link that may open
  // it; one the site no longer ships is not among them
  /** @returns {ListedStudy[]} */
  function entries() {
    const copy = usable(kept(), known);
    return listed(keptList()).flatMap((key) => {
      const ships = shipped.find((s) => s.id === (isListed(key) ? key : copy[key]?.code)), root = linkOf(key);
      if (isListed(key)) return ships?.root ? [ships] : [];
      return root ? [{ id: key, title: ships?.title ?? systems.ofLink(root)?.system.label ?? "", stage: null, icon: ships?.icon, root, code: copy[key]?.code }] : [];
    });
  }

  // Who sees a study (shell/study/members): whoever the store lets read its root. Of each study asked about, whether the person
  // can, asked of each store in one batch request per load, over the list and the study the address names; while the token has run
  // out or a store does not answer, what it last said of its studies to this user stands, and it is one of stale; null before any answer.
  let /** @type {Map<string, boolean> | null} */ said = null, /** @type {Store[]} */ stale = [],
    /** @type {{ who: string, ids: Set<string>, done: Promise<void> } | null} */ asking = null;
  // who a store is read as: the person signed in, where their account opens its files
  const as = (/** @type {Store} */ store) => signIn.of(store.kind);
  // whether a study's store knows who asks
  const known = (/** @type {string} */ id) => {
    const at = systems.ofLink(linkOf(id));
    return at ? as(systems.store(at.system)).signedIn() : signIn.signedIn();
  };
  // the key of the study the address names, however it names it; null for none
  const addressed = () => {
    const given = studyAt(location, HOME);
    if (!given || isListed(given)) return given;
    const at = rootOf(given, systems);
    return at && (shipped.find((s) => { const of = systems.ofLink(s.root); return of?.system === at.system && of.link.id === at.id; })?.id ?? keyOf(at.system, at.id));
  };
  // what each store last said to this user; null where none ever did
  /** @returns {Map<string, boolean> | null} */
  const lastSaid = () => {
    const can = /** @type {string[] | null} */ (signIn.learned("members")), cannot = /** @type {string[] | null} */ (signIn.learned("barred"));
    return can && new Map([...(cannot ?? []).map((id) => /** @type {const} */ ([id, false])), ...can.map((id) => /** @type {const} */ ([id, true]))]);
  };
  // opening: the study about to open, where the address may name another by now
  /** @param {string} [opening] */
  async function readMembers(opening) {
    if (storeUnasked()) return;
    await shippedRead();
    if (!signIn.signedIn()) {
      asking = null; said = null; stale = [];
      // what the last person signed in could read is not kept for whoever is here now
      const all = kept(), mine = usable(all, known);
      if (Object.keys(mine).length < Object.keys(all).length) keep(mine);
      if (wanted().length) readDirectory();
      return;
    }
    const asks = entries();
    for (const id of [addressed(), opening]) if (id && !asks.some((s) => s.id === id)) asks.push({ id, title: "", stage: null, root: linkOf(id) });
    const signed = systems.byStore(asks).filter(({ store }) => as(store).signedIn());
    const ready = signed.filter(({ store }) => as(store).token()), unready = signed.filter((h) => !ready.includes(h)), last = lastSaid();
    for (const { store } of unready) void as(store).signedBackIn("the study list");
    if (!ready.length) { said = last ?? new Map(); stale = last ? unready.map(({ store }) => store) : []; return; }
    const who = ready.flatMap(({ store }) => [as(store).whose(), as(store).token()]).join();
    // one batch a load: after it only a study to open, or one to read the name of, that it did not ask about has it asked again. Another that
    // joined the list since is offered, and asked about as it opens
    const due = new Set([addressed(), opening, ...wanted().map((s) => s.id)]);
    if (asking?.who !== who || ready.some(({ studies }) => studies.some((s) => due.has(s.id) && !asking?.ids.has(s.id)))) {
      /** @type {Map<Held, string[] | null>} */
      const answers = new Map();
      const heard = () => {
        // another asked since: theirs is the answer to keep
        if (asking?.who !== who) return;
        const failed = ready.filter((h) => !answers.get(h)), before = lastSaid();
        stale = before ? [...unready, ...failed].map(({ store }) => store) : [];
        said = new Map(before ?? []);
        for (const h of ready) { const ids = answers.get(h); if (ids) for (const s of h.studies) said.set(s.id, ids.includes(s.id)); }
        if (failed.length === ready.length) return;
        for (const [name, yes] of /** @type {const} */ ([["members", true], ["barred", false]])) signIn.learn(name, [...said].filter(([, can]) => can === yes).map(([id]) => id));
      };
      const failed = (/** @type {Held} */ h, /** @type {unknown} */ e) => { console.warn("who may open which study was not read:", e); answers.set(h, null); };
      const ids = new Set(ready.flatMap(({ studies }) => studies.map((s) => s.id)));
      if (wanted().length && !reading && ready.every(open)) {
        // the settings files' listings go in the same batch request; opening a study waits for who may open it, not for the files
        let /** @type {(value?: unknown) => void} */ told;
        const all = new Promise((ok) => { told = ok; });
        readDirectory({ held: ready, took: (h, ids, e) => {
          const mine = ready.find((r) => r.store === h.store);
          if (mine) { if (ids) answers.set(mine, ids); else failed(mine, e); }
          if (ready.every((r) => answers.has(r))) told();
        } }).catch((e) => { console.warn("the study list was not read:", e); told(); });
        asking = { who, ids, done: all.then(heard) };
      } else asking = { who, ids, done: Promise.all(ready.map((h) => members([h]).then((ids) => { answers.set(h, ids); }, (e) => failed(h, e)))).then(heard) };
    }
    for (let one = null; one !== asking;) { one = asking; await one?.done; }
  }
  // The settings files of the list's studies read (req/shell/study/directory): each root listed for its file, in
  // one batch request to each store (with whether each root of joined.held can be read, asked of the same request, the ids of the studies
  // whose root can be handed to joined.took, or null and why where the store did not say), then each file;
  // what they say replaces the device's copy entry by entry, and the switcher is drawn again. One at a time.
  /** @type {Promise<void> | null} */
  let reading = null;
  // whether a store's settings files may be asked for now: some answer nobody unknown
  const mayRead = (/** @type {Store} */ store) => !storeUnasked() && (as(store).signedIn() ? !!as(store).token() : answersAnyone(store));
  // the list's studies the copy has nothing of for this visitor, but for the one on show or coming in, whose file the page reads itself
  const wanted = () => {
    const copy = usable(kept(), known), own = [current()?.id, addressed()];
    return systems.byStore(entries()).filter(({ store }) => mayRead(store)).flatMap(({ studies }) => studies).filter((s) => !own.includes(s.id) && lacking([s], copy, known));
  };
  const open = (/** @type {Held} */ { store }) => store.ready && !store.wait.on();
  /**
   * @param {JoinedCalls | null} [joined]
   * @returns {Promise<void>}
   */
  function readDirectory(joined = null) {
    if (reading && !joined) return reading;
    const asked = systems.byStore(entries()).filter((h) => mayRead(h.store) && open(h));
    if (!asked.length) return Promise.resolve();
    const signedIn = new Map(asked.map(({ store }) => [store, as(store).signedIn()]));
    const doing = work.during((async () => {
      // one store's failure leaves the others' studies read
      const answers = await Promise.all(asked.map(async (h) => {
        const { store, studies } = h, all = joined?.held.find((j) => j.store === store)?.studies ?? [];
        try {
          // holds: listing, id, sign-in
          const got = await store.namedIn(studies.map((s) => listing(s.root)), joined ? all.map((s) => s.root) : undefined).settle("menu.directory", {
            ok: (o) => o.value,
            missing: /** @returns {never} */ (o) => { throw o.error; },
            denied: /** @returns {never} */ (o) => { throw o.error; },
            unknown: /** @returns {never} */ (o) => { throw o.error; },
          });
          joined?.took(h, readers(all, got.readable));
          return got.named;
        } catch (e) {
          if (joined) joined.took(h, null, e); else console.warn("the study list was not read:", e);
          return null;
        }
      }));
      for (const [k, { store, studies }] of asked.entries()) {
        const named = answers[k];
        if (!named) continue;
        const read = await refreshed({ remote: store, studies, answers: named, copy: usable(kept(), known), signedIn: !!signedIn.get(store) });
        // beside what else the page has learned meanwhile
        keep({ ...usable(kept(), known), ...Object.fromEntries(studies.map(({ id }) => [id, read[id]])) });
      }
      if (!answers.some(Boolean)) return;
      drawStudies();
    })(), "the study list's settings files").finally(() => { reading = null; });
    if (joined) reading = doing; else reading = doing.catch((e) => console.warn("the study list was not read:", e));
    return doing;
  }
  // The study on show's settings file as the page has read it, kept where the copy has nothing of it for this visitor; where it says
  // otherwise than the copy, the copy has it at once and every study of the list is read again
  /**
   * @param {string} id
   * @param {unknown} doc
   */
  function settingsRead(id, doc) {
    const values = valuesOf(doc), copy = usable(kept(), known), signedIn = known(id);
    if (!linkOf(id)) return;
    const had = copy[id], other = differs(copy, id, values);
    if (!other && !!had.signedIn === signedIn) return;
    keep({ ...copy, [id]: { ...values, signedIn } });
    if (!other) return;
    drawStudies();
    if (had) readDirectory().catch((e) => console.warn("the study list was not read:", e));
  }
  // The header's switcher, after GitHub's repository switcher: every study offered, each a
  // link to its address, found by typing; the arrow keys mark one, Enter opens it. A plain click swaps it in place.
  let /** @type {Promise<void> | null} */ listFetched = null, /** @type {Promise<void>} */ listedReady = Promise.resolve();
  const shippedRead = () => (listFetched ??= work.during((async () => {
    try { shipped = await (await calls.during("site", "the list of studies", () => fetch(HOME + "studies.json", { cache: "no-cache" }))).json(); } catch (e) { console.warn("no list of studies:", e); }
  })(), "the list of studies read"));
  function load() {
    listedReady = readMembers().then(async () => { await shippedRead(); drawStudies(); }).catch((e) => console.warn("the study list was not drawn:", e));
  }
  // why a study may not be opened here, or null: signed in, its root is not one the account can read; signed out, its root is members-only
  /**
   * @param {{ id: string, stage?: string | null }} m
   * @returns {Promise<string | null>}
   */
  async function refusal(m) {
    await shippedRead();
    if (storeUnasked()) return null;
    const at = systems.ofLink(linkOf(m.id));
    if (!at) return null;
    const { system, link } = at, store = systems.store(system);
    if (released(m.stage)) {
      // it opens whatever the answer, which says who is a member of it
      if (as(store).signedIn()) work.during(readMembers(m.id), "who may open the study read").catch((e) => console.warn("who may open which study was not read:", e));
      return null;
    }
    if (as(store).signedIn()) {
      await listedReady;
      await readMembers(m.id);
      // one no store has said anything of opens, and its own reads say what they meet
      return said?.get(m.id) !== false ? null : `${as(store).email()} cannot open this study: ${system.short} does not let that account read it. Sign out to see what is open to everyone, or sign in with an account that can.`;
    }
    // a store that answers nobody unknown is asked once the person has signed in with it
    if (!answersAnyone(store)) return null;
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
    const on = current();
    const drawn = overlaid(entries(), usable(kept(), known)).map((s) => (s.id === on?.id ? { ...s, ...(on.stage ? { stage: on.stage } : {}), ...(on.title ? { title: on.title } : {}) } : s));
    $("#study-stale").hidden = !stale.length;
    $("#study-stale").textContent = `The list is as ${stale.map((store) => store.short).join(" and ")} last said.`;
    const list = $("#study-list"), offered = [...shipped.filter((s) => !s.root), ...drawn].filter((s) => offers(s, { signedIn: known(s.id), said, manages })).map(rowOf);
    for (const [id, { el }] of rowsOf) if (!offered.includes(el)) { el.remove(); rowsOf.delete(id); }
    offered.forEach((el, k) => { if (list.children[k] !== el) list.insertBefore(el, list.children[k] ?? null); });
    markCurrent();
    // drawn while the menu is open, the rows are those its search finds, the offline marks theirs again
    if (/** @type {HTMLDetailsElement} */ ($("#study-menu")).open) { filterStudies(); markOfflineRows(); }
    if (current()) showStage();
  }
  // the study on show open from now: on the person's list with it, where it has a root, and so in the switcher
  function opened() {
    const on = current();
    // one come in again on other code was opened when it first came in
    if (!on?.root) shown = null; else if (shown?.id !== on.id) shown = { id: on.id, at: Date.now() };
    enlist();
    drawStudies();
  }
  // the list replaced by another copy of it: the account's as its file is read or someone signs in, this computer's as they sign out,
  // which a study of the account's does not join
  function relisted() {
    if (signIn.signedIn()) enlist();
    work.during(readMembers().then(drawStudies), "the study list drawn").catch((e) => console.warn("the study list was not drawn:", e));
  }
  // A study taken off the list, once the person has said so (req/shell/study/own-list). One on show stays on show, without its row.
  const ask = /** @type {HTMLDialogElement} */ ($("#unlist-dlg"));
  let /** @type {string | null} */ leaving = null;
  /** @param {string} id @param {string} title */
  function askToRemove(id, title) {
    leaving = id;
    $("#unlist-dlg-title").textContent = `Remove ${title} from your list?`;
    ask.showModal();
  }
  // a press in the prompt is none outside the menu, which would close it
  ask.addEventListener("click", (e) => e.stopPropagation());
  $("#unlist-dlg-cancel").onclick = () => ask.close();
  $("#unlist-dlg-go").onclick = () => {
    ask.close();
    if (!leaving) return;
    if (shown?.id === leaving) shown.off = true;
    keepList(removed(keptList(), leaving, Date.now()));
    drawStudies();
  };
  // each listed study's row, kept while the study stays listed and changed only where it differs (req/shell/rendering/no-rebuild):
  // its icon loads again only when the study's icon is another
  /** @type {Map<string, { el: HTMLElement, a: HTMLAnchorElement, icon: string }>} */
  const rowsOf = new Map();
  // the study of the site's whose folder holds its icon
  const codeOf = (/** @type {ListedStudy} */ { id, code }) => (isListed(id) ? id : code ?? id);
  /** @param {ListedStudy} s */
  function rowOf(s) {
    let row = rowsOf.get(s.id);
    // each study's icon goes by the same file name in its own folder
    const icon = s.icon ? `${codeOf(s)}/${s.icon}` : "";
    if (!row) {
      const a = document.createElement("a");
      a.dataset.id = s.id;
      setHTML(a, html`<span class="name"></span><span class="stage-tag"></span>`);
      a.prepend(...studyIcon(codeOf(s), s.icon));
      stageHover(/** @type {HTMLElement} */ (a.querySelector(".stage-tag")));
      a.onclick = (e) => {
        if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault(); goTo(s.id);
      };
      const el = document.createElement("div");
      el.append(a);
      el.onmouseenter = () => mark(a);
      if (s.root) {
        const x = Object.assign(document.createElement("button"), { type: "button", textContent: "×", ariaLabel: "Remove from my list" });
        x.dataset.help = "Remove from my list"; x.dataset.log = "unlist-study";
        x.onclick = () => askToRemove(s.id, /** @type {string} */ (/** @type {Element} */ (a.querySelector(".name")).textContent));
        el.append(x);
      }
      row = { el, a, icon };
      rowsOf.set(s.id, row);
    } else if (row.icon !== icon) {
      // the generic glyph stays where it is, and shows until the new icon has loaded
      const generic = /** @type {Element} */ (row.a.querySelector(":scope > svg")), [, img] = studyIcon(codeOf(s), s.icon);
      row.a.querySelector(":scope > img")?.remove();
      generic.removeAttribute("hidden");
      if (img) generic.after(img);
      row.icon = icon;
    }
    const { el, a } = row, href = addressOf(s.id), name = /** @type {Element} */ (a.querySelector(".name"));
    if (a.getAttribute("href") !== href) a.href = href;
    if (name.textContent !== s.title) name.textContent = s.title;
    stageTag(/** @type {HTMLElement} */ (a.querySelector(".stage-tag")), s.stage);
    return el;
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
  const links = () => [...$("#study-list").querySelectorAll("a")];
  const rows = () => links().filter((a) => !a.hidden);
  /** @param {Element | null | undefined} a */
  function mark(a) { for (const r of links()) r.classList.toggle("active", r === a); }
  function markCurrent() {
    for (const a of links()) {
      if (a.dataset.id === current()?.id) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    }
  }
  function filterStudies() {
    const q = /** @type {HTMLInputElement} */ ($("#study-search")).value.trim().toLowerCase();
    for (const a of links()) a.hidden = !!q && !/** @type {Element} */ (a.querySelector(".name")).textContent.toLowerCase().includes(q);
    // on the page that manages studies, a visitor signed out is offered none until they sign in
    const none = manages && !q && !signIn.signedIn() ? "Sign in to see your studies" : "No study matches.";
    if ($("#study-none").textContent !== none) $("#study-none").textContent = none;
    $("#study-none").hidden = rows().length > 0;
    mark(rows().find((a) => a.hasAttribute("aria-current")) || rows()[0]);
  }
  function markOfflineRows() {
    if (offlineCopy) work.during(Promise.all([offlineCopy().available(), offlineCopy().studyFiles()]), "the studies available offline found").then(([ids, files]) => {
      for (const a of links()) /** @type {NonNullable<typeof markOffline>} */ (markOffline)(a, /** @type {NonNullable<typeof markOf>} */ (markOf)(files.find((s) => s.id === a.dataset.id)), ids.has(/** @type {string} */ (a.dataset.id)));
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

  return { load, refusal, readMembers, settingsRead, opened, relisted, draw: drawStudies, studyIcon, showIcon, markCurrent,
    // the studies the site ships, once their list is read; empty where it could not be
    shipped: () => shippedRead().then(() => shipped),
    get memberIds() { return said && [...said].filter(([, can]) => can).map(([id]) => id); }, get listedReady() { return listedReady; } };
}

// its tips in the empty viewer (req/shell/image/tips)
addTips([
  { n: 25, title: "A study of your own", text: "Have images and a question to ask of them? Add my Study is at the end of the study switcher, the study's name at the top left.", show: "#study-menu > summary", link: { words: "Add my Study", opens: "#study-request" }, demo: "addstudy" },
  { n: 26, for: "owners", title: "How a study looks", text: "A study's owner sets the colours and widths drawn over its images in Study Setup, under Tagging settings, Model view and Areas, with live pictures.", link: { words: "Study Setup", opens: "#open-setup" }, demo: "looks" },
  { n: 28, for: "owners", title: "Hide, don't delete", text: "A study's owner can hide an image from the study's members in Study Setup, and it stays in place.", link: { words: "Study Setup", opens: "#open-setup" }, demo: "hide" },
]);
