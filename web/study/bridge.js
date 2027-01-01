// What the page asks of a study's algorithm (its study.json entry, imported as `study`), run in a Pyodide that has
// already imported it and json: in its worker (python_worker.js), and in the tests outside a browser.
// It runs the same contract the lab runs (lab/README.md): the image file opened with study.read, `run` running one
// of study.VERSIONS on it, any other action one of study.STAGES on the last run's answer, which stays in Python.
// The page reads and shows the image itself; Python is handed the file's own bytes only for the study's algorithms.
// A call's damaged areas, the study's outlines in the image's pixels ([[[x, y], ...], ...], none for an image
// with none), reach a version or stage that takes `damaged`, for the study to leave out as it decides
// (req/shell/data/damaged).
// An answer is {meta, bytes}: meta JSON text, each array in it {$bytes: [offset, length], dtype, shape}, and bytes the
// arrays' own, one after the other, or null for none.
const PYTHON = `
import inspect as _inspect


def _encode(x):
    parts, at = [], [0]

    def walk(v):
        if getattr(v, 'ndim', 0) > 0 and hasattr(v, 'tobytes'):
            b = v.tobytes(); parts.append(b); at[0] += len(b)
            return {'$bytes': [at[0] - len(b), len(b)], 'dtype': str(v.dtype), 'shape': list(v.shape)}
        if isinstance(v, (bytes, bytearray)):
            parts.append(bytes(v)); at[0] += len(v)
            return {'$bytes': [at[0] - len(v), len(v)], 'dtype': 'uint8', 'shape': [len(v)]}
        if isinstance(v, dict):
            return {str(k): walk(w) for k, w in v.items()}
        if isinstance(v, (list, tuple)):
            return [walk(w) for w in v]
        if hasattr(v, 'item'):
            return v.item()
        return v
    meta = json.dumps(walk(x))
    return meta, (b''.join(parts) if parts else None)


def _takes(fn, name):
    try:
        ps = _inspect.signature(fn).parameters.values()
    except (TypeError, ValueError):
        return False
    return any(p.name == name or p.kind == p.VAR_KEYWORD for p in ps)


class _Held:
    """The image open in Python, and the last run's answer."""

    def __init__(self, path):
        self.image, self.answer = study.read(path), None

    def call(self, action, args, damaged):
        if action == 'run':
            # the last answer let go first, so two are never held at once
            self.answer = None
            fn, before = study.VERSIONS[args.pop('algorithm')], (self.image,)
        elif action in getattr(study, 'STAGES', {}):
            fn, before = study.STAGES[action], (self.image, self.answer)
        else:
            raise ValueError(f'unknown action {action!r}')
        if _takes(fn, 'damaged'):
            args['damaged'] = damaged
        answer = fn(*before, **args)
        if action == 'run':
            self.answer = answer
        return _encode(answer)
`;

/** @import { PyodideAPI, PyProxy } from "pyodide" */
/** @typedef {{ action: string, args?: object, damaged?: [x: number, y: number][][] }} CallRequest */
/** @param {PyodideAPI} py */
export function bridge(py) {
  py.runPython(PYTHON);
  const pathOf = (/** @type {string} */ name) => "/tmp/" + name.replace(/[^\w.\-]/g, "_");
  return {
    // a piece of an image's file, at its place in it: size the whole file's
    /** @param {{ name: string, size: number, at: number, piece: Uint8Array }} p */
    piece({ name, size, at, piece }) {
      const file = py.FS.open(pathOf(name), at ? "r+" : "w");
      try {
        // its whole length at once, so that a file growing is never copied into a larger one
        if (!at) py.FS.ftruncate(file.fd, size);
        py.FS.write(file, piece, 0, piece.length, at);
      } finally { py.FS.close(file); }
    },
    // the file, all its pieces there, read once: kept, every image opened would stay in Python's memory
    /** @param {{ name: string }} p */
    open({ name }) {
      const path = pathOf(name);
      py.globals.set("path", path);
      try { py.runPython("S = _Held(path)"); } finally { py.FS.unlink(path); }
    },
    /** @param {CallRequest} p @returns {{ meta: string, bytes: Uint8Array | null }} */
    call({ action, args, damaged }) {
      py.globals.set("action", action);
      py.globals.set("args", JSON.stringify(args ?? {}));
      py.globals.set("damaged", JSON.stringify(damaged ?? []));
      // a handle to a Python object keeps it alive until it is destroyed, whatever JavaScript collects
      const r = /** @type {PyProxy} */ (py.runPython("S.call(action, json.loads(args), json.loads(damaged))"));
      const meta = /** @type {string} */ (r.get(0)), b = /** @type {PyProxy | null | undefined} */ (r.get(1));
      const bytes = b == null ? null : /** @type {Uint8Array} */ (b.toJs());
      b?.destroy(); r.destroy();
      return { meta, bytes };
    },
    close() { py.runPython("globals().pop('S', None)"); },
  };
}
