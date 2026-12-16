// Runs the selection of a list (web/base/list_selection.js) under Node, case by case, and prints each case's outcome as one
// JSON object for test_list_selection.py to judge.
//   node web-tests/list_selection_driver.mjs
import path from "node:path";
import { fileURLToPath } from "node:url";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const { listSelection } = await import(path.join(repo, "web", "base", "list_selection.js"));

// a selection over a list whose order a case may change, counting each time it says it changed
const made = (ids = ["a", "b", "c", "d", "e", "f"]) => {
  const at = { order: ids, said: [] };
  at.s = listSelection({ order: () => at.order, changed: (set) => at.said.push([...set].sort()) });
  return at;
};
const out = {};
let x = made();
x.s.click("b"); x.s.click("d");
out.plain = { ids: x.s.ids(), anchor: x.s.anchor, current: x.s.current };
x.s.click("b", { toggle: true }); out.toggledOn = { ids: x.s.ids(), anchor: x.s.anchor };
x.s.click("d", { toggle: true }); out.toggledOff = { ids: x.s.ids(), anchor: x.s.anchor };
x = made(); x.s.click("b"); x.s.click("e", { range: true }); out.rangeDown = x.s.ids();
x.s.click("a", { range: true }); out.rangeReplaced = { ids: x.s.ids(), anchor: x.s.anchor };
x = made(); x.s.click("e"); x.s.click("b", { range: true }); out.rangeUp = x.s.ids();
x = made(); x.s.click("a"); x.s.click("f", { toggle: true }); x.s.click("c", { range: true }); out.rangeKeepsToggled = x.s.ids();
x = made(); x.s.click("c", { range: true }); out.rangeNoAnchor = { ids: x.s.ids(), anchor: x.s.anchor };
// the range is over the ids listed now: one filtered out between the two is not selected, one selected before the filter stays
x = made(); x.s.click("a", { toggle: true }); x.order = ["b", "c", "e", "f"]; x.s.click("b", { toggle: true }); x.s.click("f", { range: true });
out.filteredRange = x.s.ids();
x = made(); x.s.all(["b", "c"]); out.all = x.s.ids(); x.s.all(["e"]); out.allAdds = x.s.ids(); x.s.none(); out.none = { ids: x.s.ids(), size: x.s.size };
x = made(); x.s.all(["a", "c", "e"]); x.s.keep(["a", "b", "e"]); out.kept = { ids: x.s.ids(), has: [x.s.has("a"), x.s.has("c")] };
x = made(); x.s.toggle("c"); x.s.toggle("e"); x.s.toggle("c"); out.toggle = x.s.ids();
// changed: once per change, never for a call that changes nothing
x = made(); x.s.click("a"); x.s.click("a"); x.s.click("c", { range: true }); x.s.all(["a"]); x.s.keep(["a", "b", "c"]); x.s.none(); x.s.none();
out.said = x.said;
// arrows: from the current one, at the ends held; extending keeps the anchor
x = made(); out.moveFirst = x.s.move(1); x.s.click("c"); out.moved = [x.s.move(1), x.s.ids()];
out.extended = [x.s.move(1, { extend: true }), x.s.ids(), x.s.anchor];
out.back = [x.s.move(-3, { extend: true }), x.s.ids()];
x.s.click("f"); out.atEnd = [x.s.move(1), x.s.ids()];
out.empty = made([]).s.move(1);
// a range after all(): with no anchor it adds the one clicked; with one, the range keeps what all() selected
x = made(); x.s.all(["e", "f"]); x.s.click("b", { range: true }); out.rangeAfterAll = { ids: x.s.ids(), anchor: x.s.anchor };
x = made(); x.s.click("a"); x.s.all(["e", "f"]); x.s.click("c", { range: true }); out.rangeKeepsAll = x.s.ids();
x = made(); x.s.click("b"); x.s.all(["e", "f"]); x.s.keep(["a", "c", "d", "e", "f"]); x.s.click("d", { range: true }); out.rangeAnchorGone = { ids: x.s.ids(), anchor: x.s.anchor };
// ids() in the list's order, then those not listed now
x = made(); x.s.all(["e", "a", "c"]); x.order = ["c", "b", "a"]; out.order = x.s.ids();
console.log(JSON.stringify(out));
