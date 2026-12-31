// A study's code in the sandbox as the page has it (web/sandbox/realm.js), made-up studies standing for what one may
// do: it comes in, is asked and answers, and leaves; it fails, never comes in, never answers, never stops sending or
// never yields, each of which stops it alone, the page going on, until it is started again; and no other window
// reaches it.
//   node web-tests/sandbox_realm_driver.mjs
// How it works: a page of the site's with nothing on it calls the realm's own functions, since no study runs in the
// sandbox yet; each study is a module's text handed over in place of a file of the site's. Its deadlines pass by the
// device's clock, which a study's worker does not follow. The study says what it finds as an error of its own, which
// the realm tells.
import fs from "node:fs";
import { act, check, look, newTab, testWorld, timePasses, until } from "./world.mjs";

// the page's own frame for a study, as its HTML holds it
const FRAME = fs.readFileSync(new URL("../web/index.html", import.meta.url), "utf8").match(/<template id="study-frame">[^]*?<\/template>/)[0];
const w = await testWorld({ serves: { "/panel.html": { type: "text/html", body: "<p>made up</p>" }, "/realm": { type: "text/html", body: `<!doctype html><meta charset=utf-8><title>realm</title><body><button>press</button>${FRAME}` } } });
const page = await w.device().dated().opensTabs().visits("/realm", { until: "none" });
await look(page, async () => {
  const { studyFiles, studyRealm } = await import("/web/sandbox/realm.js"), files = await studyFiles("/web/sandbox/inside/link.js", { tasks: { module: "/web/sandbox/inside/link.js", markup: "/panel.html" } });
  // a study of this text, its parts in these places: {realm, states, said, manifest}
  window.made = (name, text, roles = ["runtime"]) => {
    const m = window[name] = { states: [], said: [], manifest: { broken: true }, patches: [] };
    m.realm = studyRealm({ files: { ...files, files: { ...files.files, "made/up.js": text }, study: "made/up.js", panels: { tasks: { ...files.panels.tasks, study: "made/up.js" } } }, manifest: m.manifest,
      begins: (role) => (role === "runtime" ? {} : { look: { root: {}, css: "", algorithm: null }, keys: { declared: [], acting: [] } }),
      places: Object.fromEntries(roles.map((role) => [role, document.body])), said: (what) => m.said.push(what), takes: { "draw.patch": (p) => m.patches.push(p), size() {}, controls() {} },
      changed: (state, why) => m.states.push(why ? `${state}: ${why}` : state) });
  };
  window.pressed = 0; document.querySelector("button").onclick = () => { window.pressed++; };
});
const starts = (name, text, roles) => act(page, ([name, text, roles]) => window.made(name, text, roles), [name, text, roles]);
const now = (name) => look(page, (name) => ({ ...window[name].realm.now, states: window[name].states, said: window[name].said.map((s) => s.split("\n")[0]), patches: window[name].patches }), name);
const turns = async (name, state) => { await until(page, ([name, state]) => window[name].states.at(-1)?.startsWith(state), [name, state]); return now(name); };
const asked = (name, id) => act(page, ([name, id]) => window[name].realm.ask("runtime", "menu.at", { id, to: { x: 1, y: 2 } }).then((p) => p.items[0].note, (e) => `no: ${e.message}`), [name, id]);
const frames = () => look(page, () => document.querySelectorAll("iframe").length);
const presses = async (what) => { const was = await look(page, () => window.pressed); await page.click("button"); check(await look(page, () => window.pressed) === was + 1, `${what}: the page still answers a press`); };

const SAYS = "const say = (what) => void Promise.reject(new Error(what)); const patch = (id) => ({ layer: 'model', replace: [], remove: [id] }), answer = (id) => ({ items: [{ note: id }] });";
const ANSWERS = "shell.answers('menu.at', ({ id }) => answer(id));";

// said as it is mounted, before it fails to end that
const HERE = "shell.tell('draw.patch', { image: 1, ...patch('here') });";

// ---- one that does as it should
await starts("good", `${SAYS} export const mount = (shell) => { ${ANSWERS} shell.tell("draw.patch", { image: 1, ...patch("sent") }); shell.tell("nope", {}); shell.tell("draw.patch", { layer: 1 });
  shell.signal.addEventListener("abort", () => say("told to leave")); say(shell.role + " in " + (typeof document === "undefined" ? "a worker" : "a frame")); };`, ["runtime", "tasks"]);
let it = await turns("good", "ready");
check(it.said.includes("Error: runtime in a worker") && it.said.includes("Error: tasks in a frame"), "a study's logic runs in a worker, its panel in a frame", it);
check(it.patches.length === 2 && it.dropped === 4, "what it sends that is no message is counted and dropped, the rest taken", it);
check(await asked("good", "a") === "a", "what it is asked it answers");
check(await look(page, () => [...document.querySelectorAll("iframe")].filter((f) => f.checkVisibility()).length) === 1, "its panel alone shows");
await act(page, () => window.good.realm.leave());
check(await frames() === 0 && (await now("good")).state === "left" && await asked("good", "a") === "no: left", "leaving, its frames go and it is asked nothing");

// ---- each way one stops; mended, it comes back
const BROKEN = {
  throws: { text: `${SAYS} export const mount = (shell) => { if (shell.manifest.broken) throw new Error("it broke"); ${ANSWERS} };`, why: "stopped: failed" },
  "is no module": { text: `export const mount = ;`, why: "stopped: failed", stays: true },
  floods: { text: `${SAYS} export const mount = (shell) => { ${ANSWERS} if (shell.manifest.broken) for (let i = 0; i < 5000; i++) shell.tell("draw.patch", { image: 1, ...patch("x") }); };`, why: "stopped: flood" },
  "never comes in": { text: `${SAYS} export const mount = async (shell) => { ${ANSWERS} ${HERE} if (shell.manifest.broken) await new Promise(() => {}); };`, passes: 11000, why: "stopped: no answer to start" },
  "loops as it comes in": { text: `${SAYS} export const mount = (shell) => { ${ANSWERS} ${HERE} if (shell.manifest.broken) for (;;); };`, passes: 11000, why: "stopped: no answer to start" },
  "never answers": { text: `${SAYS} export const mount = (shell) => { shell.answers("menu.at", ({ id }) => (shell.manifest.broken ? new Promise(() => {}) : answer(id))); };`, asks: true, why: "stopped: no answer to menu.at" },
  "loops when asked": { text: `${SAYS} export const mount = (shell) => { shell.answers("menu.at", ({ id }) => { while (shell.manifest.broken); return answer(id); }); };`, asks: true, why: "stopped: no answer to menu.at" },
};
for (const [what, { text, passes, asks, why, stays }] of Object.entries(BROKEN)) {
  await starts("broken", text);
  let answer = null;
  if (asks) {
    await turns("broken", "ready");
    answer = asked("broken", "a");
    await presses(what);
    await timePasses(page, 2500, { cutting: true });
  } else if (passes) {
    await until(page, () => window.broken.patches.length > 0);
    await presses(what);
    await timePasses(page, passes, { cutting: true });
  }
  it = await turns("broken", "stopped");
  check(it.states.at(-1) === why && await frames() === 0, `a study that ${what} is stopped, and its frame gone`, it);
  if (asks) check(await answer === "no: late", `${what}: what it was asked ends unanswered`, await answer);
  await presses(what);
  if (!stays) {
    await act(page, () => { window.broken.manifest.broken = false; window.broken.realm.restart(); });
    await turns("broken", "ready");
    check(await asked("broken", "b") === "b", `${what}: started again, it answers`);
  }
  await act(page, () => window.broken.realm.leave());
}

// ---- it keeps nothing: what it could store is gone as it starts again (WebKit lets a worker of the sandbox open a cache)
await starts("keeper", `${SAYS} export const mount = async () => { let had = 0; try { had = (await caches.keys()).length; await (await caches.open("acme")).put("https://acme.example/", new Response("x")); } catch { /* refused */ } say("had " + had); };`);
await turns("keeper", "ready");
await until(page, () => window.keeper.said.length === 1);
await act(page, () => window.keeper.realm.restart());
await until(page, () => window.keeper.said.length === 2);
it = await now("keeper");
check(it.said.every((s) => s === "Error: had 0"), "a study started again finds nothing it stored", it.said);
await act(page, () => window.keeper.realm.leave());

// ---- no other window reaches a study, and it reaches no other
await starts("alone", `${SAYS} addEventListener("message", (e) => say("heard " + e.data)); export const mount = (shell) => { ${ANSWERS} };`, ["tasks"]);
await act(page, () => new Promise((ok) => {
  // a window beside the study's, begun before it, whose word reaches the study's frame first and again after
  const beside = document.createElement("iframe");
  beside.srcdoc = `<script>const evil = () => { const to = parent.document.querySelector("iframe[sandbox]")?.contentWindow[0]; const { port1, port2 } = new MessageChannel();
    port1.onmessage = (e) => parent.evils.push(e.data); to?.postMessage({ link: "", files: {}, entry: "x" }, "*", [port2]); to?.postMessage("evil", "*"); }; parent.evils = []; const again = () => { evil(); if (parent.alone.states.at(-1) === "starting") requestAnimationFrame(again); else { evil(); parent.told(); } }; again();</` + "script>";
  window.told = ok; document.body.append(beside);
}));
await turns("alone", "ready");
await act(page, () => document.querySelector("iframe[sandbox]").contentWindow[0].postMessage("late", "*"));
check(await act(page, () => window.alone.realm.ask("tasks", "menu.at", { id: "a", to: { x: 1, y: 2 } }).then((p) => p.items[0].note)) === "a", "a study another window spoke to first comes in by the shell's word alone");
it = await now("alone");
check(!it.said.length && await look(page, () => window.evils.length) === 0, "it hears no window, and answers none", it);
await act(page, () => window.alone.realm.leave());
check(await act(page, async () => {
  const inside = document.createElement("iframe"); inside.src = "/realm";
  await new Promise((ok) => { inside.onload = ok; document.body.append(inside); });
  const states = await inside.contentWindow.eval(`(async () => { const { studyRealm } = await import("/web/sandbox/realm.js"); const states = [];
    studyRealm({ files: {}, manifest: {}, places: { tasks: document.body }, changed: (s, why) => states.push(s + (why ? ": " + why : "")) }); return states.join(", ") + ", " + document.querySelectorAll("iframe").length; })()`);
  inside.remove();
  return states;
}) === "starting, stopped: inside another page, 0", "in a page shown inside another no study starts");
const opened = await newTab(page, () => act(page, () => { window.open("/realm"); }));
check(await look(opened, async () => {
  const { studyRealm } = await import("/web/sandbox/realm.js"), had = !!window.opener;
  studyRealm({ files: {}, manifest: {}, places: {} });
  return had && window.opener === null;
}), "the window that opened the page is let go of before a study starts, which could speak to it");
await w.end();
