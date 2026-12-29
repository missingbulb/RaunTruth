// The page's redraw (web/base/redrawn.js, req/shell/rendering/no-rebuild), in headless Chromium on a blank page of the
// site's: drawing a part again from new nodes keeps every node that stands where it equals them, brings one up to them
// where only its attributes, text or children differ, matches a child by its id or data-id wherever it stood, and
// replaces only an element of another kind, or a canvas; a kept node takes the new one's handlers, own properties and
// form value. redrawHTML does the same from markup, read as the parent reads it. Exits 1 on a failed check.
// How it works: a unit test of the page's own redraw code in the browser whose DOM it keeps: it imports redraw and
// redrawHTML into a blank page of the site's, draws parts of its own again from new nodes, and compares node identity,
// mutation records, handlers and form values with the ones before; a DOM is what makes Node unable to run it.
//   node web-tests/redrawn_driver.mjs
import { testWorld, check } from "./world.mjs";

const w = await testWorld({ serves: { "/web/blank.html": "<!doctype html><meta charset=utf-8><title>blank</title>" } });
const page = await w.device().visits("/web/blank.html", { until: "none" });

try {
  const got = await page.evaluate(async () => {
    const m = await import(`${location.origin}/web/base/redrawn.js`).catch((e) => ({ failed: e.message }));
    if (!m.redraw || !m.redrawHTML) return { failed: m.failed || "no redraw or no redrawHTML" };
    const { redraw, redrawHTML } = m, { html, attrs } = await import(`${location.origin}/web/base/dom.js`);
    const box = document.body.appendChild(document.createElement("div"));
    const row = (id, text, extra = {}) => Object.assign(document.createElement("a"), { textContent: text, ...extra }, id ? { id } : {});
    const out = {};

    // the same rows again: every node stays, and none is taken away
    redraw(box, row("a", "A"), row("b", "B"), "tail");
    const first = [...box.childNodes];
    let records = 0;
    const seen = new MutationObserver((r) => { records += r.length; });
    seen.observe(box, { childList: true, subtree: true, attributes: true, characterData: true });
    let clicked = "";
    redraw(box, row("a", "A", { onclick: () => { clicked = "new a"; } }), row("b", "B"), "tail");
    out.same = { kept: [...box.childNodes].every((n, k) => n === first[k]), records: (seen.takeRecords().length + records) };
    box.firstChild.click();
    out.handler = clicked;

    // a row's text and an attribute changed, a row added before them: the keyed rows are the same nodes, brought up to date
    const a = box.querySelector("#a"), b = box.querySelector("#b");
    redraw(box, row("new", "N"), row("a", "A2", { className: "on" }), row("b", "B"));
    out.keyed = { a: box.querySelector("#a") === a, b: box.querySelector("#b") === b, text: a.textContent, cls: a.className,
      order: [...box.children].map((n) => n.id), tail: box.lastChild?.nodeName };

    // which parts are hidden changes, as an icon's load decides: the image stays, its hidden flag follows
    box.replaceChildren();
    const icon = (shown) => { const s = document.createElement("span"); s.innerHTML = `<svg class="g"${shown ? " hidden" : ""}></svg><img src="data:,x"${shown ? "" : " hidden"}>`; return s; };
    redraw(box, icon(true));
    const img = box.querySelector("img");
    redraw(box, icon(false));
    out.icon = { img: box.querySelector("img") === img, hidden: img.hidden, svgHidden: box.querySelector("svg").hasAttribute("hidden") };

    // another kind of element, and a canvas, are replaced
    const p = box.firstChild;
    const c1 = document.createElement("canvas");
    redraw(box, document.createElement("p"), c1);
    out.replaced = { p: box.firstChild !== p && box.firstChild.nodeName === "P" };
    const c2 = document.createElement("canvas");
    redraw(box, document.createElement("p"), c2);
    out.canvas = box.lastChild === c2;

    // a kept node takes the new one's own properties and a control's value
    box.replaceChildren();
    const input = Object.assign(document.createElement("input"), { value: "old" });
    redraw(box, input);
    const fresh = Object.assign(document.createElement("input"), { value: "new" });
    fresh.file = "f";
    redraw(box, fresh);
    out.input = { kept: box.firstChild === input, value: input.value, prop: input.file };

    // a node already on the page, given among new ones, is put in place as itself, wherever it stood
    box.replaceChildren();
    const field = Object.assign(document.createElement("input"), { value: "typed" }), other = Object.assign(document.createElement("input"), { value: "other" });
    redraw(box, other, field);
    redraw(box, field, document.createElement("input"));
    out.live = { first: box.firstChild === field, value: field.value, n: box.childNodes.length };

    // a select drawn again from markup keeps its options, the choice following the markup
    box.replaceChildren();
    const choice = (now) => html`<select>${["a", "b"].map((o) => html`<option value="${o}" ${attrs({ selected: o === now })}>${o}</option>`)}</select>`;
    redrawHTML(box, choice("a"));
    const options = [...box.querySelectorAll("option")];
    redrawHTML(box, choice("b"));
    out.select = { kept: [...box.querySelectorAll("option")].every((o, k) => o === options[k]), value: box.firstChild.value };

    // from markup, read as an SVG parent reads it: its paths stay SVG and stay the same nodes
    const svg = document.body.appendChild(document.createElementNS("http://www.w3.org/2000/svg", "svg"));
    redrawHTML(svg, html`<path d="M0 0"/><path d="M1 1"/>`);
    const path = svg.firstChild;
    redrawHTML(svg, html`<path d="M0 0"/><path d="M2 2"/>`);
    out.svg = { kept: svg.firstChild === path, ns: path.namespaceURI, d: svg.lastChild.getAttribute("d"), n: svg.childNodes.length };

    // a child of one kind gone from before those of another: each that stays is the same node, matched among its kind
    box.replaceChildren();
    redrawHTML(box, html`<div>ask</div><p>why</p><a>where</a>`);
    const [why, where] = [box.querySelector("p"), box.querySelector("a")];
    redrawHTML(box, html`<p>why</p><a>where</a>`);
    out.kinds = { p: box.firstChild === why, a: box.lastChild === where, n: box.childNodes.length };

    // replaceChanged: a child whose markup stands the same stays, every other is the new one
    box.replaceChildren();
    const rc = m.replaceChanged;
    if (rc) {
      rc(box, ...["a", "b", "c"].map((t) => Object.assign(document.createElement("i"), { textContent: t })));
      const [ia, , ic] = [...box.children];
      let changes = 0;
      const ob = new MutationObserver((r) => { changes += r.length; });
      ob.observe(box, { childList: true, subtree: true, attributes: true, characterData: true });
      const nb = Object.assign(document.createElement("i"), { textContent: "B" });
      rc(box, ...["a", "B", "c"].map((t) => (t === "B" ? nb : Object.assign(document.createElement("i"), { textContent: t }))));
      changes += ob.takeRecords().length;
      rc(box, ...["a", "B", "c"].map((t) => Object.assign(document.createElement("i"), { textContent: t })));
      changes += ob.takeRecords().length; ob.disconnect();
      out.changed = { a: box.children[0] === ia, c: box.children[2] === ic, b: box.children[1] === nb, changes };
    } else out.changed = { missing: true };

    // what a part that said so puts on another's element stays: its child and its attribute, through a redraw of the element
    m.owning?.((el, what) => (typeof what === "string" ? what === "data-mine" : what.matches("kbd.mine")));
    box.replaceChildren();
    redrawHTML(box, html`<button>Go</button>`);
    const button = box.firstChild, mine = Object.assign(document.createElement("kbd"), { className: "mine", textContent: "G" });
    button.append(mine); button.setAttribute("data-mine", "1");
    redrawHTML(box, html`<button>Go!</button>`);
    // markup only from html: a string is refused, the part left as it was (req/shell/rendering/outside-text)
    const before = box.innerHTML;
    out.string = { threw: (() => { try { redrawHTML(box, /** @type {never} */ ("<img src=x>")); return false; } catch (e) { return e instanceof TypeError; } })(), same: box.innerHTML === before };
    out.owned = { button: box.firstChild === button, kbd: button.lastChild === mine, attr: button.getAttribute("data-mine"), text: button.firstChild.data };
    return out;
  });
  if (got.failed) { check(false, "the page's redraw loads", got); process.exit(1); }
  check(got.string.threw && got.string.same, "redrawHTML takes markup made by html, never a string", got.string);
  check(got.same.kept && got.same.records === 0, "drawn again the same, every node stays and nothing changes", got.same);
  check(got.handler === "new a", "a node kept takes the new node's handler", got.handler);
  check(got.keyed.a && got.keyed.b && got.keyed.text === "A2" && got.keyed.cls === "on" && got.keyed.order.join() === "new,a,b" && got.keyed.tail === "A",
    "a row keyed by its id is the same node wherever it stands, brought up to its new text and attributes, and what is gone goes", got.keyed);
  check(got.icon.img && got.icon.hidden && !got.icon.svgHidden, "which parts are hidden follows, and the image is the same one", got.icon);
  check(got.replaced.p, "an element of another kind is replaced", got.replaced);
  check(got.canvas, "a canvas is always the new one", got.canvas);
  check(got.input.kept && got.input.value === "new" && got.input.prop === "f", "a kept control takes the new value and the new node's own properties", got.input);
  check(got.live.first && got.live.value === "typed" && got.live.n === 2, "a node already on the page is put in place as itself, not copied into another", got.live);
  check(got.select.kept && got.select.value === "b", "a select keeps its options, its choice following the markup", got.select);
  check(got.svg.kept && got.svg.ns === "http://www.w3.org/2000/svg" && got.svg.d === "M2 2" && got.svg.n === 2,
    "markup is read as the parent reads it, SVG in an SVG, and what stands the same stays", got.svg);
  check(got.changed.a && got.changed.c && got.changed.b && got.changed.changes === 2,
    "replaceChanged keeps each child whose markup stands the same and swaps the rest in, one taken out and one put in, and nothing when all stand", got.changed);
  check(got.owned.button && got.owned.kbd && got.owned.attr === "1" && got.owned.text === "Go!",
    "what a part that said so with owning() puts on an element stays through a redraw of it", got.owned);
  check(got.kinds.p && got.kinds.a && got.kinds.n === 2, "a child is matched among those of its own kind, so one gone before them keeps the rest", got.kinds);
} finally {
  await w.end();
}
