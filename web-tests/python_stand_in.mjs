// A study's Python as a test stands it in: a script in the place of web/python_worker.js, run where that runs, in a
// worker of the sandbox with no network, so what it answers with is written into it.
import path from "node:path";

// The module of a script that says what it does with messages: posts {type: "ready", info} once it is there, takes
// {type: "open", name, bytes}, the whole image's file, and {type: "call", action, args, damaged} by its onmessage, and posts
// for each {type: "held"}, {type: "result", meta, bytes} or {type: "error", text}, with the heap and files Python holds
// where it says them. STUDY is the study's id, self an object of its own. No script: a Python that never answers.
export const pythonStandIn = (script) => script && `export function mount(shell) {
  const STUDY = shell.manifest.id, self = {}, said = [];
  let onmessage = null, heap = 0, files = 0, waits = null, file = null;
  const postMessage = (m) => {
    heap = m.heap ?? heap; files = m.files ?? files;
    if (!["ready", "held", "result", "error"].includes(m.type)) throw new Error("a stand-in says nothing of " + m.type);
    if (waits) { waits(m); waits = null; } else said.push(m);
  };
  const next = async () => {
    const m = said.shift() ?? await new Promise((ok) => { waits = ok; });
    return m.type === "error" ? { failed: { text: m.text, type: "", stack: "" } } : m;
  };
  const begun = (async () => {${script}
  })();
  const tells = async (m) => { await begun; const answer = next(); onmessage?.({ data: m }); return answer; };
  const answers = (kind, does) => shell.answers("python." + kind, async (p) => ({ ...await does(p), heap, files }));
  answers("start", () => {}); answers("packages", () => {}); answers("close", () => {});
  answers("study", async () => { const { failed, info } = await next(); return failed ? { failed } : { info: JSON.stringify(info ?? null) }; });
  answers("piece", ({ size, at, piece }) => { if (!at) file = new Uint8Array(size); file.set(piece, at); });
  answers("open", async ({ name }) => { const { failed } = await tells({ type: "open", name, bytes: file.buffer }); return failed && { failed }; });
  answers("call", async (p) => { const { failed, meta, bytes } = await tells({ type: "call", ...p }); return failed ? { failed } : { meta: JSON.stringify(meta), bytes: bytes ?? null }; });
}`;

// What a sandboxed Python cannot do, such as asking the test, the page's side of it does in these: study_python.js as it
// is, behind one that says what each call of it does. Each use of it is listed, with its reason, in
// test_sandbox_not_stood_in.py
const pageSide = (body) => ({
  "/web/study/study_python.real.js": { file: path.join(import.meta.dirname, "..", "web", "study", "study_python.js") },
  "/web/study/study_python.js": `import { studyPython as real } from "./study_python.real.js";
export function studyPython(study, heard) {
  // each thing said or asked after the one before it
  let turn = Promise.resolve();
  const then = (f) => { turn = turn.then(f).catch((e) => { if (e.name !== "AbortError") throw e; }); };
  ${body}
}`,
});
// a Python whose time at work is told once each piece of it is done, never as it goes
export const WORK_TOLD_WHEN_DONE = pageSide("return real(study, (m) => heard({ ...m, busy: { ms: m.busy.ms, since: null } }));");
// A stand-in handed, with each call of a study of these ids, what the study's own Python answers it, as args.live:
// asked(request) gives it, JSON {meta, bytes (base64)} or {error}. Those answers are worked out outside the sandbox, by
// Python on the test's machine, so a test on it is no proof that an algorithm runs in the sandbox: that is
// test_study_python_page.py's
export const livePython = (ids, asked) => (ids.length ? {
  ...pageSide(`const python = real(study, heard);
  if (!${JSON.stringify(ids)}.includes(study.id)) return python;
  let file = null;
  const gone = new AbortController();
  const base64 = (b) => { let s = ""; for (let k = 0; k < b.length; k += 32768) s += String.fromCharCode(...b.subarray(k, k + 32768)); return btoa(s); };
  return { ...python,
    open(name, bytes) { file = { name, bytes: base64(new Uint8Array(bytes)) }; then(() => python.open(name, bytes)); },
    call(action, args, echo, damaged) { const { name, bytes } = file; then(async () => {
      const live = await (await fetch("/web/live-python.json", { method: "POST", signal: gone.signal, body: JSON.stringify({ id: study.id, name, bytes, action, args, damaged }) })).json();
      python.call(action, { ...args, live }, echo, damaged);
    }); },
    close: () => then(python.close), end() { gone.abort(); python.end(); } };`),
  "/web/live-python.json": async (q) => ({ type: "application/json", body: await asked(q) }),
} : {});
