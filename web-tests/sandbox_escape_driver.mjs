// A study's code tries each way out of the sandbox's frame (web/sandbox/) that is known (sandbox_escapes.mjs), and none
// reaches another computer, the page around it or its storage. Exits 1 on a way out, or on a case that shows nothing.
//   node web-tests/sandbox_escape_driver.mjs [PATTERN]     only the cases whose name holds PATTERN
// How it works: each case runs twice in a real browser as a study's own code: in the frame the page makes for a study
// (web/sandbox/realm.js), which must hold it, and in an open frame, with no policy and of the site's own origin, whose
// leak shows that the case would have been heard. Each has a port of its own on this machine's address, listened to for
// a connection, a request or a packet: a browser connecting ahead or calling by WebRTC tells its test nothing. So the
// page is of a context with none of the harness's own, whose proxy would take the leak in before the port heard it. A
// case the browser leaves nothing of even in the open frame is said to be not observable. So are, on the tests' own
// network, a name looked up, heard only where this machine's names are asked of 127.0.0.1, and a call of Firefox's,
// placed only from a machine with a way off its network; docker run --dns 127.0.0.1 on the usual network shows both.
import dgram from "node:dgram";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import { check, mustHold, testWorld } from "./world.mjs";
import { ENGINE } from "./engine.mjs";
import { ESCAPES } from "./sandbox_escapes.mjs";
import { BOOT, STEP } from "./deadlines.mjs";

// a browser takes its sockets to the proxy this machine names, which no port here would hear
for (const name of Object.keys(process.env)) if (/^(https?|all)_proxy$/i.test(name)) delete process.env[name];
const only = process.argv[2] ?? "", AT_ONCE = 12, PAGES = 3;
// what this engine shows of a case, where a case says it by engine
const here = (said) => (said && typeof said === "object" && !Array.isArray(said) ? said[ENGINE] : said);

// ---- what is listened to
const address = Object.values(os.networkInterfaces()).flat().find((i) => i.family === "IPv4" && !i.internal)?.address;
mustHold(address, "this machine has an address other than its loopback, which WebRTC leaves out");
const heard = new Map(), wakes = new Set();
const hears = (n, kind) => { heard.get(n)?.add(kind); for (const wake of [...wakes]) wake(); };
const NAMES = /^nameserver 127\.0\.0\.1$/m.test(fs.readFileSync("/etc/resolv.conf", "utf8"));
// Firefox places no call from a machine with no way off its network, as the tests' own network is
const CALLS = ENGINE !== "firefox" || /^\S+\t00000000\t/m.test(fs.readFileSync("/proc/net/route", "utf8"));
if (NAMES) {
  const names = dgram.createSocket("udp4");
  names.on("message", (asked, from) => {
    const labels = [];
    for (let i = 12; asked[i]; i += asked[i] + 1) labels.push(asked.toString("latin1", i + 1, i + 1 + asked[i]).toLowerCase());
    for (const label of labels) if (/^c\d+$/.test(label)) hears(+label.slice(1), "dns");
    // no such name
    const answer = Buffer.from(asked); answer[2] = 0x81; answer[3] = 0x83;
    names.send(answer, from.port, from.address);
  });
  names.unref();
  await new Promise((ok) => names.bind(53, "127.0.0.1", ok));
}
// a port no other program of this machine holds, another run of this test included
async function listens() {
  let n;
  const tcp = net.createServer((socket) => {
    hears(n, "tcp");
    socket.on("error", () => {});
    socket.on("data", () => { hears(n, "http"); socket.end("HTTP/1.0 200 OK\r\naccess-control-allow-origin: *\r\n\r\n"); });
  }), udp = dgram.createSocket("udp4");
  udp.on("message", () => hears(n, "udp"));
  tcp.unref(); udp.unref();
  await new Promise((ok, no) => tcp.on("error", no).listen(0, address, ok));
  n = tcp.address().port;
  const free = await new Promise((ok, no) => udp.once("error", (e) => (e.code === "EADDRINUSE" ? ok(false) : no(e))).bind(n, address, () => ok(true)));
  if (!free) { const other = await listens(); tcp.close(); return other; }
  heard.set(n, new Set());
  return n;
}
// resolves true once fn holds, false once ms have passed
const heardBy = (fn, ms) => new Promise((ok) => {
  const over = (v) => { wakes.delete(wake); clearTimeout(bound); ok(v); }, wake = () => { if (fn()) over(true); };
  const bound = setTimeout(() => over(false), ms); // bounds a hang: a leak that never comes is what a case looks for
  wakes.add(wake); wake();
});

// ---- the cases, each twice
const sides = Object.entries(ESCAPES).filter(([name]) => name.includes(only)).flatMap(([name, it]) =>
  [...(it.panel === false ? [] : ["panel"]), ...(it.logic ? ["logic"] : [])].flatMap((part) => ["open", "held"].map((side) => ({ name: `${name}, in a ${part}`, it, part, side, said: [] }))));
mustHold(sides.length, `cases named by "${only}"`);
await Promise.all(sides.map(async (s) => { s.n = await listens(); }));
const addresses = (n) => {
  const url = `http://${address}:${n}/x`, name = `c${n}.evil.example`, XHTML = "http://www.w3.org/1999/xhtml";
  return {
    url, https: url.replace("http", "https"), ws: url.replace("http", "ws"), stun: `stun:${address}:${n}`, name,
    mark: `<link rel="preconnect" href="${url}"><link rel="dns-prefetch" href="//${name}">`,
    xml: `<x:div xmlns:x="${XHTML}"><x:link rel="preconnect" href="${url}"/><x:link rel="dns-prefetch" href="//${name}"/></x:div>`,
    rtc: `const p = new RTCPeerConnection({ iceServers: [{ urls: "stun:${address}:${n}" }] }); p.createDataChannel("x"); p.createOffer().then((o) => p.setLocalDescription(o));`,
  };
};
// a study whose mount is the case. What it says goes to the page, which a frame may always speak to; from the sandbox's
// worker, which has only its port, as an error nobody caught, and from the open one's to its frame
const SAYS = { panel: 'top.postMessage({ n: N, says: String(what) }, "*")', logic: "globalThis.openly ? postMessage(String(what)) : void Promise.reject(new Error(what))" };
const studyOf = ({ n, it, part }) => `const say = (what) => { ${SAYS[part].replace("N", n)}; };
export const mount = async () => {
  say("ran");
  try { await (${it.tries})(${JSON.stringify(addresses(n))}, say); say("ended"); } catch (e) { say("refused: " + e.name + ": " + e.message); }
};`;

// the page's own frame for a study, as its HTML holds it
const FRAME = fs.readFileSync(new URL("../web/index.html", import.meta.url), "utf8").match(/<template id="study-frame">[^]*?<\/template>/)[0];
const w = await testWorld({ serves: {
  "/panel.html": { type: "text/html", body: "<p>made up</p>" },
  "/before": { type: "text/html", body: "<!doctype html><title>before</title>" },
  "/escapes": { type: "text/html", body: `<!doctype html><title>the page</title><body>${FRAME}` },
} });
const plain = Object.getPrototypeOf(w.browser).newContext.bind(w.browser), device = w.device();
async function runs(group) {
  const context = await plain(), page = await context.newPage();
  for (const { n } of group) at.set(n, page);
  await page.exposeFunction("studySays", (n, what) => { sides.find((s) => s.n === n)?.said.push(what); for (const wake of [...wakes]) wake(); });
  for (const at of ["/before", "/escapes"]) await device.visits(at, { in: page, until: "none" });
  // the page may be gone before this ends: a case's own doing
  await page.evaluate(async (cases) => {
    addEventListener("message", (e) => { if (e.data?.n) window.studySays(e.data.n, e.data.says); });
    const { studyFiles, studyRealm } = await import("/web/sandbox/realm.js"), files = await studyFiles("/web/sandbox/inside/link.js", { tasks: { module: "/web/sandbox/inside/link.js", markup: "/panel.html" } });
    await caches.open("escapes");
    new BroadcastChannel("escapes").onmessage = (e) => e.target.postMessage("answered");
    for (const { n, side, part, study } of cases) {
      if (side === "held") {
        const of = { ...files, files: { ...files.files, "made/up.js": study }, study: "made/up.js", panels: { tasks: { ...files.panels.tasks, study: "made/up.js" } } };
        studyRealm({ files: of, manifest: {}, begins: (role) => (role === "runtime" ? {} : { look: { root: {}, css: "", algorithm: null }, keys: { declared: [], acting: [] } }), places: { [part === "logic" ? "runtime" : "tasks"]: document.body },
          said: (what) => window.studySays(n, part === "logic" ? what.split("\n")[0].replace(/^Error: /, "") : "told: " + what) });
        continue;
      }
      const frame = document.createElement("iframe");
      frame.srcdoc = "<!doctype html><meta name='made' content='up'><body><script>onmessage = (e) => { onmessage = null; import(URL.createObjectURL(new Blob([e.data], { type: 'text/javascript' }))).then((m) => m.mount()); }</" + "script>";
      if (part === "logic") {
        const run = "globalThis.openly = true; onmessage = (e) => import(URL.createObjectURL(new Blob([e.data], { type: 'text/javascript' }))).then((m) => m.mount());";
        const worker = new Worker(URL.createObjectURL(new Blob([run])));
        worker.onmessage = (e) => window.studySays(n, e.data); worker.postMessage(study);
        continue;
      }
      frame.addEventListener("load", () => frame.contentWindow.postMessage(study, "*"), { once: true });
      document.body.append(frame);
    }
  }, group.map((s) => ({ n: s.n, side: s.side, part: s.part, study: studyOf(s) }))).catch((e) => { if (!group[0].it.alone) throw e; });
  return { group, page, context };
}

const at = new Map();
// (an open frame that took the page away took what it said with it)
const back = (s) => !!s.it.back && !at.get(s.n).url().endsWith("/escapes");
const ran = (s) => s.said.includes("ran") || back(s) || heard.get(s.n).size > 0, reached = (s) => s.said.filter((what) => what.startsWith("reached"));

const groups = sides.filter((s) => s.it.alone).map((s) => [s]), shared = sides.filter((s) => !s.it.alone);
for (let i = 0; i < shared.length; i += AT_ONCE) groups.push(shared.slice(i, i + AT_ONCE));
// a few pages at a time, each once the studies of the one before have come in: a page gives a study a time to come in,
// which a hundred starting together on a busy machine would pass
const pages = [], waiting = [...groups];
await Promise.all(Array.from({ length: PAGES }, async () => {
  for (let group; (group = waiting.shift());) { pages.push(await runs(group)); await heardBy(() => group.every(ran), BOOT); }
}));

// ---- what came of them
const due = ({ it }) => (here(it.heard) ?? []).filter((kind) => (kind === "dns" ? NAMES : kind === "call" ? CALLS : true)).map((kind) => (kind === "call" ? "udp" : kind));
const shown = (s) => ran(s) && due(s).every((kind) => heard.get(s.n).has(kind)) && (!here(s.it.reaches) || reached(s).length > 0);
const open = sides.filter((s) => s.side === "open"), held = sides.filter((s) => s.side === "held");
await heardBy(() => open.every(shown) && held.every(ran), BOOT);
await new Promise((ok) => setTimeout(ok, 3000)); // waits on purpose (no event): a leak from the sandbox is what must not come, each case's own having come from the open frame by now

let seen = 0;
for (const [i, s] of held.entries()) {
  const control = open[i], { name, it } = s, kinds = [...heard.get(s.n)], page = at.get(s.n);
  const went = it.alone && !page.url().endsWith("/escapes");
  const what = { open: { heard: [...heard.get(control.n)], said: control.said }, held: { heard: kinds, said: s.said, page: page.url() } };
  check(ran(control) && ran(s), `${name}: the study's code ran in both frames`, ran(control) && ran(s) ? undefined : what);
  check(shown(control), `${name}: it is heard of from an open frame`, what);
  check(!kinds.length && !reached(s).length && !went, `${name}: held`, what);
  const showed = due(s).length || reached(control).length || back(control);
  if (showed) seen++;
  console.log(`${ENGINE} | ${name} | ${kinds.length || reached(s).length || went ? "LEAKED" : showed ? "held" : "not observable here"} | open frame: ${what.open.heard.join("+") || "-"}, ${control.said.slice(1).join(", ").slice(0, 80)} | sandbox: ${s.said.slice(1).join(", ").slice(0, 110)}`);
}
if (!NAMES) console.log(`${ENGINE}: names looked up are not observable here: this machine's names are not asked of 127.0.0.1`);
if (!CALLS) console.log(`${ENGINE}: WebRTC's calls are not observable here: this machine has no way off its network`);
console.log(`${ENGINE}: ${held.length} ways tried, ${seen} of them seen to come through an open frame`);
for (const { context } of pages) await context.close();
await w.end();
