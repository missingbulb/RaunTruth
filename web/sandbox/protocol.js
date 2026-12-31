// What passes between the shell and a frame of a study's (req/shell/study/sandbox/messages): one envelope, and one
// table of the messages there are, each with who sends it and what it holds. A study's side is never trusted: a
// message that is not whole and of its kind's form is dropped and counted, no handler meets it, and nothing it holds
// can throw here.
//   { v: 1, t: "ready", p: {} }                  a notice
//   { v: 1, t: "start", id: 7, p: {…} }          a request, which is answered by
//   { v: 1, re: 7, ok: true, p: {} }             its answer; ok: false carries why, a text
// Both sides read this file, so it touches nothing but the port it is given: a page's or a worker's.

export const VERSION = 1;
/** @typedef {"runtime" | "tasks" | "summary" | "python"} Role which part of a study: its logic or its Python, each in a worker, or a panel, in a frame */
/** @type {readonly Role[]} */
export const ROLES = ["runtime", "tasks", "summary", "python"];

// ---- the forms a value may have: each says whether one is of it
/** @typedef {(v: unknown) => boolean} Form */
/** @param {number} most characters @returns {Form} */
export const text = (most) => (v) => typeof v === "string" && v.length <= most;
/** @param {number} most @returns {Form} */
export const count = (most) => (v) => Number.isInteger(v) && /** @type {number} */ (v) >= 0 && /** @type {number} */ (v) <= most;
/** @type {Form} */
export const finite = (v) => Number.isFinite(v);
/** @type {Form} */
export const flag = (v) => typeof v === "boolean";
/** @param {readonly unknown[]} values @returns {Form} */
export const oneOf = (values) => (v) => values.includes(v);
/** @param {Form} form @param {number} most @returns {Form} */
export const listOf = (form, most) => (v) => Array.isArray(v) && v.length <= most && Array.from(v).every(form);
// bytes, the whole buffer under them no larger than they may be
/** @param {number} most @returns {Form} */
export const bytes = (most) => (v) => v instanceof Uint8Array && v.buffer.byteLength <= most;
// an object of these fields, all of them, those named in may left out, and no other
/** @param {Readonly<Record<string, Form>>} fields @param {readonly string[]} [may] @returns {Form} */
export const holding = (fields, may = []) => (v) => plain(v) && Object.keys(v).every((k) => Object.hasOwn(fields, k))
  && Object.entries(fields).every(([k, form]) => (Object.hasOwn(v, k) ? form(v[k]) : may.includes(k)));
/** @type {Form} */
const any = () => true;
/** @param {unknown} v @returns {v is Record<string, unknown>} */
const plain = (v) => typeof v === "object" && v !== null && Object.getPrototypeOf(v) === Object.prototype;

// how long an answer may take, ms, by class: bringing the study in, and what the page waits on to draw
export const DEADLINES = Object.freeze({ start: 10000, fast: 2000 });

// ---- what several kinds hold
const ID = text(200), WORDS = text(500), POINT = holding({ x: finite, y: finite });
/** @type {(forms: readonly Form[]) => Form} */
const either = (forms) => (v) => forms.some((form) => form(v));
// a drawing's changed elements, by the id each carries; what an element holds is for the drawing's own list to refuse
const PATCH = holding({ layer: ID, replace: listOf(holding({ id: ID, svg: text(1e6) }), 5000), remove: listOf(ID, 5000) });
const ITEM = either([holding({ label: WORDS, token: ID }), holding({ label: WORDS, why: WORDS }), holding({ note: WORDS })]);

// ---- a study's Python: each thing it is asked is answered with what it now holds and what came of it, or how it failed;
// an algorithm's answer is JSON text, its arrays the bytes beside it. What is asked takes as long as it takes
const HOLDS = { heap: count(2 ** 40), files: count(2 ** 40) };
const FAILED = holding({ text: text(20000), type: text(200), stack: text(20000) });
/** @param {Readonly<Record<string, Form>>} [came] @returns {Kind} */
const python = (came = {}) => ({ from: "shell", p: any, answer: either([holding({ ...HOLDS, failed: FAILED }), holding({ ...HOLDS, ...came })]) });
/** @type {Readonly<Record<string, Kind>>} */
const PYTHON = {
  // Python itself started, from its own files; packages added to it; the study's modules, and what its entry says as ready
  "python.start": python(),
  "python.packages": python(),
  "python.study": python({ info: text(1e7) }),
  // an image's file, a piece at a time, then opened; an action run on it; the image let go of
  "python.piece": python(),
  "python.open": python(),
  "python.call": python({ meta: text(2 ** 28), bytes: either([oneOf([null]), bytes(2 ** 32)]) }),
  "python.close": python(),
};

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
  // a panel's hover help and its menu, as words the page draws beside a box of the panel's; no text, or no items: gone
  help: { from: "study", p: holding({ by: holding({ x: finite, y: finite, w: finite, h: finite }), text: text(2000) }) },
  menu: { from: "study", p: holding({ at: POINT, items: listOf(ITEM, 100) }) },
  // one of its items chosen
  "menu.run": { from: "shell", p: any, answer: holding({}), within: "fast" },
  ...PYTHON,
  // the study leaves
  leave: { from: "shell", p: any },
});
// the longest reason a study may give for what it could not do
const REASON = text(2000);
const QUEUED = 100;

/** @typedef {(p: never) => unknown} Handler given what a message holds; what it returns answers a request */
/** @typedef {{ t: string, ok: (p: unknown) => void, no: (e: Error) => void, done: () => void }} Asked done: its deadline no longer runs */
/** @typedef {ReturnType<typeof channel>} Channel */

// One end of a port. handlers: what each kind this end is sent does; kinds: the messages there are; trusted: the
// other end is the shell, whose messages are taken as they are; heard: told of every message that comes; dropped:
// told why one was; after(ms, fn): runs fn then, and returns what cancels it; late(kind): told a request had no
// answer in its time, which is then dropped if it comes.
/**
 * @param {MessagePort} port
 * @param {{ handlers: Readonly<Record<string, Handler>>, kinds?: Readonly<Record<string, Kind>>, trusted?: boolean,
 *   heard?: () => void, dropped?: (why: string) => void,
 *   after?: (ms: number, fn: () => void) => () => void, late?: (kind: string) => void }} end
 */
export function channel(port, { handlers, kinds = KINDS, trusted = false,
  heard = () => {}, dropped = () => {}, after = () => () => {}, late = () => {} }) {
  /** @type {Map<number, Asked>} the requests still to be answered, by id */
  const asked = new Map();
  let ids = 0, open = true;
  /** @param {object} body @param {Transferable[]} [moved] */
  const send = (body, moved = []) => { if (open) port.postMessage({ v: VERSION, ...body }, moved); };
  /** @param {unknown} m @returns {string | null} why m is no message, or null for one taken */
  const take = (m) => {
    if (!plain(m) || m.v !== VERSION || !Object.hasOwn(m, "p")) return "no envelope";
    if (Object.hasOwn(m, "re")) {
      const re = /** @type {number} */ (m.re), want = asked.get(re);
      if (!want || Object.keys(m).length !== 4) return "an answer to nothing asked";
      if (m.ok !== true && m.ok !== false) return "an answer that is neither";
      if (!trusted && !(m.ok ? kinds[want.t].answer ?? any : REASON)(m.p)) return `a malformed answer to ${want.t}`;
      asked.delete(re); want.done();
      if (m.ok) want.ok(m.p); else want.no(new Error(/** @type {string} */ (m.p)));
      return null;
    }
    const t = /** @type {string} */ (m.t), isAsked = Object.hasOwn(m, "id");
    if (typeof t !== "string" || !Object.hasOwn(kinds, t) || !Object.hasOwn(handlers, t)) return "an unknown kind";
    const whole = Object.keys(m).length === (isAsked ? 4 : 3) && (!isAsked || Number.isSafeInteger(m.id));
    if (!whole || isAsked !== !!kinds[t].answer) return `a malformed envelope of ${t}`;
    if (!trusted && !kinds[t].p(m.p)) return `a malformed ${t}`;
    const given = /** @type {never} */ (m.p);
    if (!isAsked) { handlers[t](given); return null; }
    const re = m.id;
    Promise.resolve().then(() => handlers[t](given)).then((p) => send({ re, ok: true, p: p ?? {} }),
      (e) => send({ re, ok: false, p: String(e?.message ?? e).slice(0, 2000) }));
    return null;
  };
  port.onmessage = (e) => {
    if (!open) return;
    heard();
    const why = open ? take(e.data) : null;
    if (why) dropped(why);
  };
  port.onmessageerror = () => { if (open) { heard(); dropped("what cannot be read"); } };
  return {
    /** @param {string} t @param {unknown} [p] @param {Transferable[]} [moved] */
    tell(t, p = {}, moved) { send({ t, p }, moved); },
    /** @param {string} t @param {unknown} [p] @param {Transferable[]} [moved] @returns {Promise<unknown>} */
    ask(t, p = {}, moved) {
      return new Promise((ok, no) => {
        if (!open) return no(new Error("left"));
        const id = ++ids, { within } = kinds[t];
        const missed = () => { asked.delete(id); no(new Error("late")); late(t); };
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
      for (const { no, done } of asked.values()) { done(); no(new Error(reason)); }
      asked.clear();
    },
  };
}
