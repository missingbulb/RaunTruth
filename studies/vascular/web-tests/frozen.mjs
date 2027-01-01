// A vessel model frozen through, so that an edit writing to the model it was given throws: every object and array in
// it frozen, and a Map in it refusing a write.
const refuse = () => { throw new TypeError('the model was written to'); };

export function frozen(v, seen = new Set()) {
  if (!v || typeof v !== 'object' || seen.has(v) || Object.isFrozen(v)) return v;
  seen.add(v);
  if (v instanceof Map) {
    for (const [k, x] of v) { frozen(k, seen); frozen(x, seen); }
    Object.assign(v, { set: refuse, delete: refuse, clear: refuse });
  } else for (const x of Object.values(v)) frozen(x, seen);
  return Object.freeze(v);
}

const isModel = (v) => !!v && typeof v === 'object' && Array.isArray(v.points) && Array.isArray(v.segments);
const isClass = (f) => /^class\b/.test(Function.prototype.toString.call(f));

// a module's exports with each function freezing every model it is handed before it runs
export const freezing = (mod) => Object.fromEntries(Object.entries(mod).map(([k, f]) => [k,
  typeof f !== 'function' || isClass(f) ? f : (...args) => f(...args.map((a) => (isModel(a) ? frozen(a) : a)))]));
