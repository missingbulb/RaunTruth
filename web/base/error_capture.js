// What an error was, whole, for the log (req/shell/report/action-log): its kind, message, stack and causes, cut to a size and
// cleared of what could name the user (an email, a key or token in an address, a long id), and a fingerprint that is the
// same each time the same code fails. install() hears the errors nothing caught in a window, a worker or a service worker.
const MSG = 1024, STACK = 4096, FRAMES = 50, CAUSES = 5, TRACE = 4096;

// what could name the user, or open their files, taken out of a text
/** @param {string} text */
export function redact(text) {
  return String(text)
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, "<email>")
    .replace(/([?&#](?:access_token|token|key|code|state|auth|sig|signature)=)[^&#\s]*/gi, "$1<hidden>")
    .replace(/\b(Bearer\s+)[\w.~+/-]+=*/g, "$1<hidden>")
    .replace(/\b[A-Za-z0-9_-]{25,}\b/g, "<id>")
    .replace(/\b[0-9a-f]{16,}\b/gi, "<hex>")
    // an address names its place, never what it asks
    .replace(/(https?:\/\/[^\s?#)]+)[?#][^\s)]*/g, "$1");
}
// a stack's frames, as many as fit; Python's traceback keeps its end, where the error is
/** @param {string} stack */
const cutStack = (stack) => {
  const lines = String(stack).split("\n");
  if (/^Traceback/.test(lines[0] || "") || /Traceback \(most recent call last\)/.test(stack)) return stack.length > TRACE ? "…" + stack.slice(-TRACE) : stack;
  return lines.slice(0, FRAMES + 1).join("\n").slice(0, STACK);
};
// a frame's place, the same from one load to the next: its file, without the site's address or the version's query, and its function
/** @param {string} frame */
const placeOf = (frame) => {
  const py = frame.match(/File "(?:[^"]*\/)?([^"/]+)", line \d+, in (\S+)/);
  if (py) return `${py[1]}:${py[2]}`;
  const m = frame.match(/(?:at\s+([^\s(]+)\s+\()?(?:[a-z-]+:\/\/[^/]+)?\/?([^\s?:()]*)[^:\s()]*:\d+:\d+\)?\s*$/) || frame.match(/^([^@]*)@(?:[a-z-]+:\/\/[^/]+)?\/?([^\s?:]*)/);
  return m ? `${(m[2] || "").split("/").pop()}:${m[1] || ""}` : "";
};
// a string's hash, short
/** @param {string} s */
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0).toString(36); };

// anything thrown, as {type, msg, stack, cause, fp}: an Error, a rejection's reason that is not one, an ErrorEvent's parts
/** @param {unknown} thrown */
export function describeError(thrown) {
  const e = /** @type {{ name?: string, message?: unknown, stack?: unknown, cause?: unknown, errors?: unknown[], type?: string }} */ (thrown ?? {});
  const isErr = thrown instanceof Error || (typeof thrown === "object" && thrown !== null && "message" in thrown);
  const type = isErr ? String(e.type && e.name === "PythonError" ? `PythonError ${e.type}` : e.name || "Error") : typeof thrown;
  const raw = isErr ? String(e.message ?? "") : (() => { try { return typeof thrown === "string" ? thrown : JSON.stringify(thrown); } catch { return String(thrown); } })();
  const stack = isErr && e.stack ? cutStack(redact(String(e.stack))) : "";
  // Python's message is its traceback: its last line is what failed, the rest the stack
  const python = /Traceback \(most recent call last\)/.test(raw);
  const msg = redact(python ? raw.trim().split("\n").at(-1) || raw : raw).slice(0, MSG);
  /** @type {string[]} */
  const cause = [];
  /** @param {unknown} c @param {number} depth */
  const walk = (c, depth) => {
    if (c == null || depth > CAUSES || cause.length >= CAUSES) return;
    const d = /** @type {{ name?: string, message?: string, cause?: unknown, errors?: unknown[] }} */ (c);
    cause.push(redact(`${d.name || typeof c}: ${d.message ?? String(c)}`).slice(0, MSG));
    for (const x of (Array.isArray(d.errors) ? d.errors : []).slice(0, CAUSES)) walk(x, depth + 1);
    walk(d.cause, depth + 1);
  };
  for (const x of (Array.isArray(e.errors) ? e.errors : []).slice(0, CAUSES)) walk(x, 1);
  if (isErr) walk(e.cause, 1);
  const trace = python ? cutStack(redact(raw)) : "";
  const frames = (trace || stack).split("\n").map(placeOf).filter(Boolean).slice(0, 5);
  // the same failure in the same code is one error, however its numbers and names differ
  const fp = hash(type + "|" + (frames.length ? frames.join("|") : msg.replace(/\d+/g, "#").replace(/<[a-z]+>/g, "")));
  return { type, msg, stack: trace || stack, cause, fp };
}

/**
 * @typedef {{ tagName?: string, src?: string, href?: string }} LoadTarget
 * @typedef {{ violatedDirective: string, blockedURI: string, sourceFile: string, lineNumber: number, columnNumber: number }} PolicyRefusal
 * @typedef {{ type: string, body: { message?: string, id?: string, sourceFile?: string, lineNumber?: number } }} BrowserReport
 * @typedef {new (cb: (reports: BrowserReport[]) => void, o: object) => { observe(): void }} ReportObserver
 * @typedef {{ addEventListener(type: string, fn: (e: Event) => void, capture?: boolean): void }} Listened
 */
/**
 * The errors a scope meets that nothing caught, handed to report(thrown, src): in a window also a file that could not load,
 * a refusal of the page's content rules, and what the browser warns of (a deprecation, an intervention)
 * @param {(thrown: unknown, src: string) => void} report
 * @param {{ src?: string, scope?: typeof globalThis }} [o]
 */
export function installErrorCapture(report, { src = "page", scope = globalThis } = {}) {
  scope.addEventListener("error", (e) => {
    // a window's element or a worker's scope, which the worker program has no element type to name
    const ev = /** @type {ErrorEvent} */ (e), target = /** @type {LoadTarget | null} */ (/** @type {unknown} */ (ev.target)); // types: as above
    // a file that could not load says only which: it carries no error
    if (ev.target !== scope && target?.tagName) {
      const url = String(target.src || target.href || "").replace(/[?#].*/, "").replace(/^[a-z-]+:\/\/[^/]+/, "");
      return report({ name: "LoadError", message: `${target.tagName.toLowerCase()} could not load: ${url}`, stack: "" }, "resource");
    }
    report(ev.error ?? { name: "Error", message: ev.message || "A script failed", stack: ev.filename ? `at ${ev.filename}:${ev.lineno}:${ev.colno}` : "" }, src);
  }, true);
  scope.addEventListener("unhandledrejection", (e) => report(/** @type {PromiseRejectionEvent} */ (e).reason ?? { name: "Error", message: "A promise failed" }, src));
  const doc = /** @type {{ document?: Listened }} */ (/** @type {unknown} */ (scope)).document; // types: the worker program knows no document
  if (!doc) return;
  doc.addEventListener("securitypolicyviolation", (e) => {
    const p = /** @type {PolicyRefusal} */ (/** @type {unknown} */ (e)); // types: the worker program knows no policy event
    report({ name: "ContentPolicy", message: `${p.violatedDirective} refused ${String(p.blockedURI).replace(/[?#].*/, "")}`, stack: p.sourceFile ? `at ${p.sourceFile}:${p.lineNumber}:${p.columnNumber}` : "" }, "csp");
  });
  const Observer = /** @type {{ ReportingObserver?: ReportObserver }} */ (/** @type {unknown} */ (scope)).ReportingObserver; // types: not yet in the checker's library
  if (Observer) new Observer((reports) => {
    for (const r of reports) report({ name: r.type === "deprecation" ? "Deprecation" : "Intervention", message: r.body.message || r.body.id || r.type,
      stack: r.body.sourceFile ? `at ${r.body.sourceFile}:${r.body.lineNumber}:0` : "" }, "browser");
  }, { types: ["deprecation", "intervention"], buffered: true }).observe();
}
