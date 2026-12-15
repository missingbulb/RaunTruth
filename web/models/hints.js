// A run's output (req/shell/study/model-schema): {model, hints}, the model of the study's schema and, by an element's id
// as the study's `approve` names it, the algorithm's editing helpers for the tagger: a probability between 0 and 1 and a
// study's reason, either absent. The shell draws, cuts and scores nothing by them. lab/hints.py checks the same.
/** @typedef {{ probability?: number, reason?: string }} Hint */
/** @typedef {{ readonly [id: string]: Hint }} Hints */
/** @typedef {{ model: unknown, hints?: Hints, [key: string]: unknown }} RunOutput */

const FIELDS = new Set(["probability", "reason"]);

/** @type {(v: unknown) => v is Record<string, unknown>} */
const plain = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

// whether a run's output is of this shape, a model with its hints beside it, and not a study's output of before
/**
 * @param {unknown} output
 * @returns {output is RunOutput}
 */
export const isRunOutput = (output) => plain(output) && plain(output.model) && (output.hints === undefined || plain(output.hints));

// what is wrong with a run's output's hints, one line each; none where nothing is. ids: the ids of the model's elements
/**
 * @param {unknown} output
 * @param {Iterable<string>} ids
 * @returns {string[]}
 */
export function problems(output, ids) {
  if (!isRunOutput(output)) return ["it is not {model, hints}"];
  const known = new Set(ids), out = [];
  for (const [id, h] of Object.entries(output.hints ?? {})) {
    if (!known.has(id)) out.push(`hint ${id} names no element of the model`);
    if (!plain(h)) { out.push(`hint ${id} is not an object`); continue; }
    for (const k of Object.keys(h)) if (!FIELDS.has(k)) out.push(`hint ${id} has the unknown field "${k}"`);
    const p = h.probability;
    if (p !== undefined && !(typeof p === "number" && p >= 0 && p <= 1)) out.push(`hint ${id}'s probability is not between 0 and 1`);
    if (h.reason !== undefined && typeof h.reason !== "string") out.push(`hint ${id}'s reason is not text`);
  }
  return out;
}

// the output as the log keeps it: as it came where its hints are sound, else its model alone, which loses nothing a
// person sees outside Edit Mode
/**
 * @template T
 * @param {T} output
 * @param {((model: unknown) => Iterable<string>) | undefined} idsOf
 * @returns {T}
 */
export function checked(output, idsOf) {
  if (!idsOf || !isRunOutput(output)) return output;
  const wrong = problems(output, idsOf(output.model));
  if (!wrong.length) return output;
  console.warn(`the run's hints were dropped: ${wrong.slice(0, 3).join("; ")}${wrong.length > 3 ? `, and ${wrong.length - 3} more` : ""}`);
  const { hints: _, ...rest } = output;
  return /** @type {T} */ (rest);
}
