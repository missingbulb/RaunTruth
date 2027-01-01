// What a study hands the page to keep, a model, an action or a value of its view state, looked through before any of it
// is used (req/shell/study/sandbox/messages): text, whole numbers and fractions, true, false, null, lists and objects,
// as a file would hold them, and no more of it than the page can take. What is not is refused, in a word of the page's.

// why a study's message did nothing, as the page's log says it (req/shell/report/action-log)
export const WHY = Object.freeze({
  LONG: "too long",
  MALFORMED: "malformed",
  UNKNOWN: "unknown kind",
  UNASKED: "answers nothing asked",
  FORBIDDEN: "not the study's to change",
  EARLY: "nothing to change yet",
});
/** @typedef {typeof WHY[keyof typeof WHY]} Why */

// what a study's code failed with, as the page's log says it: a kind of error a browser's own code has, else only that it
// was one, since a study names its errors as it likes
const KINDS_OF_ERROR = new Set(["Error", "TypeError", "RangeError", "ReferenceError", "SyntaxError", "EvalError", "URIError", "AggregateError", "InternalError",
  "AbortError", "DataCloneError", "InvalidStateError", "NotFoundError", "NotSupportedError", "OperationError", "QuotaExceededError", "SecurityError", "TimeoutError"]);
/** @param {string} name */
export const kindOfError = (name) => (KINDS_OF_ERROR.has(name) ? name : "Error");

/** @typedef {Error & { why: Why }} Refusal */
/** @param {Why} why @returns {Refusal} */
export const refused = (why) => Object.assign(new Error(why), { why });

// the most a study may hand over at once: values, characters and how deep
const MOST = Object.freeze({ values: 3e6, characters: 1e7, deep: 60 });

/** @typedef {ReturnType<typeof within>} Allowance */
// what one message may still hold; bytes: whether it may hold bytes as well, which no file does
/** @param {{ bytes?: boolean }} [may] */
export function within({ bytes = false } = {}) {
  let { values, characters } = MOST;
  const left = {
    /** @param {number} n */
    counts(n) { values -= n; if (values < 0) throw refused(WHY.LONG); },
    /** @param {unknown} k a key of an object: a text, and none that an object would take for its own kind */
    key(k) {
      if (typeof k !== "string" || k === "__proto__") throw refused(WHY.MALFORMED);
      characters -= k.length; if (characters < 0) throw refused(WHY.LONG);
      left.counts(1);
    },
    /** @param {unknown} v @param {number} [depth] */
    takes(v, depth = 0) {
      left.counts(1);
      if (typeof v === "string") { characters -= v.length; if (characters < 0) throw refused(WHY.LONG); return; }
      if (v === null || v === undefined || typeof v === "boolean" || Number.isFinite(v)) return;
      if (typeof v !== "object" || depth >= MOST.deep) throw refused(WHY.MALFORMED);
      if (Array.isArray(v)) {
        if (v.length > values) throw refused(WHY.LONG);
        for (let k = 0; k < v.length; k++) { if (v[k] === undefined && !(k in v)) throw refused(WHY.MALFORMED); left.takes(v[k], depth + 1); }
        return;
      }
      if (bytes && ArrayBuffer.isView(v)) return left.counts(v.buffer.byteLength / 64);
      if (Object.getPrototypeOf(v) !== Object.prototype) throw refused(WHY.MALFORMED);
      for (const [k, x] of Object.entries(v)) { left.key(k); left.takes(x, depth + 1); }
    },
  };
  return left;
}
