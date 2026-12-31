// Dropbox under Node, for a test of the page's own Dropbox code with no browser: the same servers the page tests' browser
// has (dropbox.mjs), answering Node's fetch, and the deploy's Dropbox key where the page reads it. Imported, and called, before
// the page's modules.
//   const dropbox = dropboxUnderNode();   the fake's own, with its knobs
import { APP_KEY, DROPBOX, dropboxAnswers, dropboxIn } from "./dropbox.mjs";

export function dropboxUnderNode() {
  const dropbox = dropboxIn({}), respond = dropboxAnswers(dropbox);
  globalThis.window = { ...globalThis.window, RAUNTRUTH_CONFIG: { ...globalThis.window?.RAUNTRUTH_CONFIG, dropbox: { appKey: APP_KEY } } };
  Object.defineProperty(navigator, "onLine", { value: true, configurable: true });
  globalThis.addEventListener ??= () => {};
  globalThis.removeEventListener ??= () => {};
  const fetched = globalThis.fetch;
  globalThis.fetch = async (u, init = {}) => {
    const href = String(u?.url ?? u);
    if (!DROPBOX.test(href)) return fetched(u, init);
    init.signal?.throwIfAborted();
    const body = init.body == null ? null : Buffer.from(typeof init.body === "string" ? init.body : init.body instanceof URLSearchParams ? init.body.toString() : new Uint8Array(init.body));
    const answer = await respond({ method: init.method || "GET", url: href, headers: Object.fromEntries(new Headers(init.headers)), body });
    if (!answer) throw new TypeError("Failed to fetch");
    return new Response(answer.body, { status: answer.status, headers: { ...answer.headers, ...(answer.contentType ? { "content-type": answer.contentType } : {}) } });
  };
  return dropbox;
}
