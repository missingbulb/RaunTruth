// A faked company's servers answering Node's fetch, for a test of the page's own code with no browser: matches, which addresses are its;
// respond, what it answers, as its fake gives a browser's route; config, what the deploy says of it, where the page reads it.
// Called before the page's modules are imported.
export function answersFetch({ matches, respond, config, headers = {} }) {
  globalThis.window = { ...globalThis.window, RAUNTRUTH_CONFIG: { ...globalThis.window?.RAUNTRUTH_CONFIG, ...config } };
  Object.defineProperty(navigator, "onLine", { value: true, configurable: true });
  globalThis.addEventListener ??= () => {};
  globalThis.removeEventListener ??= () => {};
  const fetched = globalThis.fetch;
  globalThis.fetch = async (u, init = {}) => {
    const href = String(u?.url ?? u), given = init.body;
    if (!matches.test(href)) return fetched(u, init);
    init.signal?.throwIfAborted();
    const body = given == null ? null : given instanceof Blob ? Buffer.from(await given.arrayBuffer()) : Buffer.from(typeof given === "string" ? given : given instanceof URLSearchParams ? given.toString() : new Uint8Array(given));
    const answer = await respond({ method: init.method || "GET", url: href, headers: { ...headers, ...Object.fromEntries(new Headers(init.headers)) }, body });
    if (!answer) throw new TypeError("Failed to fetch");
    return new Response(answer.status === 204 ? null : answer.body, { status: answer.status, headers: { ...answer.headers, ...(answer.contentType ? { "content-type": answer.contentType } : {}) } });
  };
}
