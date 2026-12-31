// The page's side of the gestures a study in the sandbox takes over the image (req/shell/study/sandbox/gestures), in 2D and
// in 3D alike: which press is one, by what the study said of its layers; the study told how far one has come, once a
// frame at most and never before it answered of the last; what it would make of the model shown until it ends, and then
// its one GT action kept, or nothing where it is given up (req/shell/drag/escape). The pointer is the page's alone.
import { work } from "../../base/pending.js";
import { svgEl } from "../../base/svg.js";
/** @import { Offered } from "../../sandbox/held_models.js" */
/** @import { Hit } from "./drawings.js" */
/** @import { LayerKind } from "./image_layers.js" */

/** @typedef {{ x: number, y: number, z?: number }} At */
/** @typedef {{ clientX: number, clientY: number }} Pointer */
/**
 * What a viewer says of a pointer's place: the element there; a point of the image followed from a press on that element,
 * or from none; and whether a press is the view's own way to pan or turn
 * @typedef {{ hit(e: Pointer, among?: ReadonlySet<string> | null, but?: string | null): Hit | null, hold(id: string | null, e: Pointer): (e: Pointer) => At | null, steers?(e: PointerEvent): boolean }} Seer
 */
/** @typedef {{ radius: number, colour: string, dashed?: boolean }} Brush */
/** @typedef {{ name: string, on: "image" | "bare" | string[], shape: "drag" | "stroke" | "click", right?: boolean, aims?: string[], follow?: boolean, cursor?: "cross" | Brush }} Takes a gesture as the study says it (protocol.js) */
/** @typedef {{ move(e: PointerEvent): void, up(e: PointerEvent): boolean | void, cancel(): void }} Held up answers true for a press let go in place, a click of the view's */

// how far a press goes before it is a drag, in screen pixels
const MOVED_PX = 4;

/**
 * @param {object} deps
 * @param {() => Seer} deps.seer  the viewer the image is on show in
 * @param {() => { scroller: HTMLElement, layer(name: string, kind: LayerKind): SVGGElement, toImage(e: Pointer): number[] }} deps.flat
 * @param {HTMLElement} deps.stage  the 3D view's
 * @param {() => boolean} deps.annotating
 * @param {(preview: Offered | null) => object | null} deps.offered  the model a study's preview says
 * @param {(preview: object | null) => void} deps.shows
 * @param {(action: Record<string, unknown>) => Promise<boolean>} deps.act  whether the action was taken
 * @param {(kind: string, p: object) => Promise<unknown>} deps.ask  the study's logic asked, null where it could not answer
 * @param {(kind: string, p: object) => void} deps.tell
 * @param {() => void} deps.changed  told as what Escape or Enter gives up may have changed
 * @param {AbortSignal} deps.signal
 */
export function sandboxedGestures({ seer, flat, stage, annotating, offered, shows, act, ask, tell, changed, signal }) {
  /** @type {readonly Takes[]} */
  let takes = [];
  let count = 0, pressed = false;
  // what must have ended before the next one's first word: two never change the model at once
  let before = Promise.resolve();
  /** @type {ReturnType<typeof gesture> | null} the one under way with a button down, and the one a click is followed by */
  let live = null, trail = /** @type {ReturnType<typeof gesture> | null} */ (null);
  let pointer = /** @type {PointerEvent | null} */ (null);

  /** @param {Takes["shape"]} shape @param {boolean} [right] */
  const those = (shape, right = false) => (annotating() ? takes.filter((t) => t.shape === shape && !!t.right === right) : []);
  /** @param {readonly Takes[]} list */
  const layersOf = (list) => new Set(list.flatMap((t) => (Array.isArray(t.on) ? t.on : [])));
  // the gesture of these a press here is, on an element before anywhere
  /** @param {readonly Takes[]} list @param {Pointer} e @returns {{ t: Takes, id: string | null } | null} */
  function found(list, e) {
    const among = layersOf(list), hit = among.size ? seer().hit(e, among) : null, on = hit && list.find((t) => Array.isArray(t.on) && t.on.includes(hit.layer));
    if (on) return { t: on, id: hit.id };
    const t = list.find((t) => t.on === "image" || (t.on === "bare" && !seer().hit(e)));
    return t ? { t, id: null } : null;
  }

  // one gesture, from its first word to its end
  /** @param {Takes} t @param {string | null} id @param {PointerEvent} e */
  function gesture(t, id, e) {
    const n = ++count, turn = before, aims = t.aims && new Set(t.aims), held = seer().hold(id, e);
    const placed = (/** @type {Pointer} */ e) => (id === null ? seer().hold(null, e)(e) : held(e));
    const from = placed(e);
    let last = e, path = from ? [from] : [], due = false, busy = false, over = false, dropped = false;
    const said = () => {
      const p = { name: t.name, n, id, from, at: placed(last) ?? from, over: aims ? seer().hit(last, aims, id)?.id ?? null : null, path: t.shape === "stroke" ? path : [] };
      path = [];
      return p;
    };
    // nothing kept of it
    const drop = () => { dropped = over = true; shows(null); };
    // where it is now, once what was said last is answered and drawn over
    function send() {
      if (busy || !due || over) return;
      busy = true; due = false;
      const framed = /** @type {Promise<void>} */ (new Promise((ok) => { requestAnimationFrame(() => ok()); }));
      const answered = turn.then(() => (over ? undefined : ask("gesture.move", said()))).then((r) => {
        if (r === null) return drop();
        const { preview } = /** @type {{ preview?: Offered | null }} */ (r ?? {});
        if (preview === undefined) return;
        const model = offered(preview);
        if (!dropped) shows(model);
      });
      work.during(Promise.all([framed, answered]).then(() => { busy = false; send(); }, (e) => { drop(); throw e; }), "a gesture over the image");
    }
    /** @param {PointerEvent} e */
    function goes(e) {
      last = e;
      if (t.shape === "stroke") { const at = placed(e); if (at) path.push(at); }
    }
    return {
      t, begin() { due = true; send(); },
      /** @param {PointerEvent} e */
      move(e) { if (over) return; goes(e); due = true; send(); },
      /** @param {PointerEvent} e */
      end(e) {
        if (over) return;
        goes(e); over = true;
        before = work.during(turn.then(async () => {
          if (dropped) return;
          const r = /** @type {{ action: Record<string, unknown> | null } | null} */ (await ask("gesture.end", said()));
          // an action taken ends the preview in the same draw
          if (!r?.action || !await act(r.action)) shows(null);
        }), "a gesture over the image").catch((e) => { shows(null); console.error(e); });
      },
      cancel() { if (over) return; drop(); tell("gesture.cancel", { name: t.name, n }); },
    };
  }

  // ---- a click followed from one to the next
  const followed = () => those("click").find((t) => t.follow) ?? null;
  /** @param {PointerEvent} e */
  function follow(e) {
    const t = followed();
    if (trail && trail.t.name !== t?.name) { trail.cancel(); trail = null; }
    if (!t || e.buttons) return;
    if (trail) trail.move(e); else { trail = gesture(t, null, e); trail.begin(); }
  }
  function giveUp() {
    const t = followed();
    if (!t) return;
    if (trail) trail.cancel(); else tell("gesture.cancel", { name: t.name, n: ++count });
    trail = null;
  }

  // ---- what the pointer shows
  let ring = /** @type {SVGElement | null} */ (null);
  const shown = () => (annotating() ? takes.find((t) => t.cursor)?.cursor ?? null : null);
  function cursor() {
    const c = shown(), brush = c && c !== "cross" && pointer && flat().scroller.contains(/** @type {Node} */ (pointer.target)) ? c : null;
    for (const el of [flat().scroller, stage]) el.classList.toggle("crossing", c === "cross");
    if (!brush || !pointer) { ring?.remove(); ring = null; return; }
    if (!ring?.isConnected) { ring = svgEl("circle", { fill: "none", "stroke-width": 1, "vector-effect": "non-scaling-stroke", "pointer-events": "none" }); flat().layer("pointer", "tools").append(ring); }
    const [x, y] = flat().toImage(pointer), { radius: r, colour, dashed } = brush;
    for (const [k, v] of Object.entries({ cx: x, cy: y, r, stroke: colour, "stroke-dasharray": dashed ? "3 2" : "none" })) if (ring.getAttribute(k) !== String(v)) ring.setAttribute(k, String(v));
  }

  /** @param {PointerEvent} e */
  function moves(e) { pointer = e; cursor(); follow(e); }
  for (const el of [flat().scroller, stage]) {
    el.addEventListener("pointermove", moves, { signal });
    el.addEventListener("pointerdown", (e) => { pointer = e; }, { signal, capture: true });
    el.addEventListener("pointerleave", () => { pointer = null; cursor(); }, { signal });
  }
  // a field's Enter is its own
  addEventListener("keydown", (e) => { if (e.key === "Escape" || (e.key === "Enter" && !(e.target instanceof Element && e.target.closest("input, select, textarea")))) giveUp(); }, { signal });
  // the study's gestures changed, or whether the user annotates has
  function refresh() { cursor(); if (pointer) follow(pointer); changed(); }
  // whatever is under way given up; and nothing taken either
  function stop() { live?.cancel(); trail?.cancel(); live = trail = null; }
  function clear() { stop(); takes = []; refresh(); }
  signal.addEventListener("abort", () => { live = trail = null; takes = []; cursor(); });

  return {
    takes: {
      /** @param {{ takes: Takes[] }} p */
      gestures(p) { takes = p.takes; refresh(); },
    },
    stop, clear, refresh,
    following: () => !!followed(), giveUp,
    // what is marked as under the pointer: a handle before what it lies on, and nothing under a tool that takes every press
    /** @param {Pointer} e @returns {Hit | null} */
    under(e) {
      if (those("stroke").some((t) => t.on === "image")) return null;
      const among = layersOf(annotating() ? takes : []);
      return (among.size ? seer().hit(e, among) : null) ?? seer().hit(e);
    },
    hooks: {
      // a press on the image, taken from the view where it is a gesture's, a second finger's among them
      /** @param {PointerEvent} e @returns {Held | null} */
      press(e) {
        if (pressed) return { move() {}, up() {}, cancel() {} };
        const right = e.button === 2;
        if ((e.button !== 0 && !right) || seer().steers?.(e)) return null;
        const stroke = found(those("stroke", right), e), is = stroke ?? found(those("drag", right), e);
        if (!is) return null;
        /** @type {ReturnType<typeof gesture> | null} */
        let g = null;
        const begin = () => (g ??= live = gesture(is.t, is.id, e));
        pressed = true;
        if (stroke) begin().begin();
        const done = () => { pressed = false; live = null; };
        return {
          move(now) { if (g || Math.hypot(now.clientX - e.clientX, now.clientY - e.clientY) > MOVED_PX) begin().move(now); },
          up(now) { done(); if (!g) return true; g.end(now); },
          cancel() { done(); g?.cancel(); },
        };
      },
      // whether a press let go in place is a gesture's click
      /** @param {PointerEvent} e */
      clicked(e) {
        const is = found(those("click"), e);
        if (!is) return false;
        // beside a stack in 3D there is no point to click
        const mine = trail?.t.name === is.t.name ? trail : null, at = seer().hold(is.id, e)(e);
        if (!at && !(is.t.aims && seer().hit(e, new Set(is.t.aims)))) return true;
        (mine ?? gesture(is.t, is.id, e)).end(e);
        trail = null;
        return true;
      },
      // a tool that takes every press, or a click followed: a double click opens nothing
      capturesPointer: () => those("stroke").some((t) => t.on === "image"),
      follows: () => !!followed(),
    },
  };
}
