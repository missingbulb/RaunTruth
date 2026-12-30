// The first script of every document a study's code can run in, put into the document itself and named by its hash in the
// document's policy, so none runs without it. It takes away what no policy refuses in every browser, a call to another
// computer (WebRTC) and a <link> that connects ahead, then waits for the shell to hand the study's modules over.
"use strict";
{
  // a tag of that name however it is written, with a prefix as XML allows it too
  const LINK_TAG = /<[^\s>]*link/i;
  /** @type {(target: object, name: string, value: unknown) => void} */
  const fixed = (target, name, value) => { Object.defineProperty(target, name, { value, writable: false, configurable: false }); };
  // every text the page would read as markup or as a script's address passes here (require-trusted-types-for)
  const page = /** @type {{ trustedTypes: { createPolicy(name: string, rules: object): void } }} */ (/** @type {unknown} */ (globalThis));
  page.trustedTypes.createPolicy("default", {
    createHTML: (/** @type {string} */ markup) => (LINK_TAG.test(markup) ? "" : markup),
    createScriptURL: (/** @type {string} */ address) => (/^blob:/.test(address) ? address : null),
  });
  for (const name of /** @type {const} */ (["createElement", "createElementNS"])) {
    const make = Document.prototype[name];
    fixed(Document.prototype, name, /** @this {Document} */ function (/** @type {unknown[]} */ ...args) {
      const made = /** @type {Element} */ (Reflect.apply(make, this, args));
      if (made.localName.toLowerCase() === "link") throw new Error("link refused");
      return made;
    });
  }
  const parse = DOMParser.prototype.parseFromString;
  fixed(DOMParser.prototype, "parseFromString", /** @this {DOMParser} */ function (/** @type {string} */ text, /** @type {string} */ type) {
    if (type !== "text/html") throw new TypeError(`${type} refused`);
    return parse.call(this, text, type);
  });
  for (const gone of ["RTCPeerConnection", "webkitRTCPeerConnection", "mozRTCPeerConnection", "XSLTProcessor"]) Reflect.deleteProperty(globalThis, gone);
  for (const owner of [Element, ShadowRoot]) Reflect.deleteProperty(owner.prototype, "setHTML");
  Reflect.deleteProperty(Document, "parseHTML");

  /** @param {string} text */
  const address = (text) => URL.createObjectURL(new Blob([text], { type: "text/javascript" }));
  // the shell's page: past the wrapper this document lies in. Its first message brings the port, all that is heard after
  const shell = parent.parent;
  /** @param {MessageEvent<{ link: string, files: Record<string, string>, entry: string, start: unknown }>} e */
  const handed = async (e) => {
    const port = e.ports[0];
    if (e.source !== shell || !port) return;
    removeEventListener("message", handed);
    try {
      const { link, files, entry, start } = e.data, { linked } = await import(address(link));
      await (await import(linked(files, entry, address))).start(port, start);
    } catch (err) {
      const { name, message, stack } = /** @type {Error} */ (err);
      port.postMessage({ v: 1, t: "fault", p: { name, message, stack } });
    }
  };
  addEventListener("message", handed);
}
