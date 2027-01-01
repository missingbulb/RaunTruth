// A study's frames, seen from the page (req/shell/study/sandbox): made, handed the study's code, listened to, and
// taken away. What a study does in them reaches the page only by a frame's port, as messages of protocol.js. A study
// that does not come in, does not answer or never stops sending loses its frames and is said to have stopped; it can
// be started again.
import { after } from "../base/pacing.js";
import { work } from "../base/pending.js";
import { moduleTexts } from "./module_texts.js";
import { channel, DEADLINES, ended, KINDS, ROLES, VERSION } from "./protocol.js";
import { kindOfError, WHY } from "./plain_data.js";
/** @import { Role } from "./protocol.js" */
/** @import { Refusal, Why } from "./plain_data.js" */

// more messages than this in a second is a study that never stops
const FLOOD = 2000;
// how many of a study's errors and malformed messages are told; the rest are only counted
const TOLD = 20;

// the parts that run in a worker, in a frame never shown
/** @type {readonly Role[]} */
const WORKERS = ["runtime", "python"];

/** @param {string} address */
const pathOf = (address) => new URL(address, import.meta.url).pathname.slice(1);
// each counted by itself: once one fails, the others are still under way
/** @param {string} path */
const read = (path) => work.during((async () => {
  const r = await fetch("/" + path);
  if (!r.ok) throw new Error(`${path}: ${r.status}`);
  return r.text();
})(), "the study's code");
const LIBRARY = pathOf("inside/library.js"), PANEL = pathOf("inside/panel.js");
// what a panel looks like the page by, in the order the page has them, and what being alone in a frame changes
const SHEETS = ["../base/tokens.css", "../base/base.css", "../shell/shell.css", "../study/analysis/analysis.css", "inside/panel.css"];

/**
 * All that a study's frames start from
 * @typedef {object} StudyFiles
 * @property {string} link     the modules' linker
 * @property {string} logic    the first script of the logic's worker
 * @property {Record<string, string>} files  every module's text, by its path
 * @property {string} study    the path of the study's own
 * @property {Partial<Record<Role, { study: string, markup: string, sheets: readonly string[] }>>} panels  each panel's module, by its path, and what it is drawn with
 */
/** @typedef {{ module: string, markup: string, style?: string }} PanelFiles where a panel's files are */
// the files of the study whose module and panels are at these addresses, and the sandbox's own
/** @param {string} module @param {Partial<Record<Role, PanelFiles>>} [panels] @returns {Promise<StudyFiles>} */
export async function studyFiles(module, panels = {}) {
  const study = pathOf(module), named = /** @type {[Role, PanelFiles][]} */ (Object.entries(panels));
  const texts = (/** @type {readonly string[]} */ addresses) => Promise.all(addresses.map((address) => read(pathOf(address))));
  const [files, [link, logic], sheets, drawn] = await work.during(Promise.all([
    moduleTexts([LIBRARY, study, ...(named.length ? [PANEL] : []), ...named.map(([, p]) => pathOf(p.module))], read),
    texts(["inside/link.js", "inside/logic_boot.js"]), texts(named.length ? SHEETS : []),
    Promise.all(named.map(([, p]) => texts([p.markup, ...(p.style ? [p.style] : [])])))]), "the study's code");
  return { link, logic, files, study, panels: Object.fromEntries(named.map(([role, p], i) => {
    const [markup, ...own] = drawn[i];
    return [role, { study: pathOf(p.module), markup, sheets: [...sheets, ...own] }];
  })) };
}

// a copy of the frame the page's HTML holds, not yet on the page
export function studyFrame() {
  const { content } = /** @type {HTMLTemplateElement} */ (document.querySelector("#study-frame"));
  return /** @type {HTMLIFrameElement} */ (document.importNode(/** @type {Element} */ (content.firstElementChild), true));
}

/** @typedef {"starting" | "ready" | "stopped" | "left"} RealmState */
/** @typedef {{ state: RealmState, dropped: number, faults: number }} RealmNow dropped: its malformed messages; faults: its errors */
/** @typedef {{ failed: string } | { ignored: Why }} Wrong a study's code failed, with this kind of error, or a message of its was ignored, and why */
/**
 * The realm of a study, its frames begun at once.
 * @param {object} study
 * @param {StudyFiles} study.files
 * @param {unknown} study.manifest
 * @param {Partial<Record<Role, Element>>} study.places  where each of its frames goes, one never shown too
 * @param {(state: RealmState, why?: string) => void} [study.changed]  told of each state and, of a stop, why
 * @param {(role: Role) => void} [study.mounted]  told of each part as the study is mounted there
 * @param {(what: string, wrong: Wrong) => void} [study.said]  told what the study did wrong, whole, and as a log may say it
 * @param {Readonly<Record<string, (p: never, role: Role) => unknown>>} [study.takes]  what each kind of its messages does,
 *   but those of its coming and going; one that refuses it (plain_data.js) has it dropped
 * @param {(role: Role) => object} [study.begins]  what else a part begins with
 */
export function studyRealm({ files, manifest, places, changed = () => {}, mounted = () => {}, said = () => {}, takes = {}, begins = () => ({}) }) {
  /** @type {RealmNow} */
  const now = { state: "left", dropped: 0, faults: 0 };
  /** @type {(() => void)[]} what takes each thing under way down */
  let open = [];
  /** @type {Partial<Record<Role, import("./protocol.js").Channel>>} */
  const parts = {};
  let told = 0;
  const tell = (/** @type {string} */ what, /** @type {Wrong} */ wrong) => { if (told++ < TOLD) said(what, wrong); };
  /** @param {Why} why @param {string} which */
  const dropped = (why, which) => { now.dropped++; tell(`ignored a message: ${which}: ${why}`, { ignored: why }); };
  // what it could not answer, by what it said or what the page found wrong in it
  /** @param {Error & Partial<Refusal> & { said?: boolean }} e @param {string} kind */
  const failed = (e, kind) => {
    if (e.why) return dropped(e.why, `an answer to ${kind}`);
    if (!e.said) return;
    now.faults++; tell(`${kind}: ${e.message}`, { failed: kindOfError(/^(\w+): /.exec(e.message)?.[1] ?? "Error") });
  };
  // the page's own handlers as a part's channel calls them: one that refuses what it is given drops it, an ask answered so
  /** @param {Role} role */
  const taking = (role) => Object.fromEntries(Object.entries(takes).map(([kind, take]) => {
    /** @param {unknown} e */
    const refuse = (e) => {
      const { why } = /** @type {Partial<Refusal>} */ (e);
      if (why) dropped(why, kind);
      if (!why || KINDS[kind].answer) throw e;
    };
    return [kind, (/** @type {never} */ p) => { try { const r = take(p, role); return r instanceof Promise ? r.catch(refuse) : r; } catch (e) { return refuse(e); } }];
  }));
  /** @param {RealmState} state @param {string} [why] */
  const turn = (state, why) => { now.state = state; changed(state, why); };
  const takeDown = () => { for (const down of open.splice(0)) down(); };
  /** @param {string} why */
  const stop = (why) => { if (now.state !== "starting" && now.state !== "ready") return; takeDown(); turn("stopped", why); };

  // messages counted over the study's every frame, a second at a time
  let since = 0, heardSince = 0;
  const heard = () => {
    const at = performance.now();
    if (at - since >= 1000) { since = at; heardSince = 0; }
    if (++heardSince > FLOOD) stop("flood");
  };

  /** @param {Role} role @param {Element} place @returns {Promise<void>} settled once the study is mounted there */
  const begin = (role, place) => new Promise((ok) => {
    const { port1, port2 } = new MessageChannel(), frame = studyFrame();
    let greeted = false, busy = /** @type {(() => void) | null} */ (null);
    const starting = work.begin(`the study's ${role} starting`), silent = after(DEADLINES.start, () => stop("silent"));
    const to = channel(port1, { after, heard, dropped, late: (kind) => stop(`no answer to ${kind}`), handlers: {
      ...taking(role),
      /** @param {{ v: number, role: string }} p */
      hello({ v, role: as }) {
        if (greeted || as !== role) return dropped(WHY.UNKNOWN, "another hello");
        greeted = true; silent();
        if (v !== VERSION) return stop(`version ${v}`);
        to.ask("start", { manifest, ...begins(role) }).then(() => { starting(); mounted(role); ok(); }, (/** @type {Error & Partial<Refusal>} */ e) => {
          if (parts[role] !== to) return;
          failed(e, "start"); stop("failed");
        });
      },
      /** @param {{ n: number }} p */
      work({ n }) { if (n && !busy) busy = work.begin("the study's own work"); else if (!n) { busy?.(); busy = null; } },
      /** @param {{ name: string, message: string, stack: string }} p */
      fault({ name, message, stack }) {
        now.faults++; tell(`${name}: ${message}${stack ? "\n" + stack : ""}`, { failed: kindOfError(name) });
        if (!greeted) stop("failed");
      },
    } });
    parts[role] = to;
    open.push(() => { delete parts[role]; to.tell("leave"); to.close(); silent(); starting(); busy?.(); frame.remove(); });
    // the frame within holds the study; what it is handed first is all it takes from a window
    frame.addEventListener("load", () => {
      const { study, ...drawn } = files.panels?.[role] ?? { study: files.study };
      const handed = { link: files.link, files: files.files, entry: WORKERS.includes(role) ? LIBRARY : PANEL, study, start: { role, ...drawn } };
      const within = /** @type {Window} */ (frame.contentWindow)[0];
      within.postMessage(WORKERS.includes(role) ? { ...handed, logic: files.logic } : handed, "*", [port2]);
    }, { once: true });
    frame.hidden = WORKERS.includes(role);
    place.append(frame);
  });

  const start = () => {
    takeDown();
    since = heardSince = told = 0;
    turn("starting");
    // a page another site opened or shows inside its own is a window the study could speak to, past the browser's
    // policy: the one that opened it is let go of, and in the other no study starts
    if (window.opener) window.opener = null;
    if (window.top !== window) return stop("inside another page");
    const mine = open;
    Promise.all(ROLES.filter((role) => places[role]).map((role) => begin(role, /** @type {Element} */ (places[role]))))
      .then(() => { if (mine === open && now.state === "starting") turn("ready"); });
  };
  start();
  return {
    get now() { return { ...now }; },
    // a part of the study asked something of protocol.js; fails where it says so, is not there or does not answer in
    // time; moved: what of p goes over rather than being copied
    /** @param {Role} role @param {string} kind @param {unknown} p @param {Transferable[]} [moved] @returns {Promise<unknown>} */
    ask: async (role, kind, p, moved) => { const to = parts[role]; if (!to) throw ended("left"); return to.ask(kind, p, moved); },
    // a part told something of protocol.js; nothing where it is not there. What it says it is done with is the page's
    // work until then, and settles what this returns
    /** @param {Role} role @param {string} kind @param {unknown} p @param {Transferable[]} [moved] @returns {Promise<unknown> | void} */
    tell(role, kind, p, moved) {
      const to = parts[role];
      if (!KINDS[kind].answer) return to?.tell(kind, p, moved);
      if (to) return work.during(to.ask(kind, p, moved).catch((e) => failed(e, kind)), `the study's ${role} taking ${kind}`);
    },
    // an answer that failed, or that the page could not take, told as the study's
    failed,
    // the study started again, from the files it had
    restart: start,
    leave() { takeDown(); turn("left"); },
  };
}
