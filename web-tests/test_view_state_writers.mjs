// What a part of a study may write (web/study/view_writers.js, web/study/sandboxed_state.js): a key of the page's view
// state by the table of who writes each, an action where the person annotates and there is a model, neither where it is
// the shell's to say; what it may not is refused whole and said why, and what it may is taken.
//   node web-tests/test_view_state_writers.mjs
import { check } from "./checks.mjs";
import { pair } from "./state_pair.mjs";
import { sandboxedState } from "../web/study/sandboxed_state.js";
import { mayWrite, roleMayWrite } from "../web/study/view_writers.js";
import { watchedState } from "../web/study/watched_state.js";

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const truth = { start: () => ({ n: 0 }), run: (m, a) => (a.by === undefined ? { n: m.n + 1 } : { skip: "?" }), document: (m) => m, load: (d) => d };
const EACH = {
  runtime: { may: { selected: 1, hover: 2, task: "marks", area: 3, counted: 4 }, not: { tagging: true, areas: 2, mask: 5, zoom: 9 } },
  tasks: { may: { selected: 1, task: "marks", area: 3 }, not: { hover: 2, tagging: false, zoom: 2 } },
  summary: { may: { selected: 1 }, not: { hover: 2, task: "marks", area: 1, mask: 5 } },
};
for (const [role, { may, not }] of Object.entries(EACH)) {
  const p = await pair({ role, study: { ...(role === "runtime" ? { truth, viewState: { counted: null } } : {}), watches: { [role]: ["ui.selected"] } } });
  const value = (key) => ({ ...p.watched.get().ui, ...p.watched.get().study })[key];
  for (const [key, v] of Object.entries(may)) { p.given.watched.set({ [key]: v }); await p.settles(); check(value(key) === v && !p.refused.length, `the ${role} may write ${key}`, p.refused); }
  for (const [key, v] of Object.entries(not)) {
    const was = value(key), selected = value("selected");
    p.given.watched.set({ selected: "with it", [key]: v }); await p.settles();
    check(value(key) === was && value("selected") === selected && same(p.refused.splice(0), ["not the study's to change"]), `the ${role} may not write ${key}, nor what came with it`, value(key));
  }
  p.tells("view.set", { patch: { selected: 1 }, preview: { n: -1, of: 1, change: null } }); await p.settles();
  check(same(p.refused.splice(0), [role === "runtime" ? "malformed" : "not the study's to change"]) && p.watched.get().ui.preview === null, `the ${role}: a preview of nothing the page gave is refused`);
  p.given.watched.set({ nobodys: 1 }); await p.settles();
  check(same(p.refused.splice(0), ["unknown kind"]), `the ${role}: a key nobody declared is refused`);
  p.tells("view.set", { patch: { selected: new Date(0) } }); p.tells("view.set", { patch: { selected: "x".repeat(2e7) } }); await p.settles();
  check(same(p.refused.splice(0), ["malformed", "too long"]), `the ${role}: what is no plain value, or too much of one, is refused`);
}
check(mayWrite("page", "preview") && !mayWrite("summary-box", "preview") && mayWrite("summary-box", "of its own") && !roleMayWrite("tasks", "preview"), "the page's own parts are held to the same table");

// ---- what it says of itself
{
  for (const [what, study, why] of [["the shell's key as its own", { viewState: { zoom: 3 } }, "not the study's to change"], ["a key the page has not", { watches: { runtime: ["page.source"] } }, "unknown kind"]]) {
    const e = await pair({ study }).then(() => null, (e) => e);
    check(e?.message === why, `a study declaring ${what} is refused`, e?.message);
  }
}
// ---- a panel that says what it watches before the logic has
{
  const watched = watchedState({ model: () => null, page: () => ({ image: null }), declared: {} });
  const state = sandboxedState({ watched: () => watched, gt: {}, makesTruth: () => true, ask: async () => ({}), tell() {}, failed() {}, page: {} });
  const says = (role, p) => { const r = { got: null }; Promise.resolve().then(() => state.takes.declare(p, role)).then((v) => { r.got = v; }, (e) => { r.got = e.message; }); return r; };
  const later = () => new Promise((ok) => setImmediate(ok)), own = { watches: ["study.own"] };
  state.turned("starting");
  const first = says("tasks", own), again = says("tasks", own); await later();
  check(first.got === null && again.got === "not the study's to change", "it waits for the logic's word, once: saying so again is refused", [first, again]);
  says("runtime", { watches: [], view: { own: 7 } }); await later();
  check(same(first.got, { set: { "study.own": 7 } }), "and is given the state the logic gave it", first);
  state.turned("starting");
  const gone = says("tasks", own); await later();
  state.turned("starting"); await later();
  const next = says("tasks", own); await later();
  state.mounted("runtime"); await later();
  check(gone.got === "left" && !!next.got?.set, "one of a study started again meanwhile is let go of, and the next one's own word taken, once the logic is in without a word", [gone, next]);
  state.turned("starting");
  const stopped = says("summary", own); await later();
  state.turned("stopped"); await later();
  check(stopped.got === "left", "and one whose study stopped is let go of", stopped);
}
// ---- its actions
{
  let annotates = false;
  const p = await pair({ study: { truth, watches: { runtime: ["model"] } }, makesTruth: () => annotates });
  const tries = async (action) => [await p.asks("gt.act", { action }).then((r) => r.took, () => false), ...p.refused.splice(0)];
  annotates = true;
  check(same(await tries({ type: "count" }), [false, "nothing to change yet"]), "no action before there is a model");
  p.log.open({}, "s"); await p.log.ran({ algorithm: { key: "k" }, output: 1 }); p.logged("run"); await p.settles();
  annotates = false;
  check(same(await tries({ type: "count" }), [false, "not the study's to change"]), "none while the person only looks");
  annotates = true;
  check(same(await tries({ type: "count" }), [true]) && p.log.model.n === 1, "one while they annotate");
  for (const [what, action, why] of [["a run", { type: "run", output: 5 }, "not the study's to change"], ["a base", { type: "base", model: {} }, "not the study's to change"], ["one by another person", { type: "count", by: "a@b.c" }, "not the study's to change"],
    ["one of another time", { type: "count", at: "2020-01-01T00:00:00.000Z" }, "not the study's to change"], ["one with no name", { kind: "count" }, "malformed"], ["one with no plain value", { type: "count", of: new Map() }, "malformed"]]) {
    const [took, said] = await tries(action);
    check(!took && said === why && p.log.model.n === 1 && p.log.actions.length === 3, `${what} is refused`, said);
  }
  check(await p.given.gt.act({ type: "run" }) === false, "and its code is told it was not taken");
}
