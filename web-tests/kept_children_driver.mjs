// The page's kept list (web/base/kept_children.js, req/shell/kept-lists), in headless Chromium on a blank page of the
// site's: set() keeps the child of every key that stays, removes one gone and makes one new, so a focused child keeps
// the focus; refresh runs for a kept key handed a new item; new children go before the anchor. Exits 1 on a failed
// check, 2 when it cannot run.
// How it works: a unit test of the page's own kept-list code in the browser whose DOM it keeps: it imports keptChildren
// into a blank page of the site's, sets lists of keyed items in turn on a box of its own, and compares the nodes, the
// focus and the calls made with the ones before; a DOM, focus included, is what makes Node unable to run it.
//   node web-tests/kept_children_driver.mjs
import { testWorld, check } from "./world.mjs";

const w = await testWorld({ serves: { "/web/blank.html": "<!doctype html><meta charset=utf-8><title>blank</title>" } });
const page = await w.device().visits("/web/blank.html", { until: "none" });

try {
  const got = await page.evaluate(async () => {
    const m = await import(`${location.origin}/web/base/kept_children.js`).then((x) => x, (e) => ({ failed: e.message }));
    if (!m.keptChildren) return { failed: m.failed || "no keptChildren" };
    const { keptChildren } = m;
    const made = [], refreshed = [];
    const box = document.body.appendChild(document.createElement("div"));
    const end = box.appendChild(document.createElement("hr"));
    const button = (it) => { made.push(it.key); const b = document.createElement("button"); b.textContent = it.key; return b; };
    const list = keptChildren(box, button, { refresh: (n, it, was) => refreshed.push([it.key, it.n, was.n]), anchor: () => end });
    const items = { a: { key: "a", n: 0 }, b: { key: "b", n: 0 }, c: { key: "c", n: 0 }, d: { key: "d", n: 0 } };
    list.set([items.a, items.b, items.c]);
    const [a, b, c] = [...box.children];
    a.focus();
    made.length = 0;
    list.set([items.a, items.c, items.d]);
    const order = [...box.children].map((n) => n.textContent);
    const same = box.children[0] === a && box.children[1] === c;
    const focused = document.activeElement === a;
    const madeOnce = [...made];
    list.set([{ key: "a", n: 1 }, items.c, items.d]);
    const strings = keptChildren(document.body.appendChild(document.createElement("ul")),
      (t) => Object.assign(document.createElement("li"), { textContent: t }));
    strings.set(["x", "y"]);
    const x = strings.first();
    strings.set(["y", "x"]);
    const swapped = x.isConnected && x.parentNode.lastChild === x;
    list.set([]);
    return { order, same, bGone: !b.isConnected, focused, madeOnce, refreshed, swapped,
      emptied: [...box.children].map((n) => n.nodeName), first: list.first() === undefined };
  });
  if (got.failed) { check(false, "the page's kept list loads", got); process.exit(1); }
  check(got.same && got.bGone, "a kept key is the same node, a key gone is removed", got);
  check(JSON.stringify(got.order) === JSON.stringify(["a", "c", "d", ""]), "the children are in the items' order, before the anchor", got.order);
  check(JSON.stringify(got.madeOnce) === JSON.stringify(["d"]), "only the new key is made", got.madeOnce);
  check(got.focused, "a focused child keeps the focus when a neighbour goes and another comes", got);
  check(JSON.stringify(got.refreshed) === JSON.stringify([["a", 1, 0]]), "refresh runs for a kept key handed a new item, not for the same item", got.refreshed);
  check(got.swapped, "a string is its own key, and a reorder moves the node it keeps", got);
  check(JSON.stringify(got.emptied) === JSON.stringify(["HR"]) && got.first, "set([]) empties the list, leaving the anchor, and first() is undefined", got);
} finally {
  await w.end();
}
