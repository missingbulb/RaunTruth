// The first script of the worker a study's logic runs in, started by the frame's own (boot.js) from a blob, so that
// the frame's policy holds it too: no network, no script but a blob's. A worker has no element and no window, which
// leaves it little to take away. It then takes the study's modules and the shell's port, as the frame does for a
// panel.
"use strict";
{
  /** @type {{ trustedTypes: { createPolicy(name: string, rules: object): void } }} */ (/** @type {unknown} */ (globalThis))
    .trustedTypes.createPolicy("default", { createScriptURL: (/** @type {string} */ address) => (/^blob:/.test(address) ? address : null) });
  for (const name of Object.getOwnPropertyNames(globalThis)) if (/^(?:webkit|moz)?RTC|^SharedWorker$/.test(name)) {
    Reflect.deleteProperty(globalThis, name);
    if (name in globalThis) throw new Error(`${name} could not be taken away`);
  }
  addEventListener("message", async (e) => {
    const address = (/** @type {string} */ text) => URL.createObjectURL(new Blob([text], { type: "text/javascript" }));
    const { bringIn } = await import(address(e.data.link));
    await bringIn(e.ports[0], e.data, address);
  }, { once: true });
}
