// The image as a study whose logic is in the sandbox has it: what the logic draws over it (image/drawings.js), and what
// the viewer asks of a study there, a click, the right-click menu, an Analysis File shown read-only, each by a message
// (req/shell/study/sandbox/drawings, /picking, /menu, /looks).
import { work } from "../base/pending.js";
import { looksNow } from "../formats/looks.js";
import { sandboxedDrawings } from "./image/drawings.js";
/** @import { Look } from "../formats/looks.js" */
/** @import { PageState } from "./study_contract.js" */
/** @import { ModelDoc } from "../models/model_file.js" */
/** @import { watchedState } from "./watched_state.js" */
/** @typedef {{ label: string, token: string } | { label: string, why: string } | { note: string }} Offered an item of the study's menu, token what it is chosen by */

/**
 * @param {object} deps
 * @param {() => { overlay: HTMLElement, scroller: HTMLElement, layer(name: string, kind: import("./image/image_layers.js").LayerKind): SVGGElement, toImage(e: { clientX: number, clientY: number }): number[] } | null} deps.view
 * @param {Pick<PageState, "get" | "watch">} deps.page
 * @param {() => number} deps.zoom
 * @param {readonly Look[]} deps.looks
 * @param {ReturnType<typeof watchedState<{}, object>>} deps.watched
 * @param {(kind: string, p: object) => Promise<unknown>} deps.ask  the study's logic asked, null where it could not answer
 * @param {AbortSignal} deps.signal
 */
export function sandboxedView({ view, page, zoom, looks, watched, ask, signal }) {
  const drawings = sandboxedDrawings({ view, page, zoom, selected: () => watched.get().ui.selected, signal });
  watched.watch("drawings/selected", (s) => s.ui.selected, drawings.mark);
  watched.watch("drawings/zoom", (s) => s.ui.zoom, drawings.zoomed);
  drawings.follows(/** @type {NonNullable<ReturnType<typeof view>>} */ (view()).scroller);
  /** @param {string} kind @param {object} p @param {string} what @returns {Promise<unknown>} null too where the study is gone */
  const asked = (kind, p, what) => work.during(ask(kind, p).catch((e) => { if (e.ended) return null; throw e; }), what);

  // the theme decides a look's colour, so the study is told of the looks again as it changes
  const themed = new MutationObserver(watched.touch);
  themed.observe(document.documentElement, { attributeFilter: ["data-theme"] });
  signal.addEventListener("abort", () => themed.disconnect());
  matchMedia("(prefers-color-scheme: light)").addEventListener("change", watched.touch, { signal });

  // after what the study is told changed, the page is at rest only once the study has drawn it
  let drawing = false, again = false;
  async function drawn() {
    if (drawing) { again = true; return; }
    drawing = true;
    do { again = false; await asked("drawn", {}, "the study drawing"); } while (again);
    drawing = false;
  }
  let offers = false;
  return {
    looks: looksNow(looks),
    takes: { ...drawings.takes, "menu.offers"() { offers = true; } },
    /** @param {string} kind a message the logic was sent */
    told(kind) { if (kind === "snapshot") drawn(); },
    // a study that starts again draws anew; one that stopped leaves what it drew
    /** @param {string} state */
    turned(state) { if (state === "starting" || state === "left") { drawings.clear(); offers = false; } },
    hooks: {
      pickAt: drawings.at,
      pick: (/** @type {unknown} */ id) => { asked("picked", { id, open: false }, "the study told of a click"); },
      open: (/** @type {unknown} */ id) => { asked("picked", { id, open: true }, "the study told of a click"); },
      /** @param {MouseEvent} e @returns {Promise<{ label?: string, note?: string, why?: string, run?: () => void }[]> | null} */
      menuAt(e) {
        if (!offers) return null;
        const [x, y] = /** @type {NonNullable<ReturnType<typeof view>>} */ (view()).toImage(e);
        return asked("menu.at", { id: drawings.at(e), at: { x, y } }, "the study's menu").then((r) => (/** @type {{ items: Offered[] } | null} */ (r)?.items ?? [])
          .map((item) => ("token" in item ? { label: item.label, run: () => { asked("menu.run", { token: item.token }, "an item of the study's menu"); } } : item)));
      },
      /** @param {ModelDoc} doc @returns {Promise<string>} */
      showTruth: (doc) => asked("truth.show", { doc }, "the study showing a model").then((r) => /** @type {{ says: string } | null} */ (r)?.says ?? ""),
      dropTruth: () => { asked("truth.drop", {}, "the study showing a model"); },
    },
  };
}
