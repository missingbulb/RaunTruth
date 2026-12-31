// A device in a Node driver as its own copy of the storage layer's modules: import(`…/study_root.js?device=1`) and all of web/storage it
// imports are then loaded anew for that device, so that no two share what a visit holds. The outcomes alone are one for all, as the
// stand-in store's answers are of them.
import { registerHooks } from "node:module";
registerHooks({ resolve(name, at, next) {
  const got = next(name, at), copy = at.parentURL && new URL(at.parentURL).searchParams.get("device");
  return copy && got.url.includes("/web/storage/") && !got.url.endsWith("/outcomes.js") && !got.url.includes("?") ? { ...got, url: `${got.url}?device=${copy}` } : got;
} });
