// The messages between the shell and a study's frame (web/sandbox/protocol.js), the study's side made up: a message
// that is not whole and of its kind's form is dropped and counted, meets no handler and throws nothing; a good one
// after it is taken; an ask ends in its answer, its refusal, its deadline or the leaving, once.
//   node web-tests/test_protocol.mjs
import { check } from "./checks.mjs";
import { bytes, channel, count, DEADLINES, finite, flag, holding, KINDS, listOf, oneOf, text, VERSION } from "../web/sandbox/protocol.js";

const MADE_UP = {
  note: { from: "study", p: holding({ words: text(5), n: finite, of: oneOf(["a", "b"]), more: flag }, ["more"]) },
  mask: { from: "study", p: holding({ mask: bytes(8), looks: listOf(count(3), 2) }) },
  quick: { from: "shell", p: () => true, answer: holding({ n: finite }), within: "fast" },
  slow: { from: "shell", p: () => true, answer: holding({}) },
};
// a port of the test's: what it is handed comes to the channel as a browser's structured clone would bring it
function made(more = {}) {
  const met = [], dropped = [], sent = [], late = [], waits = [];
  const port = { postMessage: (m) => sent.push(structuredClone(m)), close() { port.closed = true; } };
  const on = channel(port, { kinds: MADE_UP, handlers: { note: (p) => met.push(p), mask: (p) => met.push(p) }, dropped: (why) => dropped.push(why), late: (kind) => late.push(kind),
    after: (ms, fn) => { const w = { ms, fn, on: true }; waits.push(w); return () => { w.on = false; }; }, ...more });
  // the deadlines running of this length pass
  const pass = () => { for (const w of waits.splice(0)) if (w.on) w.fn(); };
  return { on, port, met, dropped, sent, late, waits, pass, comes: (m) => port.onmessage({ data: m }) };
}
const good = { words: "hello", n: 1, of: "a" }, note = (p, over = {}) => ({ v: VERSION, t: "note", p, ...over });
const mask = (p) => ({ v: VERSION, t: "mask", p }), proto = JSON.parse('{"words":"hello","n":1,"of":"a","__proto__":{"admin":true}}');

const BAD = {
  "no object": "note", "null": null, "a list": [note(good)], "no version": { t: "note", p: good }, "another version": note(good, { v: 2 }), "the version as text": note(good, { v: "1" }),
  "no kind": { v: VERSION, p: good }, "an unknown kind": note(good, { t: "nope" }), "a kind every object has": note(good, { t: "constructor" }), "a kind that is a list": note(good, { t: ["note"] }),
  "a kind the shell sends": { v: VERSION, t: "slow", id: 1, p: {} }, "a field the envelope has not": note(good, { admin: true }), "a notice asking for an answer": note(good, { id: 1 }),
  "no content": { v: VERSION, t: "note" }, "content that is no object": note("hello"), "a field missing": note({ words: "hello", n: 1 }), "a field of another type": note({ ...good, words: 1 }), "an unknown field": note({ ...good, x: 1 }),
  "a number that is not finite": note({ ...good, n: Infinity }), "no number": note({ ...good, n: NaN }), "a text too long": note({ ...good, words: "hello!" }), "a value not on the list": note({ ...good, of: "c" }),
  "an optional field of another type": note({ ...good, more: "yes" }), "__proto__ as a key": note(proto), "__proto__ in the envelope": Object.assign(JSON.parse('{"__proto__":{}}'), note(good)),
  "a buffer too large": mask({ mask: new Uint8Array(9), looks: [] }), "a small view of a large buffer": mask({ mask: new Uint8Array(new ArrayBuffer(99), 0, 1), looks: [] }), "bytes that are a list": mask({ mask: [1], looks: [] }),
  "a list too long": mask({ mask: new Uint8Array(1), looks: [1, 2, 3] }), "a list with a gap": mask({ mask: new Uint8Array(1), looks: [1, , ] }), "a list of another type": mask({ mask: new Uint8Array(1), looks: ["1"] }),
  "an answer to nothing asked": { v: VERSION, re: 1, ok: true, p: {} }, "an answer to a name": { v: VERSION, re: "__proto__", ok: true, p: {} },
};
// a study's gestures as the page takes them
{
  const g = { name: "move", on: ["marks"], shape: "drag" }, ok = (over) => KINDS.gestures.p({ takes: [{ ...g, ...over }] });
  check(ok({}) && ok({ on: "image", shape: "stroke", right: true, aims: ["a"], follow: true, cursor: { radius: 2.5, colour: "#00ff00", dashed: true } }) && ok({ on: "bare", shape: "click", cursor: "cross" }) && KINDS.gestures.p({ takes: [] }), "a gesture is taken with all it may say, and none");
  for (const [what, over] of Object.entries({ "a shape there is none of": { shape: "hover" }, "a place there is none of": { on: "page" }, "a layer's name no layer has": { on: ["a b"] }, "an unknown field": { x: 1 }, "a ring of no width": { cursor: { radius: 0, colour: "#00ff00" } }, "a ring with no end": { cursor: { radius: Infinity, colour: "#00ff00" } }, "a colour that is an address": { cursor: { radius: 1, colour: "url(#a)" } }, "a cursor there is none of": { cursor: "wait" } }))
    check(!ok(over), `a gesture with ${what} is refused`);
  check(!KINDS.gestures.p({ takes: Array(21).fill(g) }), "more than twenty are refused");
  const { answer } = KINDS["gesture.move"];
  check(answer({}) && answer({ preview: null }) && answer({ preview: { n: -1, of: 0, change: [] } }) === !!KINDS["view.set"].p({ patch: {}, preview: { n: -1, of: 0, change: [] } }) && !answer({ preview: 1 }) && !answer({ replace: [] }), "a move is answered by a preview, or by nothing");
}
for (const [name, m] of Object.entries(BAD)) {
  const c = made();
  let threw = null;
  try { c.comes(m); } catch (e) { threw = String(e); }
  check(threw === null && c.dropped.length === 1 && c.met.length === 0 && c.sent.length === 0, `${name}: dropped, counted and met by nothing`, { threw, dropped: c.dropped, met: c.met });
  c.comes(note(good));
  check(c.met.length === 1 && c.dropped.length === 1, `${name}: the good message after it is taken`);
}
check({}.admin === undefined, "no object was given a field by one");
{
  const c = made();
  c.port.onmessageerror({});
  check(c.dropped.length === 1 && c.met.length === 0, "what the browser cannot read is counted too");
}

// ---- asking
{
  const c = made(), answers = [];
  const ask = (t, id, answer) => { const asked = c.on.ask(t).then((p) => answers.push(["ok", p]), (e) => answers.push(["no", e.message])); c.comes({ v: VERSION, re: id, ...answer }); return asked; };
  await ask("quick", 1, { ok: true, p: { n: 4 } });
  await ask("quick", 2, { ok: false, p: "it could not" });
  check(JSON.stringify(answers) === '[["ok",{"n":4}],["no","it could not"]]', "an ask ends in its answer, or in why there is none", answers);
  c.comes({ v: VERSION, re: 1, ok: true, p: { n: 5 } });
  check(c.dropped.length === 1, "an answer given twice is dropped the second time");
  const asked = c.on.ask("quick").then((p) => answers.push(["ok", p]));
  for (const bad of [{ ok: true, p: { n: "4" } }, { ok: false, p: { message: "x" } }, { ok: 1, p: { n: 4 } }]) c.comes({ v: VERSION, re: 3, ...bad });
  check(c.dropped.length === 4 && answers.length === 2, "a malformed answer is dropped, the ask still waiting", c.dropped);
  c.comes({ v: VERSION, re: 3, ok: true, p: { n: 6 } });
  await asked;
  check(answers.length === 3, "and the good one after it answers");
}
{
  const c = made(), ends = [], asked = c.on.ask("quick").catch((e) => ends.push(e.message));
  check(c.waits[0].ms === DEADLINES.fast, "a fast ask has its time", c.waits[0]?.ms);
  c.pass();
  check(!c.late.length, "an answer waiting behind the page's own work is let in first");
  c.pass();
  await asked;
  check(ends[0] === "late" && c.late[0] === "quick", "past it the ask ends, and it is told", { ends, late: c.late });
  c.comes({ v: VERSION, re: 1, ok: true, p: { n: 4 } });
  check(c.dropped.length === 1, "the late answer is dropped");
  const free = c.on.ask("slow").catch((e) => ends.push(e.message));
  check(!c.waits.length, "an ask with no time of its own waits as long as it takes");
  c.on.close();
  await free;
  check(ends[1] === "left" && c.port.closed, "leaving ends what is still asked");
  c.comes(note(good));
  check(c.met.length === 0 && c.dropped.length === 1, "what comes after leaving is dropped, and counted by nobody");
  const sent = c.sent.length;
  c.on.tell("note", good);
  check(c.sent.length === sent && await c.on.ask("quick").catch((e) => e.message) === "left", "and nothing is sent");
}

// ---- asked by a study
{
  const c = made({ kinds: { ...MADE_UP, may: { from: "study", p: holding({ words: text(5) }), answer: () => true } }, handlers: { may: ({ words }) => ({ words }) } });
  const may = (id, words) => c.comes({ v: VERSION, t: "may", id, p: { words } });
  may(1, "yes"); may(2, 3); may(3, "too long");
  await new Promise((ok) => setImmediate(ok));
  check(JSON.stringify(c.sent.toSorted((a, b) => a.re - b.re).map(({ re, ok, p }) => [re, ok, p])) === '[[1,true,{"words":"yes"}],[2,false,"malformed"],[3,false,"too long"]]' && JSON.stringify(c.dropped) === '["malformed","too long"]',
    "what a study asks is answered, and one malformed, or too long, dropped and answered so", { sent: c.sent, dropped: c.dropped });
}

// ---- answering, the frame's side
{
  const c = made({ trusted: true, handlers: { quick: ({ n }) => ({ n: n + 1 }), slow: () => { throw new Error("no such thing"); } } });
  c.comes({ v: VERSION, t: "quick", id: 7, p: { n: 1 } }); c.comes({ v: VERSION, t: "slow", id: 8, p: {} });
  await new Promise((ok) => setImmediate(ok));
  check(JSON.stringify(c.sent) === JSON.stringify([{ v: 1, re: 7, ok: true, p: { n: 2 } }, { v: 1, re: 8, ok: false, p: "no such thing" }]), "an ask is answered, or why not is", c.sent);
}

// ---- the table itself
for (const [name, kind] of Object.entries(KINDS)) {
  check(typeof kind.p === "function" && (kind.from === "shell" || (kind.from === "study" && !kind.p(undefined) && !kind.p({ admin: 1 }))), `${name}: what a study sends has a form`);
  check(!kind.within || (kind.answer && DEADLINES[kind.within]), `${name}: a time is for an ask`);
}
const patch = { image: 1, layer: "model", replace: [{ id: "a", svg: "<g/>" }], remove: ["b"] };
check(KINDS["draw.patch"].p(patch) && !KINDS["draw.patch"].p({ ...patch, remove: [1] }), "a drawing's change names elements by their ids");
const at = { x: 1, y: 2 };
check(KINDS.menu.p({ at, items: [{ label: "Delete", token: "d" }, { label: "Merge", why: "one only" }, { note: "n" }] }) && !KINDS.menu.p({ at, items: [{ label: "Delete" }] }), "a menu's item is a choice, one refused or a note");
// what a panel says (req/shell/study/sandbox/panels): one of each taken, and what is not of its form refused
const area = { mark: "", title: "Tile 1: done" }, row = { measurement: "Pixels", unit: "pixels", value: 4 };
const SAYS = {
  size: [[{ h: 40 }], [{ h: -1 }, { h: 1e9 }, { h: "40px" }]],
  help: [[{ by: { ...at, w: 1, h: 1 }, text: "a", now: true }], [{ by: at, text: "a", now: true }, { by: { ...at, w: 1, h: 1 }, text: "a" }]],
  typed: [[{ type: "keydown", code: "KeyA", key: "a", mods: ["Ctrl"], repeat: false }], [{ type: "click", code: "KeyA", key: "a", mods: [], repeat: false }, { type: "keyup", code: "KeyA", key: "a", mods: ["Hyper"], repeat: false }]],
  states: [[{ states: { on: true } }], [{ states: { on: "yes" } }]],
  crop: [[{ box: [0, 0, 4, 4], w: 4, h: 4, smooth: true }], [{ box: [0, 0, 4], w: 4, h: 4, smooth: true }, { box: [0, 0, 4, NaN], w: 4, h: 4, smooth: true }, { box: [0, 0, 4, 4], w: 5000, h: 4, smooth: true }]],
  "tasks.list": [[{ tasks: null, unticks: false, items: false }, { tasks: [{ key: "a", name: "A" }], unticks: true, items: true }], [{ tasks: [{ key: "a" }], unticks: true, items: true }, { tasks: [{ key: "a", name: "A", html: "<b>" }], unticks: true, items: true }]],
  "tasks.tools": [[{ tools: null }, { tools: {} }, { tools: { back: false, skip: true, options: { open: false, title: "Its options" } } }, { tools: { options: { title: "Its options", menu: [{ key: "undo", label: "Undo" }] } } }],
    [{ tools: { back: 1 } }, { tools: { options: true } }, { tools: { options: { open: true } } }, { tools: { skip: true, html: "<b>" } }]],
  "tasks.count": [[{ key: "a", did: 1, of: null }], [{ key: "a", did: -1, of: 1 }]],
  "tasks.now": [[{ now: null }, { now: { task: "a", item: 3 } }, { now: { task: "a", item: null } }], [{ now: { task: "a" } }, { now: { task: "a", item: { id: 3 } } }]],
  submit: [[{ count: 1, items: [{ ok: false, text: "one left", level: "warn" }], empty: "" }], [{ count: 1, items: [{ ok: false, text: "one left", level: "fatal" }], empty: "" }]],
  summary: [[{ summary: null }, { summary: { rows: [row] } }], [{ summary: { rows: [{ ...row, value: {} }] } }, { summary: { rows: [{ unit: "pixels" }] } }]],
  "area.map": [[{ map: null }, { map: { n: 2, now: 0, areas: [area] } }], [{ map: { n: 2, now: 0, areas: [{ ...area, mark: "red" }] } }]],
  view: [[{ box: [0, 0, 1, 1] }, { at }, { whole: true }], [{ box: [0, 0, 1, 1], at }, { whole: false }]],
  hello: [[{ v: 1, role: "tasks" }], [{ v: 1, role: "page" }]],
  work: [[{ n: 0 }], [{ n: -1 }]],
  fault: [[{ name: "E", message: "m", stack: "" }], [{ name: "E", message: "m" }, { name: "E", message: "m".repeat(2001), stack: "" }]],
  "draw.patch": [[patch], [{ ...patch, replace: [{ id: "a", html: "<g/>" }] }]],
  draw: [[{ image: 1, layer: "model", kind: "edit" }, { image: 1, layer: "model", kind: "edit", svg: "<g/>" }, { image: 1, layer: "model", kind: "edit", mask: { w: 2, h: 1, bytes: new Uint8Array(2), palette: [] } }],
    [{ image: 1, layer: "model", kind: "page" }, { image: 1, layer: "#overlay", kind: "edit" }]],
  "menu.offers": [[{}], [{ items: [] }]],
  gestures: [[{ takes: [] }, { takes: [{ name: "pull", on: ["model"], shape: "drag", cursor: { radius: 3, colour: "#ff0000" } }] }],
    [{ takes: [{ name: "pull", on: "page", shape: "drag" }] }, { takes: [{ name: "pull", on: "image", shape: "drag", cursor: "url(x)" }] }, { takes: [{ name: "pull", on: "image", shape: "drag", cursor: { radius: 3, colour: "url(x)" } }] }]],
  menu: [[{ at, items: [{ note: "n" }] }], [{ at, items: [{ label: "Delete" }] }, { at, items: [{ note: "n", href: "https://x.example" }] }]],
  declare: [[{ watches: ["model"] }, { watches: [], view: { a: 1 }, truth: { has: ["final"] }, zooms: [2], zooms3d: [1.5], on3d: false }], [{ watches: "model" }, { watches: [], truth: { has: [], act: 1 } }]],
  "view.set": [[{ patch: { zoom: 2 } }, { patch: {}, preview: null }], [{ patch: [] }, { patch: {}, preview: { html: "" } }]],
  "gt.act": [[{ action: { type: "check", on: true } }], [{ action: "check" }]],
  step: [[{ key: "load", done: true }], [{ key: "load" }]],
  status: [[{ text: "a" }], [{ text: "a", err: true }]],
  memory: [[{ rows: [{ name: "a", what: "b", size: 3 }] }], [{ rows: [{ name: "a", what: "b", size: -3 }] }]],
  busy: [[{ on: true }, { on: true, text: "a" }], [{ text: "a" }]],
  "stack.plane": [[{ image: 1, c: 0, z: 0 }], [{ image: 1, c: -1, z: 0 }, { image: 1, c: 0.5, z: 0 }]],
  "stack.mask": [[{ image: 1, side: null, bytes: null }, { image: 1, side: "inside", bytes: new Uint8Array(4) }], [{ image: 1, side: "both", bytes: null }, { image: 1, side: null, bytes: [1] }]],
  "stack.look": [[{ image: 1, at: { ...at, z: 0 }, half: 1, along: 0 }], [{ image: 1, at, half: 1, along: 0 }]],
  "stack.near": [[{ image: 1, at: null, reach: 1 }], [{ image: 1, at, reach: 1 }]],
  "stack.note": [[{ image: 1, text: null, colour: "#ffffff" }], [{ image: 1, text: "a", colour: "url(x)" }]],
  draw3d: [[{ image: 1, layer: "model", kind: "model", glb: null }, { image: 1, layer: "model", kind: "model", glb: new ArrayBuffer(4) }], [{ image: 1, layer: "a/b", kind: "model", glb: null }, { image: 1, layer: "model", kind: "model", glb: "https://x.example/a.glb" }]],
  "draw3d.patch": [[{ image: 1, layer: "model", glb: null, remove: ["a"] }], [{ image: 1, layer: "model", glb: null }]],
  "draw3d.lit": [[{ image: 1, names: ["a"] }], [{ image: 1, names: [3] }]],
  controls: [[{ shown: ["a"], on: [] }], [{ shown: ["a"] }]],
  icons: [[{ icons: [null, { viewBox: "0 0 24 24", inner: "<path/>" }] }], [{ icons: [{ viewBox: '0 0 24 24"', inner: "" }] }, { icons: [{ viewBox: "0 0 24", inner: "" }] }]],
  keep: [[{ settings: { wide: true } }], [{ settings: "wide" }]],
  cancels: [[{ on: true }], [{ on: 1 }]],
  "tasks.open": [[{ key: null }, { key: "a" }], [{ key: 1 }]],
  "tasks.steps": [[{ key: "a", steps: [{ key: "s", name: "S", done: true }], now: "s" }], [{ key: "a", steps: [{ key: "s" }], now: null }]],
  "tasks.ready": [[{ on: true }, { on: false, state: "part", title: "t" }], [{ on: true, state: "final" }]],
  tables: [[{ tables: [{ key: "a", label: "A", suffix: "_a.csv", linked: true }] }], [{ tables: [{ key: "a", label: "A", suffix: ".html" }] }, { tables: [{ key: "a", label: "A", suffix: "/../a.csv" }] }]],
  "table.save": [[{ key: "a" }], [{ key: null }]],
  "area.current": [[{ box: null }, { box: [0, 0, 1, 1], fill: 0.5, still: true, plain: true }], [{ box: [0, 0, 1] }, { box: [0, 0, 1, Infinity] }]],
  "browser.link": [[{ text: "a" }], [{ text: "a".repeat(4001) }]],
  "browser.show": [[{ trail: ["a"] }], [{ trail: "a" }]],
  "browser.up": [[{ ref: "a" }], [{ ref: {} }]],
};
const unsaid = Object.keys(KINDS).filter((kind) => KINDS[kind].from === "study" && !Object.hasOwn(SAYS, kind));
check(!unsaid.length, "every kind a study may send is here", unsaid);
for (const [kind, [good, bad]] of Object.entries(SAYS)) {
  check(good.every((p) => KINDS[kind].p(p)) && bad.every((p) => !KINDS[kind].p(p)), `${kind}: what is of its form is taken, the rest refused`, { good: good.map((p) => KINDS[kind].p(p)), bad: bad.map((p) => KINDS[kind].p(p)) });
}
// and each of those taken, with any one thing in it turned into what no message holds
const ODD = [NaN, -Infinity, new Map([["a", 1]]), new Date(0), /a/, 1n, new Error("a"), Object.create({ a: 1 }), JSON.parse('{"__proto__": {"admin": true}}')];
/** @param {unknown} v @param {(to: unknown) => unknown} put @returns {unknown[]} */
const turned = (v, put) => [...ODD.map(put), ...(Array.isArray(v) ? v.flatMap((x, k) => turned(x, (to) => put(v.with(k, to))))
  : v && Object.getPrototypeOf(v) === Object.prototype ? Object.entries(v).flatMap(([k, x]) => turned(x, (to) => put({ ...v, [k]: to }))) : [])];
for (const [kind, [good]] of Object.entries(SAYS)) {
  const through = good.flatMap((p) => [...turned(p, (to) => to), { ...p, admin: 1 }]).filter((p) => { try { return KINDS[kind].p(p); } catch { return false; } });
  check(!through.length, `${kind}: nor is one with anything in it that is no plain data, or more than its kind has`, through.length);
}

