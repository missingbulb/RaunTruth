// What a study offers on a right-click over the image (req/shell/study/sandbox/menu), from its side: its items as the page
// draws them, and what each does kept here, by the word the page answers with.
/** @typedef {{ readonly label: string, run(): unknown } | { readonly label: string, readonly why: string } | { readonly note: string }} Item why: it does not apply there; note: a plain line */
/** @typedef {readonly Item[] | null | undefined} Items */
/** @typedef {{ id: string | null, at: { x: number, y: number, z?: number } | null }} Under the element under the pointer, or none, and the point of the image, over a stack in 3D with its slice, null beside the stack */

/** @param {(kind: string) => void} tell */
export function imageMenu(tell) {
  /** @type {((under: Under) => Items | Promise<Items>) | null} */
  let offers = null;
  /** @type {Map<string, () => unknown>} what the items of the menu asked for last do */
  let runs = new Map();
  let tokens = 0;
  return {
    /** @type {Record<string, (p: never) => unknown>} */
    handlers: {
      /** @param {Under} under */
      async "menu.at"(under) {
        /** @type {typeof runs} */
        const mine = runs = new Map();
        return { items: (await offers?.(under) ?? []).map((item) => {
          if (!("run" in item)) return item;
          const token = String(++tokens);
          mine.set(token, () => item.run());
          return { label: item.label, token };
        }) };
      },
      /** @param {{ token: string }} p */
      async "menu.run"({ token }) { await runs.get(token)?.(); },
    },
    /** @param {(under: Under) => Items | Promise<Items>} fn */
    menu(fn) { offers = fn; tell("menu.offers"); },
  };
}
