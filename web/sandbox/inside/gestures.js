// The gestures a study takes over the image (req/shell/study/sandbox/gestures), from its side: which presses are one, and
// what each comes to. The page follows the pointer, in 2D and in 3D alike, and says at most once a frame how far a
// gesture has come; the study answers by what it draws, at once, and at its end by one GT action, or none.
/** @import { NewAction } from "../../models/truth_actions.js" */

/** @typedef {{ readonly x: number, readonly y: number, readonly z?: number }} At a point of the image in its pixels; z its slice, over a stack in 3D alone */
/**
 * How far a gesture has come
 * @typedef {object} Now
 * @property {string | null} id    the element pressed, where it is on elements
 * @property {At} from             where the press was, or the pointer as a followed one began
 * @property {At} at               where the pointer is: in 3D at the depth of the element pressed, else on the brightest
 *                                 voxel under it
 * @property {string | null} over  the element of its aims under the pointer, the one pressed left out
 * @property {readonly At[]} path  a stroke's points since the last time it was told of
 */
/**
 * What a study makes of a gesture: move answers the model it would make, shown until the gesture ends, null for none, or
 * nothing where that has not changed; end answers the GT action, or null
 * @typedef {{ move?: (now: Now) => object | null | void, end?: (now: Now) => NewAction | null | void | Promise<NewAction | null | void> }} Begun
 */
/**
 * Which presses are the gesture's
 * @typedef {object} Takes
 * @property {"image" | "bare" | readonly string[]} on  on an element of these layers; where no element is; or anywhere
 * @property {"drag" | "stroke" | "click"} [shape]      drag, the first: a press let go in place is a click still; stroke:
 *                                                      from the press on, a dab included; click: let go in place, any other press the view's
 * @property {boolean} [right]           with the right button, which let go in place opens the menu still
 * @property {readonly string[]} [aims]  the layers it is told the element under the pointer of
 * @property {boolean} [follow]          a click told of as the pointer goes to it with no button down, given up by Escape
 * @property {"cross" | { radius: number, colour: string, dashed?: boolean }} [cursor]  a ring as wide as this in the image's pixels, "#rrggbb"
 */

/**
 * @param {object} deps
 * @param {(kind: string, p: object) => void} deps.tell
 * @param {{ model(): object | null, offer(model: object | null): object | null, preview(model: object | null): void }} deps.state
 */
export function studyGestures({ tell, state }) {
  /** @type {Map<string, { begin: (start: Now) => Begun | null | void, takes: Takes | null, cancelled?: () => void }>} */
  const known = new Map();
  /** @type {Map<number, Begun | null>} those under way */
  const begun = new Map();
  let told = "[]";
  function say() {
    const takes = [...known].flatMap(([name, { takes: t }]) => (t ? [{ ...t, name, shape: t.shape ?? "drag" }] : []));
    if (JSON.stringify(takes) === told) return;
    told = JSON.stringify(takes);
    tell("gestures", { takes });
  }
  /** @param {{ name: string, n: number } & Now} p */
  function of({ name, n, ...start }) {
    if (!begun.has(n)) begun.set(n, known.get(name)?.begin(start) ?? null);
    return begun.get(n);
  }
  return {
    /** @type {Record<string, (p: never) => unknown>} */
    handlers: {
      /** @param {{ name: string, n: number } & Now} p */
      "gesture.move"(p) {
        const made = of(p)?.move?.(p);
        if (made === undefined) return {};
        // the model as it is, shown as itself
        const model = made === state.model() ? null : made;
        state.preview(model);
        return { preview: state.offer(model) };
      },
      /** @param {{ name: string, n: number } & Now} p */
      async "gesture.end"(p) {
        let action = null;
        try { action = await of(p)?.end?.(p) ?? null; } finally { begun.delete(p.n); if (!action) state.preview(null); }
        return { action };
      },
      /** @param {{ name: string, n: number }} p */
      "gesture.cancel"({ name, n }) { begun.delete(n); state.preview(null); known.get(name)?.cancelled?.(); },
    },
    // a gesture of the study's, by a name of its own: begin says what comes of one as it begins, or null for nothing;
    // cancelled: told as one is given up, what it previewed gone already. It is taken once takes says of what
    /** @param {string} name @param {(start: Now) => Begun | null | void} begin @param {{ cancelled?: () => void }} [and] */
    gesture(name, begin, { cancelled } = {}) {
      if (known.has(name)) throw new Error(`the gesture ${name} is made already`);
      known.set(name, { begin, cancelled, takes: null });
      return Object.freeze({
        // which presses are this gesture's from now on, null for none; only ever while the user annotates
        /** @param {Takes | null} takes */
        takes(takes) { /** @type {{ takes: Takes | null }} */ (known.get(name)).takes = takes; say(); },
      });
    },
  };
}
