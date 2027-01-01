// Study Setup's sharing (req/setup/sharing-check, req/setup/permissions): what a study's stage needs of its sharing in the store, the
// corrections that make it so, and who holds which of the three levels. The rules and the reading of the levels are plain
// functions of what the store lists (permissions); the panel draws them and changes one item's sharing only when the owner
// presses that correction's Fix and confirms, shown the item's sharing before and after.
"use strict";
import { CONNECTION } from "../base/connection.js";
import { work } from "../base/pending.js";
import { el } from "../base/dom.js";
import { STAGES, NAME, stageOf } from "../shell/stages.js";
import { redraw } from "../base/redrawn.js";
import { mailTo } from "../shell/write_to_us.js";
/** @import { Stage } from "../shell/stages.js" */
/** @import { Sharing } from "../storage/store_contract.js" */
/** @import { Store } from "../storage/storage.js" */
/** @import { Lent, SetupStudy } from "./setup_parts.js" */

/**
 * An item whose sharing the stage rules: the root, a data folder, the settings file or the index file; data true on a root that is
 * itself a listed data folder; shared who it is shared with, null where it could not be read
 * @typedef {"root" | "data" | "file" | "index"} ItemKind
 */
/** @typedef {{ kind: ItemKind, id: string, label: string, name?: string, data?: boolean, shared: Sharing | null }} SharedItem */
/**
 * What the store says of changing sharing there
 * @typedef {Store["sharing"]} StoreSharing
 */
/**
 * How a correction is made: by the site, or asked of a person
 * @typedef {"share" | "unshare" | "ask"} How
 */
/**
 * A correction the stage asks; narrows: the link stays, to read alone; address: the link to take off is the one the study is found by
 * @typedef {{ key: string, kind: ItemKind, id: string, label: string, link: string, how: How, change: string, why: string, picture: keyof StoreSharing["pictures"] | null, permission?: string, narrows?: boolean, address?: boolean }} Correction
 */
/**
 * A person named on the root or the data folders, and which levels they hold
 * @typedef {{ email: string, name: string | null, sees: boolean, submits: { of: number, holds: number } | null, manages: boolean }} Holder
 */

export { STAGES, stageOf };

// per stage: how the root is shared, and whether people annotate (someone but the link must write each data folder). Before Review the
// root is for named people; from Review on the study opens by its address. In every stage the items below are readable by link
/** @type {Record<Stage, { root: "named" | "link", annotating: boolean }>} */
export const RULES = {
  Setup: { root: "named", annotating: true },
  Develop: { root: "named", annotating: true },
  Analyze: { root: "named", annotating: true },
  Review: { root: "link", annotating: false },
  Public: { root: "link", annotating: false },
};
const BY_LINK = ["data", "file", "index"];
/** @type {Partial<Record<ItemKind, "file">>} */
const LINK_KIND = { index: "file" };
const isData = (/** @type {SharedItem} */ it) => it.kind === "data" || it.data;

const WHY = {
  named: `Before ${NAME.Review} the root is for the study's named people: anyone with a link could open its files.`,
  link: `From ${NAME.Review} on the study opens by its address, so its root is shared by link.`,
  linked: "Visitors and the lab read it with no sign-in, so it is shared by link.",
  writer: "In this stage people submit models: someone besides the link must be able to add files to this folder.",
  linkEdit: "may edit it, which no stage allows: the link may only let them view it.",
  unread: "This account may not read its sharing from here, so the page cannot check it.",
};

// The corrections the stage's rules ask of items [{kind: root | data | file | index, id, label, shared, data}], data true on a root that
// is itself a listed data folder, shared who the item is shared with or null where it could not be read. Each is {key, kind, id, label, link,
// change, why, how: "share" | "unshare" | "ask", permission, picture}; "ask" ones the site cannot make. An item absent from items has none.
/**
 * @param {Stage} stage
 * @param {readonly SharedItem[]} items
 * @param {Pick<StoreSharing, "link" | "check" | "general" | "apart">} sharing
 * @returns {Correction[]}
 */
export function corrections(stage, items, sharing) {
  const rule = RULES[stage] || RULES.Develop, /** @type {Correction[]} */ out = [];
  for (const it of items) {
    // an item under the root with no link of its own opens as the root does, whose own correction says so
    const apart = it.kind === "root" || sharing.apart(it.id);
    const at = { kind: it.kind, id: it.id, label: it.label, link: sharing.link(/** @type {"file" | "folder"} */ (LINK_KIND[it.kind] || it.kind), it.id) };
    /** @param {How} how @param {string} change @param {string} why @param {Correction["picture"]} picture @param {string} [permission] @param {boolean} [narrows] */
    const add = (how, change, why, picture, permission, narrows) => out.push({ key: `${it.kind}:${it.id}:${how}`, ...at, how, change, why, picture, permission, narrows, address: how === "unshare" && !!it.shared?.link?.address });
    if (!it.shared || (it.kind === "root" && rule.root === "link" && untold(it.shared))) { add("ask", sharing.check, WHY.unread, null); continue; }
    const { link, people } = it.shared;
    if (it.kind === "root") {
      if (rule.root === "named" && link) add("unshare", "Make it shared with named people only", WHY.named, "named", link.grant);
      if (rule.root === "link" && !link) add("share", "Share the root by link", WHY.link, "link");
    } else if (apart && BY_LINK.includes(it.kind) && !link) add("share", "Share it by link", WHY.linked, "link");
    if (apart && link?.edits && !(it.kind === "root" && rule.root === "named")) { add("unshare", "Take off the link's edit access", `${sharing.general.link.name} ${WHY.linkEdit}`, "link", link.grant, true); }
    if (isData(it) && rule.annotating && !people.some((p) => p.edits)) {
      add("ask", "Share it with someone who may edit it", WHY.writer, "editor");
    }
  }
  return out;
}

// Who holds which of the three levels (req/shell/data/roles), from the root's and the data folders' items: {members: [{email, name,
// sees, submits, manages}], link}. sees: reads the root; submits: null, or {of, holds}, the data folders there are and the ones the person
// is known to write (a folder whose sharing was not read is one of them and held by no one); manages: writes the root; link whether the
// root is shared by link
/**
 * @param {readonly SharedItem[]} items
 * @returns {{ members: Holder[], link: boolean }}
 */
export function holders(items) {
  /** @type {Map<string, { email: string, name: string | null, sees: boolean, wrote: number, manages: boolean }>} */
  const found = new Map(), root = items.find((i) => i.kind === "root"), data = items.filter(isData);
  /** @param {Sharing["people"][number]} p */
  const person = (p) => {
    if (!p.email) return null;
    if (!found.has(p.email)) found.set(p.email, { email: p.email, name: p.name, sees: false, wrote: 0, manages: false });
    return found.get(p.email);
  };
  for (const p of root?.shared?.people || []) { const m = person(p); if (m) { m.sees = true; m.manages = p.edits; } }
  for (const it of data) for (const p of it.shared?.people || []) { const m = person(p); if (m && p.edits) m.wrote++; }
  return { members: [...found.values()].map((m) => ({ email: m.email, name: m.name, sees: m.sees, submits: m.wrote ? { of: data.length, holds: m.wrote } : null, manages: m.manages }))
    .filter((m) => m.sees || m.submits || m.manages), link: !!root?.shared?.link };
}

// whether an item may have a link this account is not told of
/** @param {Sharing} shared */
const untold = (shared) => !!shared.partial && !shared.link;

// the items read by the link the root holds, which taking it off the root may take off them too: each that the link opens now
/** @param {Correction} c @param {readonly SharedItem[]} items */
const linkedBeside = (c, items) => (c.kind === "root" && c.how === "unshare" ? items.filter((i) => i.id !== c.id && i.shared?.link) : []);

const midway = (/** @type {string} */ label) => label.replace(/^The /, "the ");
// who may open an item, as its row says it
/** @param {SharedItem} it @param {StoreSharing["general"]} general */
const accessOf = ({ shared }, general) => {
  if (!shared || untold(shared)) return "Sharing not readable here";
  return !shared.link ? general.named.name : `${general.link.name} can ${shared.link.edits ? "edit" : "view"}`;
};

// ctx: what the shell lends it, named below where it is used
/** @param {Lent} ctx */
export function sharingPanel(ctx) {
  const { $, remote, account, place, calls } = ctx;
  const sd = remote.writer(account);
  const box = $("#sharing-box"), root = document.documentElement;
  // manifest and who: the study and account last mounted; last: what the check found; asked: the correction the dialog
  // asks of; refused: the keys the store refused the change of, which then show no Fix
  let /** @type {SetupStudy | null} */ manifest = null, /** @type {string | null} */ who = null, epoch = 0, shownOn = false,
    /** @type {{ stage: Stage, items: SharedItem[] } | null} */ last = null, /** @type {Correction | null} */ asked = null, /** @type {Set<string>} */ refused = new Set(),
    // the study's root opened by a link of another address than the one the site knows, not yet told to it
    /** @type {string | null} */ moved = null;
  const offline = () => root.classList.contains("offline");
  /** @param {Correction} c a change the store does not let this page make */
  const barred = (c) => c.how !== "ask" && (c.address || (c.narrows && !remote.sharing.narrows) || refused.has(c.key));
  /** @param {string} text @param {boolean} [err] */
  const say = (text, err) => { const s = $("#sharing-state"); s.textContent = text; s.classList.toggle("err", !!err); };

  // what the store lists of an item's sharing, or what it threw where it could not say; the check, a correction's second
  // item and the read ahead ask it the same way
  /** @param {Pick<typeof remote, "permissions">} reads @param {string} id @returns {Promise<{ shared: Sharing } | { unread: unknown }>} */
  const sharingOf = (reads, id) =>
    // holds: listing, id, sign-in
    reads.permissions(id).settle("sharing.permissions", {
      ok: ({ value }) => ({ shared: value }), missing: ({ error }) => ({ unread: error }), denied: ({ error }) => ({ unread: error }), unknown: ({ error }) => ({ unread: error }),
    });

  // fresh: past what the storage layer keeps, for a press asking what the store says now (req/shell/drive/storage); else from the
  // read of the root the page's open made (req/setup/open-reads)
  /** @param {boolean} fresh */
  async function read(fresh) {
    const s = await place.settings({ fresh });
    const top = place.root();
    if (!top || !s) return null;
    const folders = (s.folders || []).filter((id) => id !== top), reads = fresh ? remote.fresh : remote;
    // each item's sharing asked beside the folders' names, which only label them
    const ids = [top, ...folders, ...(s.file ? [s.file] : []), ...(s.indexFile ? [s.indexFile] : [])];
    /** @returns {(string | null)[]} */
    const unnamed = () => folders.map(() => null);
    const [names, shared] = await Promise.all([
      // holds: id, sign-in
      reads.names(folders).settle("sharing.names", { ok: ({ value }) => value, missing: () => unnamed(), denied: () => unnamed(), unknown: () => unnamed() }),
      Promise.all(ids.map((id) => sharingOf(reads, id)))]);
    const spec = /** @type {Omit<SharedItem, "shared">[]} */ ([{ kind: "root", id: top, label: "The study's root", data: (s.folders || []).includes(top) },
      ...folders.map((id, k) => ({ kind: "data", id, name: names[k] || "data", label: `The "${names[k] || "data"}" folder` })),
      ...(s.file ? [{ kind: "file", id: s.file, label: "The settings file" }] : []),
      ...(s.indexFile ? [{ kind: "index", id: s.indexFile, label: "The index file" }] : [])]);
    const items = spec.map((it, k) => {
      const p = shared[k];
      if ("unread" in p) { console.warn(`${it.label}'s sharing was not read:`, p.unread); return { ...it, shared: null }; }
      return { ...it, shared: p.shared };
    });
    return { stage: stageOf(s, manifest), items };
  }

  // the study's sharing read and drawn, afresh unless fresh is false; the one place the page asks the store about sharing
  function check(fresh = true) {
    if (offline() || !manifest) return Promise.resolve();
    const of = ++epoch;
    box.dataset.state = "checking"; /** @type {HTMLButtonElement} */ ($("#sharing-recheck")).disabled = true; say("Checking the study's sharing…");
    return work.during((async () => {
      let got = null;
      try { got = await calls.during("store", "the study's sharing", () => read(fresh)); } catch (e) { if (of === epoch) say(/** @type {Error} */ (e).message || String(e), true); }
      if (of !== epoch) return;
      last = got;
      draw();
      box.dataset.state = "done"; box.dataset.checks = String(+/** @type {string} */ (box.dataset.checks) + 1); /** @type {HTMLButtonElement} */ ($("#sharing-recheck")).disabled = false;
    })(), "the study's sharing checked");
  }

  const MARK = "\u2713";
  /** @param {Holder} m @param {"sees" | "submits" | "manages"} key */
  const level = (m, key) => {
    const v = m[key];
    const text = !v ? "" : v === true || v.holds === v.of ? MARK : `${v.holds} of ${v.of}`;
    return el("td", { "data-level": key }, text && el("span", { className: "holds", textContent: text }));
  };

  // the study's new link, asked to be sent on by whoever made it: the site learns it by hand alone
  /** @param {string} link @param {string} [className] */
  const sendLink = (link, className = "") => {
    const study = manifest?.title || manifest?.id || "";
    return el("a", { className, href: mailTo(`New link for the study ${study}`, `Study: ${study}\nNew link: ${link}\nSent by: ${account.email()}`), textContent: "Send us the new link" });
  };
  function drawMoved() {
    const at = $("#sharing-moved");
    at.hidden = !moved;
    redraw(at, ...(moved ? [el("span", { textContent: "The study has a new link. Until we have it, only people invited can open the study here. " }),
      sendLink(moved)] : []));
  }

  function draw() {
    const list = $("#sharing-corrections"), folks = $("#people-list");
    if (!last) { list.replaceChildren(); folks.replaceChildren(); return; }
    $("#sharing-title").textContent = `Sharing (${NAME[last.stage]})`;
    const fixes = corrections(last.stage, last.items, remote.sharing);
    drawMoved();
    say(fixes.length ? `${fixes.length} thing${fixes.length === 1 ? "" : "s"} to change for this stage:` : "Sharing is as this stage needs.");
    const shownHow = new Set([...list.querySelectorAll("details.sharing-how[open]")].map((d) => /** @type {HTMLElement} */ (d.closest("[data-key]")).dataset.key));
    redraw(list, ...last.items.map((it) => row(it, fixes.filter((c) => c.id === it.id))));
    for (const d of /** @type {NodeListOf<HTMLDetailsElement>} */ (list.querySelectorAll("details.sharing-how"))) d.open = shownHow.has(/** @type {HTMLElement} */ (d.closest("[data-key]")).dataset.key);
    const { members } = holders(last.items);
    folks.setAttribute("aria-label", "Permissions");
    redraw(folks, .../** @type {HTMLLIElement[]} */ ([
      members.length ? el("li", { className: "people-table" }, el("table", { id: "people-table" },
        el("thead", {}, el("tr", {}, el("td"), ...["Sees", "Submits models", "Manages"].map((t) => el("th", { scope: "col", textContent: t })))),
        el("tbody", {}, ...members.map((m) => el("tr", { "data-email": m.email }, el("th", { scope: "row", className: "who", textContent: m.name ? `${m.name} (${m.email})` : m.email }),
          level(m, "sees"), level(m, "submits"), level(m, "manages")))))) : null,
      members.length ? null : el("li", { className: "hint", textContent: "No one is named on the root or the data folders." }),
      remote.sharing.partial && last.items.some((i) => i.shared?.partial) ? el("li", { className: "hint sharing-partial", textContent: remote.sharing.partial }) : null,
    ].filter(Boolean)));
  }

  // a Fix pressed: the change it makes, the item's sharing as it leaves it, then as it is, in the looks of the store's own dialog, and nothing
  // changed until that is confirmed
  const ask = /** @type {HTMLDialogElement} */ ($("#sharing-dlg"));
  /** @param {Correction} c */
  function confirm(c) {
    asked = c;
    const { link = null, people = [] } = last?.items.find((i) => i.id === c.id)?.shared ?? {}, edits = !!link?.edits, words = remote.sharing.general, me = account.email();
    const shares = c.how === "share", opens = shares || !!c.narrows, item = midway(c.label);
    $("#sharing-dlg-title").textContent = shares ? `Share ${item} by link` : c.narrows ? `Make the link to ${item} view-only` : `Restrict ${item}`;
    $("#sharing-dlg-go").textContent = shares ? "Share by link" : c.narrows ? "Make view-only" : "Restrict";
    /** @param {Record<string, unknown>} row @param {string} face @param {HTMLElement} name @param {string} says @param {string} [role] */
    const line = (row, face, name, says, role) => el("li", row, el("span", { className: "face", "aria-hidden": "true", textContent: face }),
      el("span", { className: "who" }, name, says ? el("small", { textContent: says }) : null), role ? el("span", { className: "role", textContent: role }) : null);
    const strong = (/** @type {string} */ textContent) => el("strong", { textContent });
    const linked = (/** @type {boolean} */ editing) => (editing ? words.link.editor : words.link.viewer);
    const general = (/** @type {boolean} */ open, /** @type {boolean} */ editing) => (open
      ? line({ className: "general", "data-access": "link" }, "", strong(words.link.name), words.link[editing ? "edit" : "view"], linked(editing))
      : line({ className: "general", "data-access": "named" }, "", strong(words.named.name), words.named.says));
    redraw($("#sharing-dlg-change"), line({ "data-change": shares ? "add" : "remove" }, shares ? "+" : "−", strong(words.link.name), shares ? "gets access" : c.narrows ? "can no longer edit, only view" : "loses access", linked(!opens && edits)));
    redraw($("#sharing-dlg-after"), general(opens, false), ...people.map((p) => {
      const mail = p.email ?? "", name = p.name || mail || "Someone", you = !!mail && mail === me ? " (you)" : "";
      return line({ className: "person" }, name[0].toUpperCase(), el("span", { textContent: name + you }), name !== mail ? mail : "", p.role);
    }));
    redraw($("#sharing-dlg-before"), general(!!link, edits));
    ask.showModal();
  }
  $("#sharing-dlg-cancel").onclick = () => ask.close();
  $("#sharing-dlg-go").onclick = () => { const c = asked; ask.close(); if (c) fix(c); };

  // an item's row: its name, who may open it, and at its end OK, or the one button that puts it right; under it what is to change
  /** @param {SharedItem} it @param {readonly Correction[]} fixes */
  function row(it, fixes) {
    const next = fixes.find((c) => c.how !== "ask" && !barred(c)), name = it.label.replace(/^The /, "");
    const href = remote.sharing.link(/** @type {"file" | "folder"} */ (it.kind === "root" || it.kind === "data" ? "folder" : "file"), it.id);
    let end = it.shared && untold(it.shared) ? null : el("span", { className: "sharing-ok", textContent: `${MARK} OK` });
    if (next) {
      end = el("button", { className: "sharing-fix", "data-log": "sharing-fix", "data-key": next.key, type: "button", "data-needs-network": "", "aria-label": `Fix: ${next.change}`, textContent: "Fix" });
      end.onclick = () => confirm(next);
    } else if (fixes.length) end = el("a", { className: "sharing-where", href, target: "_blank", rel: "noopener", textContent: remote.sharing.open });
    return el("li", { className: "sharing-row", "data-id": it.id }, el("div", { className: "sharing-at" },
      el("a", { className: "sharing-item", href, target: "_blank", rel: "noopener", textContent: name[0].toUpperCase() + name.slice(1) }),
      el("span", { className: "sharing-access", textContent: accessOf(it, remote.sharing.general) }), end), ...fixes.map(card));
  }

  /** @param {Correction} c */
  function card(c) {
    const [src, alt] = remote.sharing.pictures[/** @type {keyof StoreSharing["pictures"]} */ (c.picture)] || [];
    const body = el("div", { className: "sharing-body" });
    body.append(.../** @type {Node[]} */ ([el("p", { className: "hint sharing-why", textContent: c.why }),
      barred(c) && el("p", { className: "hint sharing-refused", textContent: (c.address && remote.sharing.address) || remote.sharing.refused }),
      c.address && barred(c) && sendLink("", "sharing-send"),
      src && el("img", { src, alt, width: "280", height: "150" })].filter(Boolean)));
    return el("div", { className: "sharing-correction", "data-key": c.key }, el("details", { className: "sharing-how" },
      el("summary", {}, el("span", { className: "sharing-change", textContent: c.change })), body));
  }

  /** @param {{ label: string }} it @param {unknown} e */
  const notLinked = (it, e) => console.warn(`${it.label} was not shared by link:`, e);
  // an item that lost its link shared by link again, to read
  /** @param {{ id: string, label: string }} it */
  const linkAgain = (it) => sd.share(it.id).settle("sharing.follow", {
    ok: () => {}, missing: ({ error }) => notLinked(it, error), denied: ({ error }) => notLinked(it, error), unknown: ({ error }) => notLinked(it, error),
  });

  // the one change of sharing the page makes, once the owner confirmed it; the store refusing it takes the Fix off that correction
  /** @param {Correction} c */
  async function fix(c) {
    const beside = linkedBeside(c, last?.items ?? []).filter((i) => remote.sharing.apart(i.id));
    // the store refusing the change, not failing to make it: the correction then shows no Fix
    let refusedNow = false;
    /** @param {unknown} error @returns {never} */
    const refusing = (error) => { refusedNow = true; throw error; };
    try {
      await work.during(calls.saving("store", "Changed the sharing, as the correction said.", async () => {
        await (c.how === "share" ? sd.share(c.id) : sd.unshare(c.id, /** @type {string} */ (c.permission))).settle("sharing.fix", {
          ok: ({ value }) => { if (c.kind === "root" && value) moved = value; },
          missing: ({ error }) => refusing(error),
          denied: ({ why, error }) => { if (why !== "signed-out") refusing(error); throw error; },
          unknown: ({ error }) => { throw error; },
        });
        // the link that reads put in place of the one that edited, then each item the link opened given its own where it lost it; one
        // refused, the rest stand and the check that follows shows its correction
        if (c.narrows) await linkAgain(c);
        await Promise.all(beside.map(async (i) => {
          const now = await sharingOf(remote.fresh, i.id);
          if ("unread" in now) return notLinked(i, now.unread);
          if (!now.shared.link) await linkAgain(i);
        }));
      }), "an item's sharing changed");
    } catch (e) {
      if (refusedNow) refused.add(c.key);
      else { draw(); say(/** @type {Error} */ (e).message || String(e), true); return; }
    }
    return check();
  }

  $("#sharing-recheck").onclick = async () => {
    await check();
    if (!last) return;
    const n = corrections(last.stage, last.items, remote.sharing).length;
    ctx.status(n ? `Sharing checked: ${n} thing${n === 1 ? "" : "s"} to change` : "Checked the study's sharing: it is as this stage needs.");
  };
  addEventListener(CONNECTION, (e) => { if (e.detail.online && shownOn && !last) check(); });

  return {
    opened() {},
    // a study comes in (or the user signs in or out): the sharing read for it afresh once Study Setup shows
    /** @param {SetupStudy} m */
    mount(m) {
      if (manifest && m.id === manifest.id && account.email() === who) { manifest = m; return; }
      epoch++; manifest = m; who = account.email(); shownOn = false; last = null; asked = null; refused = new Set(); moved = null;
      if (ask.open) ask.close();
      box.dataset.state = "checking"; box.dataset.checks = "0"; draw();
    },
    signedIn() { if (manifest && account.email() !== who) this.mount(manifest); },
    // Study Setup's page opened for someone the store lets write the root, or not: the sharing is checked on opening, from the
    // open's own read of the root
    /** @param {boolean} on */
    open(on) { const was = shownOn; shownOn = !!on; if (on && !was) check(false); },
    // what the check on opening reads, asked before it and drawn by it: the root's sharing at once, the rest once allowed
    // settles true (req/setup/open-reads)
    /** @param {Promise<boolean>} allowed */
    async ahead(allowed) {
      const top = place.root();
      if (!top || offline()) return;
      await Promise.all([sharingOf(remote, top), allowed.then((yes) => (yes ? read(false) : null)).catch(() => null)]);
    },
    // the stage changed, by a promotion or a move back: the sharing is checked again
    recheck: () => (shownOn ? check() : Promise.resolve()),
    get on() { return false; },
  };
}
