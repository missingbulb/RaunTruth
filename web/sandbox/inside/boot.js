// The first script of every document a study's code can run in, put into the document itself and named by its hash in
// the document's policy, so none runs without it. It takes away what no policy refuses in every browser: a call to
// another computer (WebRTC), an element that connects or looks a name up before anything is asked of it (<link>, a
// link pressed), a document or a frame where this script has not run, a word with another window. Then it waits for
// the shell to hand the study's modules over. The study's code shares this document and may change every object in
// it, so what stays at work after it calls only what was taken here first, and a step that fails here leaves the
// frame hearing nothing.
"use strict";
{
  const { apply, deleteProperty } = Reflect;
  const exec = RegExp.prototype.exec, stop = Event.prototype.stopImmediatePropagation;
  /** @param {RegExp} pattern @param {string} said */
  const holds = (pattern, said) => apply(exec, pattern, [said]) !== null;
  /** @type {(target: object, name: string, value: unknown) => void} */
  const fixed = (target, name, value) => { Object.defineProperty(target, name, { value, writable: false, configurable: false }); };

  // the elements a study has no use for in its frame, and that reach out of it or hold a document or a script of
  // their own
  const NAMES = "a|applet|area|base|embed|fencedframe|frame|frameset|iframe|link|math|meta|object|portal|script";
  const NAME = new RegExp(`^(?:.*:)?(?:${NAMES})$`, "is");
  // a tag of such a name however it is written, with a prefix as XML allows it too; and XML's own ways to hide one: a
  // declaration, which can make a name stand for markup, and a namespace other than those a drawing is written in
  const TAG = new RegExp(`<(?:[^\\s<>/]*:)?(?:${NAMES})(?=[\\s/>]|$)`, "i");
  const HIDDEN = /<!(?:ENTITY|ELEMENT|ATTLIST)|<!DOCTYPE[^>]*\[|xmlns[^\s=]*\s*=(?!\s*["']http:\/\/www\.w3\.org\/(?:2000\/svg|1999\/xhtml|1999\/xlink)["'])/i;
  const BLOB = /^blob:/;
  // every text the document would read as markup or as a script's address passes here (require-trusted-types-for),
  // and the policy's trusted-types lets no other be made
  const page = /** @type {{ trustedTypes: { createPolicy(name: string, rules: object): void } }} */ (/** @type {unknown} */ (globalThis));
  page.trustedTypes.createPolicy("default", {
    createHTML(/** @type {string} */ markup) {
      if (holds(TAG, markup) || holds(HIDDEN, markup)) throw new TypeError("refused in a study's markup: a link, a frame or a script");
      return markup;
    },
    createScriptURL: (/** @type {string} */ address) => (holds(BLOB, address) ? address : null),
  });
  // what is asked for is made a text once, here: an object could say one name to this check and another to the browser
  /** @param {unknown} asked */
  const allowed = (asked) => {
    const name = `${asked}`;
    if (holds(NAME, name)) throw new TypeError(`${name} refused`);
    return name;
  };
  const { createElement, createElementNS } = Document.prototype;
  const MATHML = "http://www.w3.org/1998/Math/MathML";
  fixed(Document.prototype, "createElement", /** @this {Document} */ function (/** @type {unknown} */ name) { return apply(createElement, this, [allowed(name)]); });
  fixed(Document.prototype, "createElementNS", /** @this {Document} */ function (/** @type {unknown} */ space, /** @type {unknown} */ name) {
    const of = space === null || space === undefined ? null : `${space}`;
    if (of === MATHML) throw new TypeError("MathML refused");
    return apply(createElementNS, this, [of, allowed(name)]);
  });

  // refused whole: markup written in pieces, a page opened anew without what this script set, an editing command, an
  // element of the study's own class, a document of XML, the page sent back or given another entry to go back to, and what
  // the person copied read or changed, which the frame's being in another page stops in one browser alone
  /** @type {[object, string[]][]} */
  const REFUSED = [[Document.prototype, ["write", "writeln", "open", "execCommand"]], [CustomElementRegistry.prototype, ["define"]],
    [DOMImplementation.prototype, ["createDocument"]], [History.prototype, ["back", "forward", "go", "pushState", "replaceState"]],
    ...(typeof Clipboard === "function" ? [/** @type {[object, string[]]} */ ([Clipboard.prototype, ["read", "readText", "write", "writeText"]])] : [])];
  for (const [owner, names] of REFUSED) for (const name of names) fixed(owner, name, () => { throw new TypeError(`${name} refused`); });
  // every method that takes markup, a new one of a browser's too: a study sets it by the property alone, which the
  // policy above is asked for
  for (const owner of [Node.prototype, Element.prototype, DocumentFragment.prototype, ShadowRoot.prototype, Document.prototype, Range.prototype, Document])
    for (const [name, { value }] of Object.entries(Object.getOwnPropertyDescriptors(owner)))
      if (typeof value === "function" && /html/i.test(name)) deleteProperty(owner, name);

  // the document's own tags have done their work, and one kept could be made to say something else
  for (const tag of document.querySelectorAll("meta, script")) tag.remove();

  const GONE = /^(?:webkit|moz)?RTC|^(?:XSLTProcessor|SharedWorker|customElements|navigation|open)$/;
  for (const name of Object.getOwnPropertyNames(globalThis)) if (GONE.test(name)) {
    deleteProperty(globalThis, name);
    if (name in globalThis) throw new Error(`${name} could not be taken away`);
  }

  /** @param {string} text */
  const address = (text) => URL.createObjectURL(new Blob([text], { type: "text/javascript" }));
  // the shell's page: past the wrapper this document lies in. Its first message brings the port, all that is heard
  // after; no other window's message reaches the study, whose sender it could answer
  const shell = parent.parent;
  let waiting = true;
  /** @param {MessageEvent<{ link: string, logic?: string }>} e */
  const handed = async (e) => {
    const port = e.ports[0];
    if (e.source !== shell || !port) return;
    waiting = false;
    // a study's logic goes to a worker of its own with the port itself, and none of the study's code runs here
    if (e.data.logic) return new Worker(address(e.data.logic)).postMessage(e.data, [port]);
    const { bringIn } = await import(address(e.data.link));
    await bringIn(port, e.data, address);
  };
  for (const type of ["message", "messageerror"]) addEventListener(type, (e) => {
    apply(stop, e, []);
    if (waiting && type === "message") handed(/** @type {MessageEvent} */ (e));
  }, true);
}
