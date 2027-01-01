// A study's state on the page (web/study/sandboxed_state.js) and in its part of the sandbox (web/sandbox/inside/state.js)
// joined under Node by the real messages, each crossing as a browser would copy it and written down, for the tests of what
// is sent. pair({study, role, shell}): the log of GT actions, the watched state, the study's side as its code is handed it, and
//   crossed   [{to: "study" | "page", m}], every envelope since the last forget()
//   settles() once nothing is on its way
// It has no frame, no worker and no policy, and its two ends share one thread, so nothing shown with it says that the
// sandbox holds a study or that a message gets through one: each kind of crossing it tests has a case of its own in the
// real frame and worker, in sandboxed_state_driver.mjs.
import { watchedState } from "../web/study/watched_state.js";
import { sandboxedState } from "../web/study/sandboxed_state.js";
import { actionLog } from "../web/models/truth_actions.js";
import { channel, KINDS } from "../web/sandbox/protocol.js";
import { studyState } from "../web/sandbox/inside/state.js";

export async function pair({ study, role = "runtime", view = {}, makesTruth = () => true, shell: holds = {} }) {
  const crossed = [], refused = [], failed = [], page = [];
  let under = 0;
  const ends = { study: {}, page: {} };
  const port = (to) => ({ close() {}, postMessage(m) {
    crossed.push({ to, m }); under++;
    const copy = structuredClone(m);
    setImmediate(() => { under--; ends[to].onmessage({ data: copy }); });
  } });
  ends.page = port("study"); ends.study = port("page");
  const settles = async () => { do { for (let k = 0; k < 4; k++) await new Promise((ok) => setImmediate(ok)); } while (under); };
  let log = null, values = { image: null, modelShown: true, imageView: null, flat: false };
  const watched = watchedState({ model: () => log?.model ?? null, page: () => values, declared: view });
  // what the session does with an action: the log's, then whoever watches it told
  const gt = { blank: () => false, async act(action) { const r = await log.act(action); if (!r.model) return null; watched.logged("act", action); return r.model; } };
  const takes = (to) => Object.fromEntries(Object.entries(to).map(([kind, take]) => [kind, (p) => {
    const refuse = (e) => { if (!e.why) throw e; refused.push(e.why); if (kind === "gt.act" || kind === "declare") throw e; };
    try { const r = take(p, role); return r instanceof Promise ? r.catch(refuse) : r; } catch (e) { return refuse(e); }
  }]));
  // as the page's realm tells a part (web/sandbox/realm.js): what the part says it is done with is asked
  const telling = (_role, kind, p) => (KINDS[kind].answer ? void shell.ask(kind, p).catch((e) => failed.push([kind, e.message])) : shell.tell(kind, p));
  const state = sandboxedState({ ...holds, watched: () => watched, gt, makesTruth, ask: (_role, kind, p) => shell.ask(kind, p), tell: telling, failed: (e, kind) => failed.push([kind, e.message]),
    page: { step: (...a) => page.push(["step", ...a]), status: (...a) => page.push(["status", ...a]), busy: (...a) => page.push(["busy", ...a]) } });
  const handlers = {}, faults = [];
  const shell = channel(ends.page, { handlers: takes(state.takes), dropped: (why) => refused.push(why) });
  const inside = channel(ends.study, { trusted: true, handlers });
  const within = studyState({ role, study, tell: (kind, p) => inside.tell(kind, p), ask: (kind, p) => inside.ask(kind, p), failed: (e) => faults.push(e.message), signal: new AbortController().signal });
  Object.assign(handlers, within.handlers);
  // a panel waits for the study's logic, which the page's realm says is in
  if (role !== "runtime") state.mounted("runtime");
  await within.begin();
  log = actionLog(study.truth ? state.truth : {}, { author: () => "somebody@example.org" });
  await settles();
  return { log, watched, state, given: within.given, crossed, refused, failed, faults, page, settles,
    // the study's side answering this instead, by kind
    lies(answers) { for (const [kind, p] of Object.entries(answers)) handlers[kind] = () => p; },
    tells: (kind, p) => inside.tell(kind, p), asks: (kind, p) => inside.ask(kind, p),
    forget() { crossed.length = 0; }, sent: (to) => crossed.filter((c) => c.to === to).map(({ m }) => m),
    sets(patch) { values = { ...values, ...patch }; watched.touch(); }, logged: (...a) => watched.logged(...a) };
}
