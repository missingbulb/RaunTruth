// The children of parent made from a list of items, one each, in its order, before anchor() (req/shell/kept-lists): an
// item is its own key (its markup, say), or {key, ...} where refresh(node, item, was) brings a child up to the item now
// held under the same key. A child whose key is in the new list stays, one whose key is not is removed, and a key new to
// the list is made into a child by make(item), so a redraw keeps the focus, the choice and the place each child held.
/**
 * @template {string | { readonly key: string }} T
 * @template {ChildNode} N
 * @param {Node} parent
 * @param {(item: T) => N} make
 * @param {{ refresh?: (node: N, item: T, was: T) => void, anchor?: () => Node | null }} [options]
 * @returns {{ first: () => N | undefined, set(items: readonly T[]): void }}
 */
export function keptChildren(parent, make, { refresh, anchor = () => null } = {}) {
  /** @typedef {{ node: N, it: T }} Kept */
  let order = /** @type {Kept[]} */ ([]), byKey = /** @type {Map<string, Kept>} */ (new Map());
  /** @param {T} it */
  const keyOf = (it) => (typeof it === "string" ? it : it.key);
  return {
    first: () => order[0]?.node,
    set(items) {
      const next = new Map(), want = items.map((it) => {
        const k = keyOf(it), had = byKey.get(k);
        let node = had?.node;
        if (!node) node = make(it);
        else if (refresh && /** @type {Kept} */ (had).it !== it) refresh(node, it, /** @type {Kept} */ (had).it);
        const e = { node, it }; next.set(k, e); return e;
      });
      for (const [k, e] of byKey) if (next.get(k)?.node !== e.node) e.node.remove();
      const live = order.map((e) => e.node).filter((n) => n.isConnected), placed = new Set();
      let j = 0;
      for (const { node } of want) {
        while (j < live.length && placed.has(live[j])) j++;
        if (live[j] === node) j++;
        else parent.insertBefore(node, live[j] ?? anchor());
        placed.add(node);
      }
      order = want; byKey = next;
    },
  };
}
