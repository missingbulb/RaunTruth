// What passes between the shell and a frame of a study's (req/shell/study/sandbox/messages): one envelope, and one
// table of the messages there are, each with who sends it and what it holds. A study's side is never trusted: a
// message that is not whole and of its kind's form is dropped and counted, no handler meets it, and nothing it holds
// can throw here.
//   { v: 1, t: "ready", p: {} }                  a notice
//   { v: 1, t: "start", id: 7, p: {…} }          a request, which is answered by
//   { v: 1, re: 7, ok: true, p: {} }             its answer; ok: false carries why, a text
// Both sides read this file, so it touches nothing but the port it is given: a page's or a worker's.
import { WHY, within as allowance } from "./plain_data.js";
/** @import { Why } from "./plain_data.js" */

export const VERSION = 1;
/** @typedef {"runtime" | "tasks" | "summary"} Role which part of a study: its logic, in a worker, or a panel, in a frame */
/** @type {readonly Role[]} */
export const ROLES = ["runtime", "tasks", "summary"];

// ---- the forms a value may have: each says whether one is of it
/** @typedef {(v: unknown) => boolean} Form */
// whether what was looked at last was refused for its length alone
let long = false;
/** @param {number} size @param {number} most */
const fits = (size, most) => { if (size <= most) return true; long = true; return false; };
/** @param {number} most characters @returns {Form} */
export const text = (most) => (v) => typeof v === "string" && fits(v.length, most);
/** @param {number} most @returns {Form} */
export const count = (most) => (v) => Number.isInteger(v) && /** @type {number} */ (v) >= 0 && /** @type {number} */ (v) <= most;
/** @type {Form} */
export const finite = (v) => Number.isFinite(v);
/** @type {Form} */
export const flag = (v) => typeof v === "boolean";
/** @param {readonly unknown[]} values @returns {Form} */
export const oneOf = (values) => (v) => values.includes(v);
/** @param {Form} form @param {number} most @returns {Form} */
export const listOf = (form, most) => (v) => Array.isArray(v) && fits(v.length, most) && Array.from(v).every(form);
// bytes, the whole buffer under them no larger than they may be
/** @param {number} most @returns {Form} */
export const bytes = (most) => (v) => v instanceof Uint8Array && fits(v.buffer.byteLength, most);
// an object holding what a file could, and no more of it than the page can take; bytes: bytes as well
/** @param {{ bytes?: boolean }} [may] @returns {Form} */
export const data = (may) => (v) => plain(v) && content(may)(v);
// any one such value
/** @param {{ bytes?: boolean }} [may] @returns {Form} */
export const content = (may) => (v) => {
  try { allowance(may).takes(v); return true; } catch (e) { long = /** @type {{ why?: Why }} */ (e).why === WHY.LONG; return false; }
};
// an object of these fields, all of them, those named in may left out, and no other
/** @param {Readonly<Record<string, Form>>} fields @param {readonly string[]} [may] @returns {Form} */
export const holding = (fields, may = []) => (v) => plain(v) && Object.keys(v).every((k) => Object.hasOwn(fields, k))
  && Object.entries(fields).every(([k, form]) => (Object.hasOwn(v, k) ? form(v[k]) : may.includes(k)));
/** @type {Form} */
const any = () => true;
/** @param {unknown} v @returns {v is Record<string, unknown>} */
const plain = (v) => typeof v === "object" && v !== null && Object.getPrototypeOf(v) === Object.prototype;

// how long an answer may take, ms, by class: bringing the study in, what the page waits on to draw, and what may go
// through a whole history or an algorithm's answer
export const DEADLINES = Object.freeze({ start: 10000, fast: 2000, long: 30000 });

// ---- what several kinds hold
const ID = text(200), WORDS = text(500), POINT = holding({ x: finite, y: finite });
/** @type {(forms: readonly Form[]) => Form} */
const either = (forms) => (v) => forms.some((form) => form(v));
// a drawing's changed elements, by the id each carries; what an element holds is for the drawing's own list to refuse
const PATCH = holding({ layer: ID, replace: listOf(holding({ id: ID, svg: text(1e6) }), 5000), remove: listOf(ID, 5000) });
const ITEM = either([holding({ label: WORDS, token: ID }), holding({ label: WORDS, why: WORDS }), holding({ note: WORDS })]);

// a study's own model, named by its number or said as what changed of one the page has (held_models.js), whose content
// is looked through as it is applied (model_change.js)
const NUMBER = (/** @type {unknown} */ v) => Number.isSafeInteger(v), CHANGE = (/** @type {unknown} */ v) => v === null || plain(v);
const PLACE = count(1e7), FINAL = either([flag, oneOf([null])]);
const STATE = holding({ n: PLACE, change: CHANGE, dead: NUMBER, skipped: listOf((v) => Array.isArray(v) && v.length === 2 && PLACE(v[0]) && WORDS(v[1]), 1e6) });
const NAMES = listOf(ID, 200);
// what the panels say of the tasks, the summary and the image
const MAYBE = (/** @type {Form} */ form) => either([oneOf([null]), form]), HOW_MANY = MAYBE(count(1e9)), FLAGS = (/** @type {unknown} */ v) => data()(v) && Object.values(/** @type {object} */ (v)).every(flag);
const BOX = (/** @type {unknown} */ v) => listOf(finite, 4)(v) && /** @type {unknown[]} */ (v).length === 4;
const VALUE = either([oneOf([null, undefined]), finite, WORDS]), MEASURES = ["value", "n", "mean", "sd", "median", "min", "max"];
const ROW = holding({ measurement: WORDS, unit: WORDS, ...Object.fromEntries(MEASURES.map((k) => [k, VALUE])) }, MEASURES);

/**
 * A kind of message
 * @typedef {object} Kind
 * @property {"study" | "shell"} from
 * @property {Form} p
 * @property {Form} [answer]  what its answer holds, for a request
 * @property {keyof typeof DEADLINES} [within]  how long its answer may take; as long as it takes where none is named
 */
// every message there is. What the shell sends is its own, so only what a study sends has its form looked at
/** @type {Readonly<Record<string, Kind>>} */
export const KINDS = Object.freeze({
  // the frame's library is there, of this version, for this part
  hello: { from: "study", p: holding({ v: count(1e6), role: oneOf(ROLES) }) },
  // the study's code brought in, answered once it is mounted
  start: { from: "shell", p: any, answer: holding({}), within: "start" },
  // how much work the study has under way
  work: { from: "study", p: holding({ n: count(1e6) }) },
  // an error of the study's own that nothing caught
  fault: { from: "study", p: holding({ name: text(200), message: text(2000), stack: text(20000) }) },
  // elements of a drawing changed, those not named left as they are
  "draw.patch": { from: "study", p: PATCH },
  // an element dragged to here so far, answered by what of the drawing it changes
  "gesture.move": { from: "shell", p: any, answer: PATCH, within: "fast" },
  // a panel's hover help and its menu, as words the page draws beside a box of the panel's; no text, or no items: gone.
  // now: asked for by the keyboard or a tap, with no rest to wait for
  help: { from: "study", p: holding({ by: holding({ x: finite, y: finite, w: finite, h: finite }), text: text(2000), now: flag }) },
  menu: { from: "study", p: holding({ at: POINT, items: listOf(ITEM, 100) }) },
  // one of its items chosen
  "menu.run": { from: "shell", p: any, answer: holding({}), within: "fast" },
  // the study leaves
  leave: { from: "shell", p: any },

  // ---- the study's state (req/shell/study/sandbox/state)
  // what a part watches of the page's state, by key, with the view state the study adds to it, its first values, and
  // what it answers of its model; answered by those keys as they are now
  declare: { from: "study", p: holding({ watches: NAMES, view: data({ bytes: true }), truth: holding({ has: NAMES, columns: data(), version: finite, modelOnly: flag }, ["columns", "version", "modelOnly"]) }, ["view", "truth"]), answer: any },
  // the keys it watches that changed, answered once it has drawn them
  snapshot: { from: "shell", p: any, answer: holding({}), within: "long" },
  // view state a part writes; a preview, a model of its own, comes apart
  "view.set": { from: "study", p: holding({ patch: data({ bytes: true }), preview: either([oneOf([null]), holding({ n: NUMBER, of: NUMBER, change: CHANGE })]) }, ["preview"]) },
  // a GT action the study asks for, answered by whether it was taken, the state it made already sent
  "gt.act": { from: "study", p: holding({ action: data() }), answer: any },
  // actions replayed on a model, answered by the state after them and those kept on the way, each as what changed of the one before
  "gt.play": { from: "shell", p: any, answer: holding({ states: listOf(STATE, 1e6), final: FINAL }), within: "long" },
  // one new action tried on a model
  "gt.tried": { from: "shell", p: any, answer: either([holding({ skip: WORDS }), holding({ action: data(), change: CHANGE, final: FINAL })]), within: "fast" },
  // what a file, or a report, holds of a model; the words for actions; where one is; the ids a run's hints may name
  "gt.read": { from: "shell", p: any, answer: holding({ value: content() }), within: "long" },
  "gt.words": { from: "shell", p: any, answer: holding({ words: listOf(WORDS, 5000) }), within: "fast" },
  "gt.where": { from: "shell", p: any, answer: holding({ box: either([oneOf([null]), listOf(finite, 6)]) }), within: "fast" },
  "gt.ids": { from: "shell", p: any, answer: holding({ ids: listOf(ID, 1e6) }), within: "fast" },
  // a step of the algorithm about to run, answered by what the study adds to its call; and its answer, by the run it makes
  "run.starting": { from: "shell", p: any, answer: data(), within: "fast" },
  "run.result": { from: "shell", p: any, answer: either([holding({}), holding({ run: data() })]), within: "long" },
  // a step of the study's walk done or not, a line of the status bar, the page busy or not
  step: { from: "study", p: holding({ key: ID, done: flag }) },
  status: { from: "study", p: holding({ text: WORDS }) },
  busy: { from: "study", p: holding({ on: flag, text: WORDS }, ["text"]) },
  // the study's document with nothing marked, before any run
  "run.blank": { from: "shell", p: any, answer: holding({ doc: MAYBE(data()) }), within: "fast" },

  // ---- a panel (req/shell/study/sandbox/panels)
  // how tall its content is; the page's theme, and the study's colours, as they change
  size: { from: "study", p: holding({ h: count(1e5) }) },
  look: { from: "shell", p: any, answer: holding({}), within: "long" },
  // a key pressed or let go with the keyboard in the panel; the page's keys that act now, which it lets go of to the page
  typed: { from: "study", p: holding({ type: oneOf(["keydown", "keyup"]), code: ID, key: ID, mods: listOf(oneOf(["Ctrl", "Alt", "Shift", "Meta"]), 4), repeat: flag }) },
  acting: { from: "shell", p: any, answer: holding({}), within: "long" },
  // of the study's declared actions, by id, those whose control can be pressed and those whose control is on; one's key
  // pressed or let go; the states its actions wait on; its cursors' icons, in their declared order
  controls: { from: "study", p: holding({ shown: NAMES, on: NAMES }) },
  act: { from: "shell", p: any, answer: holding({}), within: "long" },
  states: { from: "study", p: holding({ states: FLAGS }) },
  icons: { from: "study", p: holding({ icons: listOf(MAYBE(holding({ viewBox: ID, inner: text(20000) })), 50) }) },
  // a picture of a part of the image, in pixels of the picture's own; none with no image open
  crop: { from: "study", p: holding({ box: BOX, w: count(4096), h: count(4096), smooth: flag }), answer: any },
  // its tasks (req/shell/ground-truth/tasks): the list, how far one has got, the one open, its steps, whether the model
  // may be uploaded and what is left to do, the open one's item; and what the user did to them
  "tasks.list": { from: "study", p: holding({ tasks: MAYBE(listOf(holding({ key: ID, name: WORDS, title: WORDS }, ["title"]), 1000)), unticks: flag, items: flag }) },
  "tasks.count": { from: "study", p: holding({ key: ID, did: HOW_MANY, of: HOW_MANY, done: flag, shown: WORDS }, ["done", "shown"]) },
  "tasks.open": { from: "study", p: holding({ key: MAYBE(ID) }) },
  "tasks.steps": { from: "study", p: holding({ key: MAYBE(ID), steps: listOf(holding({ key: ID, name: WORDS, said: WORDS, done: flag }, ["said", "done"]), 100), now: MAYBE(ID) }) },
  "tasks.ready": { from: "study", p: holding({ on: flag, state: oneOf(["done", "part", "todo"]), title: text(5000) }, ["state", "title"]) },
  "tasks.now": { from: "study", p: holding({ now: MAYBE(holding({ task: ID, step: MAYBE(ID), item: MAYBE(either([ID, finite])) }, ["step"])) }) },
  "tasks.did": { from: "shell", p: any, answer: holding({}), within: "long" },
  submit: { from: "study", p: holding({ count: count(1e9), items: listOf(holding({ level: oneOf(["error", "warn"]), ok: flag, text: WORDS }, ["level"]), 5000), empty: WORDS }) },
  // the summary's numbers, for its download
  summary: { from: "study", p: holding({ summary: MAYBE(holding({ over: WORDS, rows: listOf(ROW, 1e5) }, ["over"])) }) },
  // the walk's tiles on the minimap, one of them picked; the tile the user works in; the image brought to a place
  "area.map": { from: "study", p: holding({ map: MAYBE(holding({ n: count(100), now: MAYBE(count(1e4)), areas: listOf(holding({ mark: oneOf(["done", "part", ""]), title: WORDS }), 1e4) })) }) },
  "area.pick": { from: "shell", p: any, answer: holding({}), within: "long" },
  "area.current": { from: "study", p: holding({ box: MAYBE(BOX), fill: finite }, ["fill"]) },
  view: { from: "study", p: either([holding({ box: BOX, fill: finite }, ["fill"]), holding({ at: POINT }), holding({ whole: oneOf([true]) })]) },
});
// the longest reason a study may give for what it could not do
const REASON = text(2000);
const QUEUED = 100;
/** @param {Form} form @param {unknown} v */
const of = (form, v) => { long = false; return form(v); };
// what failed, its kind ahead of its words where it is one
/** @param {{ name?: unknown, message?: unknown } | null | undefined} e */
const failure = (e) => (e?.name && e.name !== "Error" ? `${e.name}: ${e.message}` : String(e?.message ?? e)).slice(0, 2000);

// what was asked has no answer, the study gone or too long about it: said elsewhere, and no failure of the page's
/** @param {string} why */
export const ended = (why) => Object.assign(new Error(why), { ended: true });

// what an answer hands over rather than copies, a picture say: moving(p, [picture]) is p, returned by a handler
/** @type {WeakMap<object, Transferable[]>} */
const handing = new WeakMap();
/** @template {object} T @param {T} p @param {Transferable[]} moved @returns {T} */
export const moving = (p, moved) => { handing.set(p, moved); return p; };

/** @typedef {(p: never) => unknown} Handler given what a message holds; what it returns answers a request */
/** @typedef {{ t: string, ok: (p: unknown) => void, no: (e: Error) => void, done: () => void }} Asked done: its deadline no longer runs */
/** @typedef {ReturnType<typeof channel>} Channel */

// One end of a port. handlers: what each kind this end is sent does; kinds: the messages there are; trusted: the
// other end is the shell, whose messages are taken as they are; heard: told of every message that comes; dropped:
// told why one was, and which it was; after(ms, fn): runs fn then, and returns what cancels it; late(kind): told a request had no
// answer in its time, which is then dropped if it comes.
/**
 * @param {MessagePort} port
 * @param {{ handlers: Readonly<Record<string, Handler>>, kinds?: Readonly<Record<string, Kind>>, trusted?: boolean,
 *   heard?: () => void, dropped?: (why: Why, which: string) => void,
 *   after?: (ms: number, fn: () => void) => () => void, late?: (kind: string) => void }} end
 */
export function channel(port, { handlers, kinds = KINDS, trusted = false,
  heard = () => {}, dropped = () => {}, after = () => () => {}, late = () => {} }) {
  /** @type {Map<number, Asked>} the requests still to be answered, by id */
  const asked = new Map();
  let ids = 0, open = true;
  /** @param {object} body @param {Transferable[]} [moved] */
  const send = (body, moved = []) => { if (open) port.postMessage({ v: VERSION, ...body }, moved); };
  /** @param {unknown} m @returns {[Why, string] | null} why m is no message, and what it is, or null for one taken */
  const take = (m) => {
    if (!plain(m) || m.v !== VERSION || !Object.hasOwn(m, "p")) return [WHY.MALFORMED, "no envelope"];
    if (Object.hasOwn(m, "re")) {
      const re = /** @type {number} */ (m.re), want = asked.get(re);
      if (!want || Object.keys(m).length !== 4) return [WHY.UNASKED, "an answer"];
      if (m.ok !== true && m.ok !== false) return [WHY.MALFORMED, "an answer that is neither"];
      if (!trusted && !of(m.ok ? kinds[want.t].answer ?? any : REASON, m.p)) return [long ? WHY.LONG : WHY.MALFORMED, `an answer to ${want.t}`];
      asked.delete(re); want.done();
      if (m.ok) want.ok(m.p); else want.no(Object.assign(new Error(/** @type {string} */ (m.p)), { said: true }));
      return null;
    }
    const t = /** @type {string} */ (m.t), isAsked = Object.hasOwn(m, "id");
    if (typeof t !== "string" || !Object.hasOwn(kinds, t) || !Object.hasOwn(handlers, t)) return [WHY.UNKNOWN, "a message"];
    const whole = Object.keys(m).length === (isAsked ? 4 : 3) && (!isAsked || Number.isSafeInteger(m.id));
    if (!whole || isAsked !== !!kinds[t].answer) return [WHY.MALFORMED, `the envelope of ${t}`];
    if (!trusted && !of(kinds[t].p, m.p)) {
      const why = long ? WHY.LONG : WHY.MALFORMED;
      // whoever asked is told, as nothing else will answer it
      if (isAsked) send({ re: m.id, ok: false, p: why });
      return [why, t];
    }
    const given = /** @type {never} */ (m.p);
    if (!isAsked) { handlers[t](given); return null; }
    const re = m.id;
    Promise.resolve().then(() => handlers[t](given)).then((p) => send({ re, ok: true, p: p ?? {} }, handing.get(/** @type {object} */ (p))),
      (e) => send({ re, ok: false, p: failure(e) }));
    return null;
  };
  port.onmessage = (e) => {
    if (!open) return;
    heard();
    const why = open ? take(e.data) : null;
    if (why) dropped(...why);
  };
  port.onmessageerror = () => { if (open) { heard(); dropped(WHY.MALFORMED, "what cannot be read"); } };
  return {
    /** @param {string} t @param {unknown} [p] @param {Transferable[]} [moved] */
    tell(t, p = {}, moved) { send({ t, p }, moved); },
    /** @param {string} t @param {unknown} [p] @param {Transferable[]} [moved] @returns {Promise<unknown>} */
    ask(t, p = {}, moved) {
      return new Promise((ok, no) => {
        if (!open) return no(ended("left"));
        const id = ++ids, { within } = kinds[t];
        const missed = () => { asked.delete(id); no(ended("late")); late(t); };
        // an answer already come, waiting behind the page's own work as the deadline passed, is let in first
        let done = within ? after(DEADLINES[within], () => { done = after(QUEUED, missed); }) : () => {};
        asked.set(id, { t, ok, no, done: () => done() });
        send({ t, id, p }, moved);
      });
    },
    // nothing is heard or sent any more; what was asked fails with this reason
    /** @param {string} [reason] */
    close(reason = "left") {
      if (!open) return;
      open = false; port.close();
      for (const { no, done } of asked.values()) { done(); no(ended(reason)); }
      asked.clear();
    },
  };
}
