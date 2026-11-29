// The Bookshelf Reader's page: the books found on a photo of shelves, each a four-cornered box with its view (spine or
// cover) and the title read from it, and, while ground truth is made, one task that takes each book in turn, in the
// order they stand, its corners, its turn and its text set right, and adds the books the finder missed.
import { engineSet, reader, services, rotate, READERS, MODELS, WORDS } from "./reading.js";
import { clockwise, shape, inPlace, nextAdded, blank, FIELDS, final, run as change } from "./gt_actions.js";
import { oldDraft } from "./old_draft.js";
import { homography, straighten as cut } from "./straighten.js";
import { label as fieldsOf } from "./fields.js";
import { lines as textOf, placement, backing } from "./book_text.js";

const CDN = "https://cdn.jsdelivr.net/npm/";
const TESSERACT = CDN + "tesseract.js@7.0.0/dist/", CORE = CDN + "tesseract.js-core@7.0.0", ORT = CDN + "onnxruntime-web@1.31.1/dist/";
const MODEL_FILES = CDN + "@gutenye/ocr-models@1.4.2/assets/";
// the reader that reads a book again while it is tagged: the algorithm's own, never a choice on the page
const READER = "lines";

// the engines, from pinned builds
function engines() {
  const bytes = async (url) => { const r = await fetch(url); if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`); return new Uint8Array(await r.arrayBuffer()); };
  return {
    Tesseract: () => import(TESSERACT + "tesseract.esm.min.js").then((m) => m.default),
    ort: () => import(ORT + "ort.wasm.min.mjs").then((o) => { o.env.wasm.wasmPaths = ORT; return o; }), langPath: new URL("tessdata", import.meta.url).href,
    tesseract: { workerPath: TESSERACT + "worker.min.js", corePath: CORE },
    model: (name) => bytes(MODEL_FILES + name), keys: async () => new TextDecoder().decode(await bytes(MODEL_FILES + MODELS.keys)),
    words: async () => (await Promise.all([WORDS.list, new URL(WORDS.names, import.meta.url).href].map(async (u) => new TextDecoder().decode(await bytes(u))))).join("\n"),
  };
}

// the longest side of a book's picture in the task, in its pixels
const PICTURE = 640;
// each field of a book's text as the task shows it: its name, the letter on its box and on where it was read, and its
// colour there. Title and Author, the fields always shown, are the two colours kept apart from each other and from the
// current book's yellow; the letter tells the others
const FIELD = {
  title: { name: "Title", letter: "T", colour: "#2979ff" },
  author: { name: "Author", letter: "A", colour: "#ff1744" },
  publisher: { name: "Publisher", letter: "P", colour: "#00c853" },
  volume: { name: "Volume", letter: "V", colour: "#00e5ff" },
  library: { name: "Library mark", letter: "L", colour: "#ff9100" },
};
const ALWAYS = ["title", "author"];
// a share of the book's crop at its first turn, (x0, y0, x1, y1), as the same share of it turned k quarter turns clockwise
function turned([x0, y0, x1, y1], k) {
  const to = [(x, y) => [x, y], (x, y) => [1 - y, x], (x, y) => [1 - x, 1 - y], (x, y) => [y, 1 - x]][((k % 4) + 4) % 4];
  const pts = [to(x0, y0), to(x1, y1)];
  return [Math.min(pts[0][0], pts[1][0]), Math.min(pts[0][1], pts[1][1]), Math.max(pts[0][0], pts[1][0]), Math.max(pts[0][1], pts[1][1])];
}

// the photo as the viewer shows it (a canvas of the image's size), through a book's corners into an upright picture
// as wide as its top and bottom edges and as tall as its sides, on average, at most PICTURE long; black off the photo
export function picture(photo, corners) {
  const side = (a, b) => Math.hypot(corners[a][0] - corners[b][0], corners[a][1] - corners[b][1]);
  const w0 = Math.max(1, (side(0, 1) + side(3, 2)) / 2), h0 = Math.max(1, (side(0, 3) + side(1, 2)) / 2), s = Math.min(1, PICTURE / Math.max(w0, h0));
  const w = Math.max(1, Math.round(w0 * s)), h = Math.max(1, Math.round(h0 * s)), out = new Uint8ClampedArray(w * h * 4);
  for (let i = 3; i < out.length; i += 4) out[i] = 255;
  const xs = corners.map((p) => p[0]), ys = corners.map((p) => p[1]);
  const x0 = Math.max(0, Math.floor(Math.min(...xs))), y0 = Math.max(0, Math.floor(Math.min(...ys)));
  const x1 = Math.min(photo.width, Math.ceil(Math.max(...xs))), y1 = Math.min(photo.height, Math.ceil(Math.max(...ys)));
  if (x1 <= x0 || y1 <= y0) return { width: w, height: h, data: out };
  // only the part of the photo under the box, shrunk as the picture is, read back
  const rw = Math.max(1, Math.round((x1 - x0) * s)), rh = Math.max(1, Math.round((y1 - y0) * s));
  const part = new OffscreenCanvas(rw, rh), ctx = part.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(photo, x0, y0, x1 - x0, y1 - y0, 0, 0, rw, rh);
  const src = ctx.getImageData(0, 0, rw, rh).data, fx = rw / (x1 - x0), fy = rh / (y1 - y0);
  const M = homography([[0, 0], [w, 0], [w, h], [0, h]], corners), W = photo.width, H = photo.height;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const X = x + 0.5, Y = y + 0.5, d = M[6] * X + M[7] * Y + M[8];
    const px = (M[0] * X + M[1] * Y + M[2]) / d, py = (M[3] * X + M[4] * Y + M[5]) / d;
    if (px < 0 || py < 0 || px >= W || py >= H) continue;
    const sx = Math.min(rw - 1, Math.floor((px - x0) * fx)), sy = Math.min(rh - 1, Math.floor((py - y0) * fy));
    if (sx < 0 || sy < 0) continue;
    const a = (sy * rw + sx) * 4, b = (y * w + x) * 4;
    out[b] = src[a]; out[b + 1] = src[a + 1]; out[b + 2] = src[a + 2];
  }
  return { width: w, height: h, data: out };
}

function inside([x, y], poly) {
  let yes = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) yes = !yes;
  }
  return yes;
}

export function mount(shell) {
  const $ = shell.$, st = shell.state, here = { signal: shell.signal };
  // books: the model's books (shell.gt), each {id, corners, view, text, confidence, reader, turn, source: "found" | "missed",
  // verdict: null | "right", proposed: what the finder and the reader said, kept for scoring, turnSet: the tagger set the turn,
  // typed: the tagger typed its text}; the model is the log's, and the page draws what it hands over
  // curId: the book open in the task; asked: the book whose title and author, left as read, one Enter has asked to approve
  // as they are; pending: the fields typed and not yet committed, {id, fields: {field: text}}; opened: the optional
  // fields the tagger opened on a book, "id:field"; focusTo: the field the focus goes to once the book is drawn again
  // raw: the finder's books as found and read, what the log's run is made of
  // found: whether books were found (or drafted) on the photo open, for the summary to count
  let books = [], curId = null, drawing = null, drag = null, opened = false, selectFor = null, asked = null, found = false, pending = null, raw = null, focusTo = null;
  const openedFields = new Set();
  // what the page keeps of a book beside the model: whether it is being read again, and which reading is the latest
  const reads = new Map();
  const readOf = (id) => reads.get(id) ?? reads.set(id, { gen: 0, reading: false }).get(id);
  let ocr = null;
  const truth = () => shell.makesTruth;
  // the tagger tags now: a book is open, framed and its corners dragged only then (req/shell/ground-truth/tagging)
  const tagging = () => truth() && shell.tasks.tagging();
  const byId = (id) => books.find((b) => b.id === id) ?? null;
  // a book as it shows now: its corners where a drag has them, which the log does not hold until the drop
  const live = (b) => (b && drag?.id === b.id ? { ...b, corners: drag.corners } : b);
  const cur = () => live(byId(curId));
  const noneMissed = () => !!shell.gt.model()?.noneMissed;
  // one task: every book, found or added, decided, and none left missed. The mode changes in place (req/shell/analysis/modes):
  // edit mode opens the walk where it is, with the old draft on offer; view mode lets the book open go and lists the titles
  shell.tasks.list([{ key: "books", name: "Books", title: "Every book on the photo, each checked, the missed ones added" }], { submit, pick: () => { if (!curId) next(null); else draw(); },
    tagging: (on) => {
      if (!on) { commitTitle(); if (!truth()) curId = null; draw(); return; }
      if (shell.gt.model()) legacy();
      if (curId) show(curId); else next();
    } });
  // the page's engines: what the study's algorithm asks for while it runs, and the tagger's readers beside it
  const enginesNow = () => (ocr ||= engineSet(engines()));
  let tagReader = null, served = null;
  const ocrNow = () => (tagReader ||= reader(enginesNow()));
  const servedNow = () => (served ||= services(enginesNow()));


  // ---------- the model: every change of the books is a GT action (req/shell/ground-truth/history) ----------
  const act = (action) => shell.gt.act(action);
  // whether an action would leave the books as they are
  const same = (action) => { const m = shell.gt.model(); return !!m && change(m, action)?.skip === "nothing to change"; };
  // the fields typed and not yet committed are one GT action, when they are: not one a key
  let quiet = false;
  // what of the fields typed differs from the book's: none when nothing does
  const changed = (b, fields) => { const out = Object.fromEntries(Object.entries(fields).filter(([k, v]) => (b.fields?.[k] ?? "") !== v)); return Object.keys(out).length ? out : null; };
  function commitTitle() {
    if (!pending) return;
    const { id, fields } = pending;
    pending = null;
    const b = byId(id), now = b && changed(b, fields);
    if (!now) return;
    // the field keeps the focus and the buttons their place while it is committed
    quiet = true;
    try { act({ type: "set-fields", book: id, fields: now }); } finally { quiet = false; }
  }
  // Right pressed with the pointer takes the field's focus before its click lands: the title typed waits for that click,
  // and goes with the verdict as one GT action; let go anywhere else, it is committed as the field left is
  let rightDown = false;
  const released = (e) => { if (!rightDown) return; rightDown = false; if (!e.target.closest?.('.bs-item [data-do="right"]')) commitTitle(); };
  document.addEventListener("pointerup", released, here); document.addEventListener("pointercancel", released, here);
  // the log's first entry where no finder has run: the photo alone, with no book
  let bare = false;
  function rooted() {
    if (shell.gt.model()) return true;
    bare = true;
    try { shell.gt.base(blank({ image: st.fileName, W: st.W, H: st.H, reader: READER }), { note: "the photo alone, before Find books" }); } finally { bare = false; }
    legacy();
    return !!shell.gt.model();
  }
  shell.gt.on((m, why) => {
    books = m ? m.books : [];
    if (m) found = true;
    if (curId !== null && !byId(curId)) curId = null;
    if (why === "open") return;
    if (why !== "act" && why !== "run") { pending = null; asked = null; }
    if (why === "load" && !bare) {
      shell.step("find", true);
      shell.step("read", true);
    }
    if (quiet) { drawBoxes(); list(); tasks(false); return; }
    draw();
  }, shell.signal);

  // a draft kept before Edit History, offered once with the base the log makes of it
  function legacy() {
    if (!truth()) return;
    shell.gt.legacy(oldDraft(shell.readJSON, { name: st.fileName, sha: st.sha, image: st.fileName, W: st.W, H: st.H, reader: READER }));
  }

  // ---------- Python: the algorithm in one go ----------
  // why the last Find ran without the text finder, or null when it ran with it; and how far the run has come, for the
  // busy line: "text" while the boxes are being found, "read" once the titles are being read
  let textless = null, phase = null, lines = 0;
  // the study's algorithm asking for an engine while it runs: answered by the page's own (reading.js); the text finder
  // out of reach, it is told there is none, and finds and reads without it
  async function serve(service, meta, bytes) {
    if (service === "det") {
      if (textless) return { meta: null };
      if (phase === "text") shell.busy(true, "Finding the text…");
      try { return await servedNow().serve(service, meta, bytes); }
      catch (e) { textless = String(e.message || e); console.warn("Find books without the text finder:", e); return { meta: null }; }
      finally { if (phase === "text") shell.busy(true, "Finding the books…"); }
    }
    if (service === "words") { phase = "read"; shell.busy(true, "Reading the titles…"); }
    if (service === "tesseract") shell.busy(true, `Reading the titles: ${++lines} lines read…`);
    return servedNow().serve(service, meta, bytes);
  }
  // the shell's Run algorithm (req/shell/processing/runner): the default version run once, its books boxed and their titles
  // read (the study's run action)
  function starting() { textless = null; phase = "text"; lines = 0; shell.busy(true, "Finding the books…"); }

  // the texts the tagger's readers read, read into fields in the page as the algorithm reads a block on its text
  // alone (req/shelves/read/fields)
  async function label(texts) {
    return texts.map(fieldsOf);
  }
  // the crops the tagger's readers read, straightened in the page from the photo's pixels as the shell decoded them
  // (req/shell/python/file-bytes)
  async function straighten(list) {
    const im = shell.page.get("image");
    return list.map((b) => cut(im, b.corners));
  }
  // the run's answer: its books shown, and recorded in the log as the run, the algorithm's whole output and not the
  // tagger's work
  function ran(meta) {
    raw = meta.books.map((b) => ({ corners: b.corners, view: b.view, turn: b.turn ?? 0, text: b.title ?? "", ...(b.fields ? { fields: b.fields, regions: b.regions ?? {} } : {}),
      confidence: b.confidence ?? null, reader: meta.reader }));
    books = raw.map((b, i) => ({ ...b, id: `r${i + 1}`, source: "found", verdict: null, typed: false, turnSet: false, proposed: null }));
    found = true; curId = null; phase = null; shell.busy(false);
    shell.step("find", true); shell.step("read", true);
    shell.status(`Titles read. ${shell.algorithm.title}: ${books.length} books found` + (textless ? `, without the text finder (${textless})` : "")
      + `; ${raw.filter((b) => b.text).length} of ${raw.length} titles read with ${READERS[meta.reader] ?? meta.reader}.`);
    shell.gt.ran({ algorithm: { key: shell.algorithm.key }, output: { image: st.fileName, W: st.W, H: st.H, reader: meta.reader,
      books: raw.map((b) => ({ corners: b.corners, view: b.view, turn: b.turn, text: b.text, ...(b.fields ? { fields: b.fields, regions: b.regions } : {}), confidence: b.confidence, reader: b.reader })) } });
    legacy();
    if (tagging() && curId === null) next();
    draw();
  }
  // one book read again while it is tagged, the photo left in view: at the turn the tagger set; a later reading of
  // the same book replaces one still under way. The answer that lands is one GT action, carrying it
  const reread = shell.work.counting("the book read again", async (id) => {
    const u = readOf(id), gen = ++u.gen, how = READER;
    u.reading = true; draw(); shell.status("Reading the book again…");
    try {
      const was = byId(id);
      if (!was) return;
      const [crop] = await straighten([was]);
      if (gen !== u.gen) return;
      const at = byId(id);
      if (!at) return;
      const r = await ocrNow().read(crop, how, { turn: at.turnSet ? at.turn : null });
      if (gen !== u.gen) return;
      const [{ fields, regions }] = await label([r.text]);
      if (gen !== u.gen) return;
      const b = byId(id);
      if (!b) return;
      // an added book's first title, read after it opened, is selected to retype as a found one's is
      if (!b.text && !b.typed && id === curId && b.verdict !== "right") selectFor = id;
      const read = { type: "read", book: id, text: r.text, fields, regions, confidence: r.confidence, reader: how, ...(r.turn != null ? { turn: r.turn } : {}) };
      // a reading the book already carries is no GT action
      if (!same(read)) act(read);
      shell.status("Book read again.");
    } finally { if (gen === u.gen) { u.reading = false; draw(); } }
  });

  // ---------- drawing on the photo ----------
  // the books' outlines are the model; the current book's corners and the book being drawn are edit glyphs
  // (req/shell/image/layers)
  const layer = () => shell.viewer.layer("bs", "model");
  const glyphs = () => shell.viewer.layer("bs-edit", "edit");
  const el = shell.svg;
  function drawBoxes() {
    const g = layer(), e = glyphs(), pts = (b) => b.corners.map((p) => p.join(",")).join(" ");
    g.replaceChildren(...books.map((b) => {
      b = live(b);
      const k = el("g", { class: `bs-book ${b.view}${b.id === curId && (tagging() || !truth()) ? " current" : ""}${b.verdict ? " done" : ""}` });
      k.append(el("polygon", { class: "under", points: pts(b) }), el("polygon", { class: "over", points: pts(b) }));
      const t = bookText(b);
      if (t) k.append(t);
      return k;
    }));
    fitText(g);
    e.replaceChildren();
    if (curId && byId(curId) && tagging()) e.append(...cur().corners.map((p, i) => el("circle", { class: "bs-corner", cx: p[0], cy: p[1], r: 7 / st.zoom, "data-corner": i })));
    if (drawing?.pts.length) e.append(el("polyline", { class: "bs-book current", points: drawing.pts.map((p) => p.join(",")).join(" "), fill: "none", stroke: "#ffd400" }));
    // what is approved, cut out of the photo by the viewer while the tagger tags
    if (truth()) shell.viewer.doneMask?.(books.filter((b) => b.verdict === "right").map((b) => b.corners));
  }
  function draw(rebuild = true) { drawBoxes(); list(); tasks(rebuild); }

  // each book's text over it (req/shelves/books/text): its lines on a backing, along the book as its text runs, in the
  // backing and ink picked once for the photo against its own colours
  let tint = null, tintOf;
  function tinted() {
    const im = st.plain ?? null;
    if (tint && tintOf === im) return tint;
    let data = new Uint8ClampedArray(0);
    if (im) {
      const c = new OffscreenCanvas(64, 64), g = c.getContext("2d", { willReadFrequently: true });
      g.drawImage(im, 0, 0, 64, 64);
      data = g.getImageData(0, 0, 64, 64).data;
    }
    tintOf = im;
    return (tint = backing(data));
  }
  function bookText(b) {
    const texts = textOf(b);
    if (!texts.length) return null;
    const p = placement(b.corners, b.turn, texts), { back, ink } = tinted();
    const g = el("g", { class: "bs-label", transform: `translate(${p.at[0]} ${p.at[1]}) rotate(${p.angle})` });
    g.append(el("rect", { x: -p.width / 2, y: -p.height / 2, width: p.width, height: p.height, rx: p.size * 0.2, fill: back }));
    p.lines.forEach((line, i) => {
      const t = el("text", { y: (i - (p.lines.length - 1) / 2) * p.step, "font-size": p.size, fill: ink, ...(i ? {} : { class: "first" }), "data-room": p.width - p.size * 0.3 });
      t.textContent = line;
      g.append(t);
    });
    return g;
  }
  // a line longer than its backing, the font's letters wider than the layout took them to be, pressed to fit it
  const lengths = new Map();
  function fitText(g) {
    for (const t of g.querySelectorAll(".bs-label text")) {
      const key = `${t.getAttribute("font-size")}|${t.getAttribute("class")}|${t.textContent}`;
      // a layer not shown has no length to measure: measured once it is
      if (!lengths.has(key)) { const n = t.getComputedTextLength(); if (n > 0) lengths.set(key, n); }
      const room = +t.dataset.room;
      if (lengths.get(key) > room) { t.setAttribute("textLength", room); t.setAttribute("lengthAdjust", "spacingAndGlyphs"); }
    }
  }

  // the summary's mask (req/shell/summary/mask): a book counts when any part of its box lies inside it
  const side = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
  const crosses = ([a, b], [c, d]) => side(a, b, c) !== side(a, b, d) && side(c, d, a) !== side(c, d, b);
  const edgesOf = (p) => p.map((q, i) => [q, p[(i + 1) % p.length]]);
  function inMask(b) {
    const mask = shell.mask.polygons();
    if (!mask.length) return true;
    const c = b.corners, mid = [c.reduce((t, p) => t + p[0], 0) / 4, c.reduce((t, p) => t + p[1], 0) / 4];
    const probes = [...c, mid, ...edgesOf(c).map(([p, q]) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2])];
    if (probes.some(([x, y]) => shell.mask.inside(x, y))) return true;
    // a border of the mask crossing the box: the box lies on both sides of it, one of them inside
    const box = edgesOf(c);
    if (mask.some((p) => edgesOf(p).some((e) => box.some((f) => crosses(e, f))))) return true;
    // an area of the mask wholly inside the box
    const inBox = ([x, y]) => edgesOf(c).every(([p, q]) => side(p, q, [x, y]) === side(c[0], c[1], c[2]) || side(p, q, [x, y]) === 0);
    return mask.some((p) => inBox(p[0]));
  }
  shell.mask.on(() => list(), shell.signal);

  // the titles: what the summary counts and the matcher is sent, inside the mask, in view and edit mode alike
  function list() {
    const shown = books.filter(inMask), masked = shell.mask.polygons().length > 0;
    $("#bs-count").textContent = found ? `${shown.length} book${shown.length === 1 ? "" : "s"}${masked ? " inside the mask" : ""}: ${shown.filter((b) => b.view === "spine").length} spines, ${shown.filter((b) => b.view === "cover").length} covers.` : "";
    // the matcher's file is the finder's, not the ground truth's
    $("#bs-export").disabled = truth() || !shown.length;
    // the summary as the shell's Download Summary saves it (req/shell/summary/download): the counts, then each book's text
    shell.summary.set(found ? { over: masked ? `a mask of ${shell.mask.polygons().length} area${shell.mask.polygons().length === 1 ? "" : "s"}, books partly inside counted` : "the whole photo", rows: [
      { measurement: "Books", unit: "count", value: shown.length },
      { measurement: "Spines", unit: "count", value: shown.filter((b) => b.view === "spine").length },
      { measurement: "Covers", unit: "count", value: shown.filter((b) => b.view === "cover").length },
      ...shown.map((b) => ({ measurement: `Book ${books.indexOf(b) + 1} (${b.view})`, unit: "text", value: b.text ?? "" }))] } : null);
    $("#bs-list").replaceChildren(...shown.map((b) => {
      const li = document.createElement("li"); li.className = b.id === curId ? "current" : ""; li.value = books.indexOf(b) + 1;
      li.innerHTML = `<span class="bs-text" dir="auto"></span>`; li.querySelector(".bs-text").textContent = b.text || "";
      li.title = `${b.view}${b.confidence != null ? `, ${Math.round(b.confidence * 100)}% sure` : ""}`;
      li.onclick = () => { curId = b.id; focus(b); draw(); };
      return li;
    }));
  }
  $("#bs-export").onclick = () => {
    const name = st.fileName.replace(/\.[^.]*$/, "");
    shell.saveFile(name + "_books.json", JSON.stringify(matcherDoc(), null, 1), "application/json");
  };
  // what the database matcher is sent: each book's text, where it is, and how sure the reading is
  const matcherDoc = () => ({ image: st.fileName, W: st.W, H: st.H,
    books: books.map((b, i) => ({ b, i })).filter(({ b }) => inMask(b)).map(({ b, i }) => ({ id: i + 1, view: b.view, text: b.text ?? "", fields: { ...(b.fields ?? (b.text ? { title: b.text } : {})) }, confidence: b.confidence ?? null, reader: b.reader ?? null, corners: b.corners })) });
  // the book framed in the view, filling most of it
  function focus(b) {
    const xs = b.corners.map((p) => p[0]), ys = b.corners.map((p) => p[1]);
    shell.viewer.frame([Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], 0.7);
  }
  // any part of the book's box on the screen
  function inView(b) {
    const v = $("#scroller").getBoundingClientRect(), r = $("#base").getBoundingClientRect();
    const xs = b.corners.map((p) => r.left + p[0] * st.zoom), ys = b.corners.map((p) => r.top + p[1] * st.zoom);
    return Math.max(...xs) > v.left && Math.min(...xs) < v.right && Math.max(...ys) > v.top && Math.min(...ys) < v.bottom;
  }

  // ---------- the ground truth: every book in the order they stand, then the missed ones, then Submit ----------
  const walk = () => inPlace(books);
  const open = () => books.filter((b) => !b.verdict);
  // a book made the open one: a title not yet approved is selected, to retype
  function show(id, keepView = false) {
    commitTitle();
    const b = id ? byId(id) : null;
    curId = b ? b.id : null; asked = null; selectFor = b && b.verdict !== "right" ? b.id : null;
    if (b && !keepView) focus(b);
    draw();
  }
  // the next book still open along the shelves after the one with this id, round to the first; none once every book is decided
  function next(afterId = curId) {
    const all = walk(), from = all.findIndex((b) => b.id === afterId);
    show([...all.slice(from + 1), ...all.slice(0, from + 1)].find((b) => !b.verdict)?.id ?? null);
  }
  // Back and Next: the book beside this one along the shelves, whatever its verdict
  function step(by) {
    const all = walk();
    if (!all.length) return;
    const at = curId ? all.findIndex((b) => b.id === curId) : by > 0 ? -1 : 0;
    show(all[(at + by + all.length) % all.length].id);
  }
  function verdict(v) {
    if (!curId) return;
    if (v === "wrong") return remove(curId);
    // the fields typed and not yet committed go with the approval
    const b = byId(curId), now = pending?.id === curId ? changed(b, pending.fields) : null;
    pending = null;
    act({ type: "approve", book: curId, ...(now ? { fields: now } : {}) });
    next();
  }
  function tasks(rebuild = true) {
    if (!truth()) { shell.actions.report({ tagging: false, book: false, drawing: false }); return; }
    const all = books, decided = all.length - open().length, m = shell.gt.model(), whole = !!m && final(m);
    shell.tasks.count("books", decided, all.length, whole);
    if (rebuild) {
      const row = shell.tasks.row("books")?.querySelector(".task-body");
      // the title being typed keeps its place while the book is drawn again
      const typing = document.activeElement?.closest?.(".bs-item input") ? { field: document.activeElement.dataset.field, s: document.activeElement.selectionStart, e: document.activeElement.selectionEnd } : null;
      row?.replaceChildren();
      const now = shell.tasks.open(tagging() ? "books" : null);
      if (now) {
        const box = curId && byId(curId) ? item(cur()) : missedTools();
        now.querySelector(".task-body").append(box);
        const t = box.querySelector("input"), to = focusTo?.id === curId ? box.querySelector(`input[data-field="${focusTo.field}"]`) : null;
        // kept until a box still on the page takes it: the book may be drawn again before the next frame
        if (to) { focusTo = null; to.focus({ preventScroll: true }); to.setSelectionRange(to.value.length, to.value.length); }
        else if (t && selectFor === curId) requestAnimationFrame(() => { if (t.isConnected && selectFor === curId) { selectFor = null; t.focus({ preventScroll: true }); t.select(); } });
        else if (typing) { const f = box.querySelector(`input[data-field="${typing.field}"]`) ?? t; f?.focus({ preventScroll: true }); f?.setSelectionRange(typing.s, typing.e); }
      }
    }
    shell.tasks.ready(whole);
    shell.actions.report({ tagging: tagging(), book: !!curId, drawing: !!drawing });
  }
  // the book's picture in the task, drawn here from the photo the viewer shows, at the book's turn
  function paint(cv, b) {
    if (!st.plain) { cv.hidden = true; return; }
    const up = rotate(picture(st.plain, b.corners), b.turn || 0), g = cv.getContext("2d");
    cv.width = up.width; cv.height = up.height; g.putImageData(new ImageData(up.data, up.width, up.height), 0, 0);
    // where the reader read each field, in its colour, dark under light so it shows on any cover, its letter on its corner
    const lw = Math.max(2, Math.round(Math.max(cv.width, cv.height) / 160)), focused = document.activeElement?.dataset?.field;
    for (const [k, r] of Object.entries(b.regions ?? {})) {
      if (!FIELD[k] || !r) continue;
      const [x0, y0, x1, y1] = turned(r, b.turn || 0), X = x0 * cv.width, Y = y0 * cv.height, w = (x1 - x0) * cv.width, h = (y1 - y0) * cv.height;
      const thick = k === focused ? 2 : 1;
      g.lineWidth = lw * thick + 2; g.strokeStyle = "#000"; g.strokeRect(X, Y, w, h);
      g.lineWidth = lw * thick; g.strokeStyle = FIELD[k].colour; g.strokeRect(X, Y, w, h);
      const fs = Math.max(10, lw * 5);
      g.font = `bold ${fs}px sans-serif`; g.fillStyle = "#000"; g.fillRect(X, Y, fs * 0.9, fs * 1.1);
      g.fillStyle = FIELD[k].colour; g.fillText(FIELD[k].letter, X + fs * 0.12, Y + fs * 0.92);
    }
  }
  let painting = 0;
  const repaint = () => {
    cancelAnimationFrame(painting);
    painting = requestAnimationFrame(() => { const cv = document.querySelector(".bs-item canvas"), b = cur(); if (cv && b) paint(cv, b); });
  };
  function flip(id) { commitTitle(); if (act({ type: "flip", book: id })) reread(id); }
  // the title or the author typed, before it is committed too: only then does one Enter approve
  const typedNow = (b) => ALWAYS.some((k) => b.typedFields?.[k] || (pending?.id === b.id && k in pending.fields));
  // the fields a book's task shows: Title and Author always, another once it holds text or the tagger opened it, and the
  // library mark on every book once any book of the photo carries one
  const library = () => books.some((b) => b.fields?.library);
  const shown = (b) => FIELDS.filter((k) => ALWAYS.includes(k) || b.fields?.[k] || (pending?.id === b.id && pending.fields[k])
    || openedFields.has(`${b.id}:${k}`) || (k === "library" && library()));
  const valueOf = (b, k) => (pending?.id === b.id && k in pending.fields ? pending.fields[k] : b.fields?.[k] ?? "");
  // a field swapped with its neighbour below (+1) or above (-1), or only the text selected in it moved there
  function moveField(by) {
    const el = document.activeElement, b = cur();
    if (!b || !el?.matches?.(".bs-item input[data-field]")) return;
    const list = shown(b), k = el.dataset.field, other = list[list.indexOf(k) + by];
    if (!other) return;
    const s = el.selectionStart, e = el.selectionEnd, v = el.value;
    commitTitle();
    const now = byId(b.id);
    focusTo = { id: b.id, field: other };
    if (s < e && !(s === 0 && e === v.length)) {
      const there = now.fields?.[other] ?? "", moved = v.slice(s, e).trim(), rest = (v.slice(0, s) + " " + v.slice(e)).replace(/\s+/g, " ").trim();
      act({ type: "set-fields", book: b.id, fields: { [k]: rest, [other]: by > 0 ? [moved, there].filter(Boolean).join(" ") : [there, moved].filter(Boolean).join(" ") } });
    } else act({ type: "swap-fields", book: b.id, a: k, b: other });
    draw();
  }
  // the book on show: its picture, Flip, its text and the verdict
  function item(b) {
    const box = document.createElement("div"); box.className = "bs-item";
    box.innerHTML = `<div class="bs-tools"><a data-do="back">Back</a><a data-do="next">Next</a></div><canvas></canvas>
      <div class="bs-row"><button type="button" data-do="flip" title="Turn the picture upside down">Flip</button></div>
      <div class="bs-fields"></div><div class="bs-add"></div><p class="bs-reading dim" hidden>Reading again…</p>
      <p class="bs-confirm hint" role="status" hidden>Left as read: Enter again if it is exactly right</p>
      <div class="bs-verdicts"><button type="button" class="primary" data-do="right">Right</button><button type="button" data-do="wrong">Not a book</button></div>`;
    paint(box.querySelector("canvas"), b);
    box.querySelector('[data-do="flip"]').onclick = () => flip(b.id);
    box.querySelector(".bs-reading").hidden = !readOf(b.id).reading;
    box.querySelector(".bs-confirm").hidden = asked !== b.id;
    // a box per field shown, in its order, a swap between each two, and a small link for each field not shown
    const list = shown(b), rows = box.querySelector(".bs-fields");
    list.forEach((k, i) => {
      if (i) {
        const sw = Object.assign(document.createElement("button"), { type: "button", className: "bs-swap", tabIndex: -1, textContent: "⇅", title: `Swap ${FIELD[list[i - 1]].name} and ${FIELD[k].name} (Alt+↑ / Alt+↓)` });
        sw.onclick = () => { commitTitle(); act({ type: "swap-fields", book: b.id, a: list[i - 1], b: k }); };
        rows.append(sw);
      }
      const row = document.createElement("label");
      row.className = "bs-field"; row.style.setProperty("--field", FIELD[k].colour);
      row.innerHTML = `<span class="bs-chip" aria-hidden="true"></span><input type="text" dir="auto">`;
      row.querySelector(".bs-chip").textContent = FIELD[k].letter;
      const t = row.querySelector("input");
      Object.assign(t, { value: valueOf(b, k), placeholder: k === "title" ? "The title, as printed" : `${FIELD[k].name}, as printed` });
      t.dataset.field = k; t.setAttribute("aria-label", FIELD[k].name);
      t.oninput = () => { pending = { id: b.id, fields: { ...(pending?.id === b.id ? pending.fields : {}), [k]: t.value } }; asked = null; box.querySelector(".bs-confirm").hidden = true; };
      t.onblur = () => { if (!rightDown) commitTitle(); };
      t.onfocus = () => repaint();
      rows.append(row);
    });
    box.querySelector(".bs-add").replaceChildren(...FIELDS.filter((k) => !list.includes(k)).map((k) => {
      const a = Object.assign(document.createElement("a"), { textContent: `+ ${FIELD[k].name}`, tabIndex: -1 });
      a.dataset.open = k;
      a.onclick = () => { commitTitle(); openedFields.add(`${b.id}:${k}`); focusTo = { id: b.id, field: k }; draw(); };
      return a;
    }));
    for (const v of ["right", "wrong"]) {
      const k = box.querySelector(`[data-do="${v}"]`);
      k.setAttribute("aria-pressed", String(b.verdict === v)); k.onclick = () => verdict(v);
      if (v === "right") k.onpointerdown = () => { rightDown = true; };
    }
    box.querySelector('[data-do="next"]').onclick = () => step(1);
    box.querySelector('[data-do="back"]').onclick = () => step(-1);
    return box;
  }
  function missedTools() {
    const box = document.createElement("div");
    box.innerHTML = `<p class="hint">Right-click the photo where a book was missed: Add a book here.</p>
      <div class="bs-verdicts"><button type="button" data-do="draw">Draw a book</button><button type="button" data-do="none">${noneMissed() ? "Done" : "None missed"}</button></div>`;
    box.querySelector('[data-do="draw"]').onclick = startDrawing;
    box.querySelector('[data-do="none"]').onclick = () => { commitTitle(); act({ type: "none-missed", on: true }); };
    return box;
  }
  function startDrawing() {
    drawing = { pts: [] };
    $("#scroller").classList.add("bs-drawing"); $("#bs-draw-hint").hidden = false; draw();
  }
  function endDrawing() { drawing = null; $("#scroller").classList.remove("bs-drawing"); $("#bs-draw-hint").hidden = true; draw(); }
  // a book the finder missed: one more book on the photo, open now and read
  function added(corners) {
    if (!rooted()) return;
    commitTitle();
    const id = nextAdded(shell.gt.model());
    if (!act({ type: "add", book: id, corners })) return;
    show(id); reread(id);
  }
  function drew(pts) { endDrawing(); added(pts); }
  // a book added at a point of the photo: upright, as wide and as tall as the books kept so far, in the middle
  function addAt([x, y]) {
    const side = (b, i, j) => Math.hypot(b.corners[i][0] - b.corners[j][0], b.corners[i][1] - b.corners[j][1]);
    const median = (v) => { const s = [...v].sort((a, b) => a - b); return s[Math.floor((s.length - 1) / 2)]; };
    const w = books.length ? median(books.map((b) => side(b, 0, 1))) : st.W / 15, h = books.length ? median(books.map((b) => side(b, 0, 3))) : st.H / 3;
    added(clockwise([[x - w / 2, y - h / 2], [x + w / 2, y - h / 2], [x + w / 2, y + h / 2], [x - w / 2, y + h / 2]]));
  }
  // a book taken off the photo and out of the walk, found or added alike: Not a book, or Delete this book
  function remove(id) {
    const all = walk(), after = all[all.findIndex((b) => b.id === id) - 1]?.id ?? null, wasOpen = curId === id;
    pending = pending?.id === id ? null : pending;
    commitTitle();
    if (!act({ type: "delete", book: id })) return;
    if (wasOpen) return next(after);
    draw();
  }
  function submit() {
    commitTitle();
    const kept = books.filter((b) => b.verdict === "right");
    const items = [{ ok: true, text: `${books.filter((b) => b.source === "found" && b.verdict === "right").length} books the finder proposed kept` },
      { ok: true, text: `${books.filter((b) => b.source === "missed" && b.verdict === "right").length} missed books added` },
      ...(kept.some((b) => !b.fields?.title) ? [{ ok: false, level: "warning", text: `${kept.filter((b) => !b.fields?.title).length} books with no title typed` }] : []),
      // a library's shelf: the books walked before its first mark was seen may lack theirs
      ...(kept.some((b) => b.fields?.library) && kept.some((b) => !b.fields?.library)
        ? [{ ok: false, level: "warning", text: `${kept.filter((b) => b.fields?.library).length} books with a library mark, ${kept.filter((b) => !b.fields?.library).length} without` }] : [])];
    shell.submitTruth({ count: kept.length, items, empty: "No book marked right yet." });
  }

  // ---------- the right-click menu: a book added anywhere, a book flipped or deleted ----------
  // the book under a point: of several, the last drawn
  const bookAt = (p) => books.findLast((b) => inside(p, b.corners)) || null;
  // in edit mode, a book's own edits too, each the GT action its task's control makes (req/shelves/truth/menu)
  function menuAt(e) {
    if (!opened || !tagging() || drawing) return [];
    const p = at(e), b = bookAt(p);
    // a box drawn over two books hides one of them: a book may be added on a box too
    return [{ label: "Add a book here", run: () => addAt(p) },
      ...(b ? [{ label: "Edit text", run: () => editText(b.id) },
        ...(b.verdict === "right" ? [] : [{ label: "Approve this book", run: () => approve(b.id) }]),
        ...(b.fields?.title || b.fields?.author ? [{ label: "Swap title and author", run: () => { commitTitle(); act({ type: "swap-fields", book: b.id, a: "title", b: "author" }); } }] : []),
        { label: "Flip upside down", run: () => { show(b.id); flip(b.id); } }, { label: "Delete this book", run: () => remove(b.id) }] : [])];
  }
  // Right, on the book open in the task, or on another, which stays where the task is
  function approve(id) {
    if (id === curId) return verdict("right");
    commitTitle();
    act({ type: "approve", book: id });
  }

  // ---------- a book's text edited in place on the photo, in edit mode (req/shelves/truth/menu) ----------
  // editing: the book whose text is open, {id, form}; Enter or leaving it commits what changed, as one set-fields
  let editing = null;
  function editText(id) {
    closeText(true);
    const b = byId(id);
    if (!b || !tagging()) return;
    commitTitle();
    // the task's own field gives up the focus it was to take
    selectFor = null;
    const form = document.createElement("div");
    form.className = "bs-text-edit";
    for (const k of FIELDS.filter((k) => k === "title" || b.fields?.[k])) {
      const t = Object.assign(document.createElement("input"), { type: "text", dir: "auto", value: b.fields?.[k] ?? (k === "title" ? b.text ?? "" : "") });
      t.dataset.field = k; t.setAttribute("aria-label", FIELD[k].name);
      form.append(t);
    }
    form.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); closeText(true); }
      else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); closeText(false); }
    });
    form.addEventListener("focusout", (e) => { if (!form.contains(e.relatedTarget)) closeText(true); });
    editing = { id, form };
    document.body.append(form);
    // over the book's middle, inside the window
    const xs = b.corners.map((q) => q[0]), ys = b.corners.map((q) => q[1]), r = $("#base").getBoundingClientRect();
    const box = { left: r.left + Math.min(...xs) * st.zoom, right: r.left + Math.max(...xs) * st.zoom, top: r.top + Math.min(...ys) * st.zoom, bottom: r.top + Math.max(...ys) * st.zoom };
    shell.popup(form, { anchor: box, side: "center" }).place();
    const first = form.querySelector("input");
    first.focus({ preventScroll: true }); first.select();
  }
  function closeText(commit) {
    if (!editing) return;
    const { id, form } = editing;
    editing = null;
    const fields = Object.fromEntries([...form.querySelectorAll("input")].map((t) => [t.dataset.field, t.value]));
    form.remove();
    const b = commit && byId(id), now = b && changed(b, fields);
    if (now) act({ type: "set-fields", book: id, fields: now });
  }
  // the view moving under it, it is committed where it stands
  $("#scroller").addEventListener("scroll", () => closeText(true), here);
  shell.signal.addEventListener("abort", () => closeText(false));

  // ---------- the pointer: dragging the current book's corners, drawing a missed one ----------
  const sc = $("#scroller"), at = (e) => shell.viewer.toImage(e);
  // a corner may go past the photo's edge, for a book the camera cut off, but no further than a photo's width
  const past = (v, n) => Math.round(Math.min(Math.max(v, -n), 2 * n) * 10) / 10;
  sc.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || !opened) return;
    if (drawing) { e.preventDefault(); drawing.pts.push(at(e)); if (drawing.pts.length === 4) drew(drawing.pts); else draw(); return; }
    const k = e.target.closest?.(".bs-corner"), book = cur();
    if (!k || !book) return;
    e.preventDefault();
    drag = { id: book.id, corner: +k.dataset.corner, corners: book.corners.map((p) => [...p]) };
    shell.drag(sc, e, { move, drop, cancel: () => { drag = null; drawBoxes(); repaint(); } });
  }, here);
  // the corner follows the pointer; the log holds nothing until it is dropped
  function move(e) {
    if (!drag) return;
    const [x, y] = at(e);
    drag.corners[drag.corner] = [past(x, st.W), past(y, st.H)];
    drawBoxes(); repaint();
  }
  // one GT action; the reading follows the corners
  function drop() {
    if (!drag) return;
    const { id, corners } = drag;
    drag = null;
    if (act({ type: "move-corners", book: id, corners })) reread(id); else { drawBoxes(); repaint(); }
  }
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && drawing) endDrawing(); }, here);

  // ---------- the keyboard (req/shelves/truth/keys, req/shell/image/keys) ----------
  // the shell presses the open book's buttons by the keys study.json gives them; Right's key, on a title still as
  // the reader read it, first asks for a second press
  shell.actions.handle({
    right: (phase, { control }) => {
      const b = cur();
      if (!b) return;
      if (!typedNow(b) && asked !== b.id) { asked = b.id; document.querySelector(".bs-item .bs-confirm").hidden = false; return; }
      control.click();
    },
    down: () => moveField(1),
    up: () => moveField(-1),
  });

  return {
    menuAt,
    opened() {
      openedFields.clear(); focusTo = null;
      opened = true; found = false; books = []; raw = null; curId = null; drag = null; drawing = null; selectFor = null; asked = null; pending = null; reads.clear();
      $("#bs-export").disabled = true;
      layer().replaceChildren(); glyphs().replaceChildren(); draw();
    },
    starting,
    result(action, meta) { if (action === "run") ran(meta); },
    serve,
    // a curated ground truth's final results (req/shell/ground-truth/view): the books marked right, each boxed, and
    // none of the task's marks
    showTruth(doc) {
      books = (doc.books || []).filter((b) => b.verdict === "right" && Array.isArray(b.corners)).map((b, i) => ({ id: b.id ?? `b${i + 1}`, ...b }));
      curId = null; draw();
      const titled = books.filter((b) => b.text).length;
      return `${books.length} book${books.length === 1 ? "" : "s"}, ${titled} with a title`;
    },
    // what showTruth drew let go, as the model shown read-only is taken into edit mode
    dropTruth() { books = []; curId = null; draw(); },
    error() { shell.busy(false); },
    capturesPointer: () => !!drawing || drag !== null,
    pickAt(e) { return bookAt(at(e)); },
    // a book clicked on the photo opens in the task, whatever its verdict, the view left where it is
    pick(b) { if (!b || drawing) return; if (truth() && !tagging()) return; if (truth()) show(b.id, inView(b)); else { curId = b.id; draw(); } },
    // a book double-clicked in edit mode opens its text in place
    open(b) { if (b && tagging() && !drawing) editText(b.id); },
    zoomed: () => { closeText(true); drawBoxes(); },
  };
}
