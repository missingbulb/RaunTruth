// A stand-in's methods answering as the storage layer does (req/shell/drive/outcomes): each call's value an ok answer, and what it
// throws an answer that throws it again where the layer's own modules ask for the value, one marked movedOn a write the store refused
// as the file had moved on. names: the methods to change, every one
// where none are named; the object itself is changed, and returned.
import { Answer, Pending, ok } from "../web/storage/outcomes.js";

export function answering(methods, names = Object.keys(methods)) {
  for (const k of names) {
    const f = methods[k];
    if (typeof f === "function") methods[k] = (...a) => new Pending(Promise.resolve().then(() => f.apply(methods, a)).then((v) => new Answer(ok(v)),
      (error) => new Answer(error?.movedOn ? { kind: "changed", message: error.message, error } : { kind: "unknown", why: "failed", message: error?.message ?? String(error), error })));
  }
  return methods;
}
