// What a part of a study in the sandbox is sent of the page's state (req/shell/study/sandbox/state), both ends under Node
// (state_pair.mjs): of the keys it watches those that changed and no other, a model once and then only as what changed of
// it, and nothing of who else is on the page; and what it sees is what the page holds.
//   node web-tests/test_snapshot_by_key.mjs
import { check } from "./checks.mjs";
import { pair } from "./state_pair.mjs";

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const truth = {
  start: (output) => ({ marks: Array.from({ length: output }, (_, k) => ({ id: k, at: [k, k] })) }),
  run: (model, a) => ({ ...model, marks: model.marks.map((m) => (m.id === a.mark ? { ...m, at: a.to } : m)) }),
  document: (model) => model, load: (doc) => doc,
};
const image = { name: "a.png", source: { id: "drive-id-of-the-image" }, W: 4, H: 3, um: 0.5, umY: 0.5, Z: 1, spacing: null, info: [["secret"]], more: [], planes: new Uint8Array(12), channels: null };
const p = await pair({ study: { truth, viewState: { counted: null }, watches: { runtime: ["model", "why", "action", "ui.selected", "ui.hover", "study.counted", "page.image", "page.flat"] } } });
const snapshots = () => p.sent("study").filter((m) => m.t === "snapshot").map((m) => m.p);
const keysOf = (s) => [...Object.keys(s.set), ...Object.keys(s.models ?? {})].sort();
const seen = p.given.watched;

p.log.open({ name: "a" }, "s");
await p.log.ran({ algorithm: { key: "k" }, output: 500 });
p.logged("run"); p.watched.flush(); await p.settles();
check(seen.get().model.marks.length === 500 && seen.get().model !== p.log.model, "a run's model comes to the study", snapshots().map(keysOf));
check(!snapshots().some((s) => s.models?.model?.change), "the study made it, so it is named and not sent", snapshots().at(-1));

p.forget();
p.watched.set({ hover: 7 }); await p.settles();
check(same(snapshots().map(keysOf), [["ui.hover"]]) && seen.get().ui.hover === 7, "a hover sends the hover alone, no model", snapshots());
p.forget();
p.watched.set({ hover: 7 }); p.watched.setByShell({ zoom: 3 }); p.sets({ imageView: "alone" }); await p.settles();
check(!p.crossed.length, "what did not change, or what it does not watch, sends nothing", p.crossed);
p.watched.set({ hover: 1 }); p.watched.set({ hover: 2, selected: 5 }); p.watched.set({ hover: 3 }); await p.settles();
check(same(snapshots().map((s) => s.set), [{ "ui.selected": 5, "ui.hover": 3 }]), "several changes of one event are one message", snapshots());
p.forget();
p.sets({ image }); await p.settles();
check(same(snapshots(), [{ set: { "page.image": { name: "a.png", W: 4, H: 3, um: 0.5, umY: 0.5, Z: 1, spacing: null } } }]), "an image is its name and measures: no pixel, and not where it is kept", snapshots());

// an action the study asks for
{
  const heard = [];
  p.given.gt.on((model, why, action) => heard.push([model === p.given.gt.model(), why, action?.type]));
  p.forget();
  const took = await p.given.gt.act({ type: "move", mark: 9, to: [1, 2] });
  check(took && same(seen.get().model.marks[9].at, [1, 2]), "an action's model is there once the page says it took it");
  check(same(heard, [[true, "act", "move"]]) && seen.get().why === null, "why it changed is told once", heard);
  check(p.crossed.reduce((n, { m }) => n + JSON.stringify(m).length, 0) < 1500, "all that crossed for it is smaller than the model", p.crossed.map(({ to, m }) => [to, m.t ?? "answer", JSON.stringify(m).length]));
  await p.given.gt.act({ type: "move", mark: 9, to: [1, 3] });
  check(heard.length === 2, "the same words said again are told again", heard);
}
// a preview of the study's own
{
  const model = seen.get().model, preview = { ...model, marks: model.marks.map((m) => (m.id === 9 ? { ...m, at: [5, 5] } : m)) };
  p.forget();
  seen.set({ preview, hover: 9 }); await p.settles();
  const s = p.watched.get();
  check(same(s.shown, preview) && s.shown.marks[8] === s.model.marks[8] && s.ui.hover === 9, "a preview comes to the page, the items it did not touch the model's own");
  check(JSON.stringify(p.sent("page")).length < 300, "as what it changed", p.sent("page"));
  seen.set({ preview: null }); await p.settles();
  check(p.watched.get().shown === p.log.model, "and goes");
  p.forget();
  for (let k = 0; k < 60; k++) { seen.set({ preview: { ...model, marks: model.marks.map((m) => (m.id === 9 ? { ...m, at: [k, k] } : m)) } }); await p.settles(); }
  check(p.sent("study").flatMap((m) => m.p.drop ?? []).length > 40, "the previews of a drag are let go as it goes on");
}
// what the study writes of its own, bytes among it
{
  const bytes = new Uint8Array(50).fill(3);
  seen.set({ counted: { bytes } }); await p.settles();
  check(p.watched.get().study.counted.bytes[49] === 3 && seen.get().study.counted.bytes.length === 50, "its own view state comes to the page and back");
  let threw = null;
  try { void seen.get().ui.zoom; } catch (e) { threw = e.message; }
  const deaf = await pair({ study: { truth, watches: { runtime: ["model", "why"] } } });
  let unheard = null;
  try { deaf.given.gt.on(() => {}); } catch (e) { unheard = e.message; }
  check(/action is not among/.test(unheard), "listening to the log without watching why it changed and by what action is one too", unheard);
  check(/ui\.zoom is not among/.test(threw), "reading a key it does not watch is an error in its code", threw);
}
check(!p.refused.length && !p.faults.length && !p.failed.length, "nothing was refused", [p.refused, p.faults, p.failed]);
// ---- what the shell holds past the watched state: its Model menu's toggles, and what the Summary counts
{
  let toggles = Object.freeze({ lines: true, names: true });
  const areas = [[[0, 0], [4, 0], [4, 4]]];
  const p = await pair({ role: "summary", study: { watches: { summary: ["page.toggles", "page.mask"] } }, shell: { toggles: () => toggles, mask: () => ({ areas: [...areas], damaged: [] }) } });
  const seen = () => { const { toggles, mask } = p.given.watched.get().page; return { toggles, mask }; };
  check(same(seen(), { toggles: { lines: true, names: true }, mask: { areas, damaged: [] } }), "a part begins with both as they stand", seen());
  p.forget();
  p.watched.touch(); await p.settles();
  check(!p.crossed.length, "neither is sent again while it is the same", p.crossed);
  toggles = Object.freeze({ lines: false, names: true });
  p.watched.touch(); await p.settles();
  check(same(p.sent("study").map((m) => m.p.set), [{ "page.toggles": { lines: false, names: true } }]), "a toggle turned is told alone", p.crossed);
  p.forget();
  areas.push([[5, 5], [6, 5], [6, 6]]);
  p.watched.setByShell({ mask: 1 }); await p.settles();
  check(seen().mask.areas.length === 2 && p.sent("study").length === 1, "and the mask at its next revision", p.crossed);
}
